const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/live-qr-view.js'),'utf8');
test('Late status cannot restore an expired QR. Require a new verification.', async()=>{
  let now=100,expire,tick,resolve,retired=false;
  const direct=[];
  const noop=()=>{}, image={removeAttribute(){delete this.src}},
    dialog={querySelector:()=>image,showModal(){this.open=true}},
    elements={'live-links':{replaceChildren(){direct.length=0},append(a){direct.push(a)},addEventListener:noop},'qr-view':dialog,'qr-heading':{style:{}},'qr-switch':{},'qr-close':{}};
  const env={window:{YGLiveD1:{isNative:()=>true,closed:s=>s.status==='closed'},addEventListener:noop},
    document:{createElement:()=>({}),getElementById:id=>elements[id],addEventListener:noop},clearTimeout:noop,
    setTimeout(cb,ms){expire=cb;assert.equal(ms,10000)},setInterval(cb){tick=cb},Date:{now:()=>now},AbortSignal};
  vm.runInNewContext(source,env);
  const reply=(status='open',sessionId='trial')=>resolve({status:200,ok:true,json:async()=>({ok:true,session:{sessionId,status}})});
  let open,cards=0;
  const grid={isConnected:true,querySelector:()=>({src:'test'}),querySelectorAll:()=>[],addEventListener:noop,set textContent(s){cards=0}};
  env.window.YGWatchQR(grid,fn=>{open=fn;cards=2},'trial',()=>retired=true,()=>new Promise(r=>resolve=r));
  assert(image.hidden);
  reply();await new Promise(setImmediate);assert.deepEqual(direct.map(a=>a.href),['/prepost-test.html?session=trial&phase=pre','/prepost-test.html?session=trial&phase=post']);assert.equal(cards,2);open("pre");assert(!image.hidden);
  now+=8000;const late=tick();now+=2001;expire();assert(image.hidden);assert.equal(cards,0);assert.equal(direct.length,0);
  reply();await late;assert.equal(cards,0);assert.equal(direct.length,0);assert(image.hidden,'old reply restored the QR');
  for(const args of [['pending'],['open','other'],[undefined,'other']]){
    const pending=tick();reply(...args);await pending;assert(image.hidden);
  }
  const fresh=tick();reply();await fresh;assert.equal(direct.length,2);assert.equal(cards,2);assert(!image.hidden);
  const closed=tick();reply('closed');await closed;assert(retired);
});