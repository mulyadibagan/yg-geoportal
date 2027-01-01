"""Run from repo root. Build outside the checkout. Use only for the private QA project.
Supply local Leaflet 1.9.4 JS and preserve its license. Authorize selected QA files
with Picker in the same Cloud project and configure QA_FOLDER / QA_BASE first.
"""
import json, re, sys
from pathlib import Path

out = Path(sys.argv[1]).resolve()
if out.is_relative_to(Path.cwd()):
    raise ValueError("Keep the Apps Script bundle outside Pages")
out.mkdir(exist_ok=True)
oid = 'MANGROVE-TELUK-PIYAI-PESISIR-MA-EARTH-2026-001'
geo = json.loads(Path('data/area_mangrove.geojson').read_text())
feature, = [f for f in geo['features'] if f['properties'].get('Object_ID') == oid]
ring, = feature['geometry']['coordinates']
if feature['geometry']['type'] != 'Polygon' or ring[0]!=ring[-1]:
    raise ValueError('Invalid polygon')
html = re.sub(r'<script\b.*?</script>|<link\b[^>]*>', '', Path('report.html').read_text(), flags=re.S|re.I)
html = re.sub(r'action="[^"]+"','action="about:blank"',html)
js = Path('js/report-v6.js').read_text()
first = js.index("document.getElementById('payload').value = JSON.stringify(payload)")
end = js.index('form.submit();',first)+len('form.submit();')
js = js[:first]+"""
    submitButton.disabled=true;
    statusText.textContent='QA • Memeriksa Drive';
    google.script.run.withSuccessHandler(function(result){
      statusText.textContent=result;
      submitButton.disabled=false;
    }).withFailureHandler(function(err){
      statusText.textContent=err.message;
      submitButton.disabled=false;
    }).saveDriveQA(JSON.parse(JSON.stringify(payload)));
""" + js[end:]
js = js.replace('window.location.search',json.dumps('?type=photo&layer=area_mangrove&object='+oid))
js = js.replace('data = await readPolygonJSON(dataPath);',
                "if(config.id!=='area_mangrove') return; data="+json.dumps({'type':'FeatureCollection','features':[feature]}).replace('<',r'\u003c')+';')
js = re.sub(r'https://script\.google\.com/[^\'"\s]+','about:blank',js)
if 'form.submit(' in js or 'action="about:blank"' not in html:
    raise ValueError("Report form changed")
guard = """
window.YG_LAYER_CONFIG=[{id:'area_mangrove',label:'Area Penanaman Mangrove',type:'polygon',color:'#00796b'}];
L.Draw={Event:{CREATED:'draw:created'}};
window.fetch=async function(){throw Error('Offline QA')};
L.TileLayer.prototype.createTile=function(){return document.createElement('div')};
"""
scripts = ''.join('<script>'+x+'\n</script>' for x in (Path(sys.argv[2]).read_text(),guard,js))
html = html.replace('<body>','<body><h2>QA 751 • Privat • Gunakan hanya dua JPEG uji</h2>').replace('</body>',scripts+'</body>')
(out/'Form.html').write_text(html)
writer = Path('tests/qa751/DriveWriter.gs').read_text()
(out/'Code.gs').write_text('const id='+json.dumps(oid)+', ring='+json.dumps(ring)+';\nfunction doGet(){return HtmlService.createHtmlOutputFromFile("Form")}\n'+writer[writer.index('function saveDriveQA'):])
(out/'appsscript.json').write_text(json.dumps(dict(timeZone='Asia/Jakarta',runtimeVersion='V8',
    webapp=dict(access='MYSELF',executeAs='USER_DEPLOYING'),
    dependencies=dict(enabledAdvancedServices=[dict(userSymbol='Drive',serviceId='drive',version='v3')]),
    oauthScopes=['https://www.googleapis.com/auth/drive.file']),indent=2))
