"""Run from edge/ with python form_test.py Form.html test1.jpg test2.jpg. Local only."""
import json, os, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1]).read_text()
start = source.index("statusText.textContent='QA • Memeriksa Drive';")
end = source.index('}).saveDriveQA(JSON.parse(JSON.stringify(payload)));',start)
html = source[:start] + """
    statusText.textContent='Mengirim QA';
    sendLocalQA('/qa751/photo',{method:'POST',body:JSON.stringify(payload)})
      .then(async r=>{
        const d=await r.json();
        if(!r.ok || d.state!=='ready' || d.object!==payload.targetObjectId) throw Error();
        statusText.textContent='QA tersimpan '+d.status+' '+d.object+' '+d.count+' foto';
      }).catch(()=>{statusText.textContent='Gagal QA';})
        .finally(()=>{submitButton.disabled=false;});
""" + source[source.index(';',end)+1:]
html=html.replace("window.fetch=async function(){throw Error('Offline QA')};", "const sendLocalQA=window.fetch.bind(window);window.fetch=async function(){throw Error('Offline QA')};")
assert 'google.script.run' not in html
origin='https://qa751.invalid'
with subprocess.Popen(['node','bridge.mjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page(service_workers='block')
    ids=[]
    def intercept(route):
        req=route.request
        if req.url==origin+'/' and req.method=='GET':
            return route.fulfill(content_type='text/html',body=html)
        if req.url!=origin+'/qa751/photo' or req.method!='POST':
            return route.abort()
        proc.stdin.write(json.dumps(json.loads(req.post_data))+'\n')
        proc.stdin.flush()
        data=json.loads(proc.stdout.readline())
        ids.append(data['id'])
        route.fulfill(status=data['status'],json=data)
    page.route('**/*',intercept)
    page.set_default_timeout(10000)
    for status in [201,200]:
        page.goto(origin+'/')
        page.locator('#images').set_input_files(sys.argv[2:4])
        page.fill('#name','QA')
        page.check('#agreement')
        page.get_by_text('2 foto siap dikirim.',exact=True).wait_for()
        page.locator('#submit-button').click()
        page.get_by_text('QA tersimpan '+str(status)).wait_for()
        print(page.locator('#submit-status').inner_text())
    assert len(ids)==2 and ids[0]==ids[1]
    browser.close()
    proc.stdin.close()
    assert proc.wait(timeout=10)==0
