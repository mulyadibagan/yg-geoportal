"""Run from repository root with Debian chromium, libjs-leaflet, Pillow and playwright."""
import os
import base64, io, json, sqlite3, threading, tempfile, re, hashlib
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

oid = 'MANGROVE-TELUK-PIYAI-PESISIR-MA-EARTH-2026-001'
layer = 'area_mangrove'
geo = Path('data/area_mangrove.geojson').read_bytes()
polygon, = [f for f in json.loads(geo)['features'] if f['properties'].get('Object_ID') == oid]
assert polygon['geometry']['type']=='Polygon'
html = re.sub(r'<script\b.*?</script>', '', Path('report.html').read_text(), flags=re.S)
html = re.sub('action="https://script.google.com/[^"]+"','action="/qa"',html)
html = html.replace('</body>', '''<script src="/leaflet.js"></script>
<script src="/no-drawing.js"></script><script src="/js/config.js"></script>
<script src="/js/report-v6.js"></script></body>''')
assets = {'/report.html':html.encode(), '/data/area_mangrove.geojson':geo,
          '/leaflet.js':Path('/usr/share/javascript/leaflet/leaflet.js').read_bytes(),
          '/no-drawing.js':b'L.Draw={Event:{CREATED:"draw:created"}};'}
for path in ('js/config.js','js/report-v6.js'):
    assets['/'+path]=Path(path).read_bytes()

class QA(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        path=urlsplit(self.path).path
        if path not in assets: return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type','text/javascript' if path.endswith('.js') else 'text/html; charset=utf-8' if path.endswith('.html') else 'application/json')
        self.send_header('Content-Security-Policy',"default-src 'self'; form-action 'self'; img-src data: blob:; style-src 'self' 'unsafe-inline'")
        self.end_headers()
        self.wfile.write(assets[path])
    def do_POST(self):
        n=int(self.headers.get('Content-Length',0))
        if self.path!='/qa' or self.headers.get('Origin')!=origin or not 0<n<2000000:
            return self.send_error(403)
        try:
            body=self.rfile.read(n).decode()
            p=json.loads(parse_qs(body)['payload'][0])
            if (p['targetLayerId'],p['targetObjectId'],p['reportType'])!=(layer,oid,'Tambah Foto Kegiatan') or p.get('sessionToken'):
                raise ValueError()
            photos=[]
            for item in p['images']:
                header,data=item['dataUrl'].split(',',1)
                raw=base64.b64decode(data,validate=True)
                im=Image.open(io.BytesIO(raw))
                if header!='data:image/jpeg;base64' or im.format!='JPEG': raise ValueError()
                im.load()
                photos.append(raw)
            if len(set(photos))!=2 or len(photos)!=2: raise ValueError()
            key=hashlib.sha256(b''.join(sorted(photos))).hexdigest()
            with sqlite3.connect(db) as con:
                con.execute('create table if not exists reports(id text primary key,layer text,object text,geometry text,a blob,b blob)')
                added=con.execute('insert or ignore into reports values(?,?,?,?,?,?)',(key,layer,oid,json.dumps(polygon['geometry']),*photos)).rowcount
            received.append((body,photos))
            self.send_response(201 if added else 200)
            self.end_headers()
        except (KeyError,ValueError,TypeError,OSError):
            self.send_error(400)

with tempfile.TemporaryDirectory() as tmp, HTTPServer(('127.0.0.1',0),QA) as server, sync_playwright() as pw:
    db=Path(tmp)/'qa.sqlite'
    received=[]
    origin='http://127.0.0.1:'+str(server.server_port)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    page=b.new_page(service_workers='block')
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page.on('pageerror',lambda e:print(str(e)[:150]))
    page.on('dialog',lambda d:(print(d.message),d.dismiss()))
    page.set_default_timeout(4500)
    page.goto(origin+'/report.html?type=photo&layer='+layer+'&object='+oid)
    paths=[]
    for color in ('teal','navy'):
        im=Image.new('RGB',(1600,900),color)
        ImageDraw.Draw(im).text((100,100),'Lanskap QA '+color,fill='white')
        path=Path(tmp)/(color+'.jpg')
        im.save(path)
        paths.append(path)
    page.locator('#images').set_input_files(paths+[paths[0]])
    page.get_by_text('2 foto siap dikirim.',exact=True).wait_for()
    page.fill('#name','QA Lanskap')
    page.check('#agreement')
    with page.expect_response(origin+'/qa') as response:
        page.locator('#submit-button').click()
    assert response.value.status in (200,201)
    assert len(received)==1
    body,photos=received[0]
    from urllib.parse import urlencode
    def retry(data):
        return page.request.post(origin+'/qa',data=data,headers={'Origin':origin,'Content-Type':'application/x-www-form-urlencoded'}).status
    assert retry(body)==200
    fields=parse_qs(body)
    changed=json.loads(fields['payload'][0])
    changed['targetObjectId']='QA-UNKNOWN'
    assert retry(urlencode({'payload':json.dumps(changed)}))==400
    with sqlite3.connect(db) as con:
        row,=con.execute('select * from reports').fetchall()
    assert row[1:3]==(layer,oid) and json.loads(row[3])==polygon['geometry']
    assert set(row[4:])==set(photos)
    print('PASS',response.value.status,'retry 200, invalid object 400',row[2],len(row[4]),len(row[5]))
    b.close()
    server.shutdown()
