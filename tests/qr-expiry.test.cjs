const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/live-qr-view.js'),'utf8');
test('Late status cannot restore an expired QR. Require a new verification.', async()=>{
  let now=100,expire,tick,resolve,retired=false;
  const noop=()=>{}, image={removeAttribute(){delete this.src}},
    dialog={querySelector:()=>image,showModal(){this.open=true}},
    elements={'qr-view':dialog,'qr-heading':{style:{}},'qr-switch':{},'qr-close':{}};
  const env={window:{YGLiveD1:{isNative:()=>true,closed:s=>s.status==='closed'},addEventListener:noop},
    document:{getElementById:id=>elements[id],addEventListener:noop},clearTimeout:noop,
    setTimeout(cb,ms){expire=cb;assert.equal(ms,10000)},setInterval(cb){tick=cb},Date:{now:()=>now},AbortSignal};
  vm.runInNewContext(source,env);
  const reply=(status='open',sessionId='trial')=>resolve({status:200,ok:true,json:async()=>({ok:true,session:{sessionId,status}})});
  env.window.YGPresentQR({isConnected:true,querySelector:()=>({src:'test'})},'pre','trial',()=>retired=true,()=>new Promise(r=>resolve=r));
  assert(image.hidden);
  reply();await new Promise(setImmediate);assert(!image.hidden);
  now+=8000;const late=tick();now+=2001;expire();assert(image.hidden);
  reply();await late;assert(image.hidden,'old reply restored the QR');
  for(const args of [['pending'],['open','other'],[undefined,'other']]){
    const pending=tick();reply(...args);await pending;assert(image.hidden);
  }
  const fresh=tick();reply();await fresh;assert(!image.hidden);
  const closed=tick();reply('closed');await closed;assert(retired);
});