const vm=require('vm'),fs=require('fs'),assert=require('assert/strict');
const sid='D1P-00000000-0000-0000-0000-000000000001',code='ABCDE23456';
let active=true,offline=false,exported,panel,inputs=[],status={},show={},reset={},tick,calls=0,alerts=0;
const box={style:{},open:true,querySelectorAll:()=>[show,reset],querySelector:k=>k==='strong'?status:{append(){}}};
const window={location:{search:'?session='+sid},YG_AUTH:{readStoredSession:()=>({token:'mock'})},addEventListener(){},alert(){alerts++}};
const tables={};
const document={getElementById:id=>tables[id]??={after:x=>panel=x},addEventListener(){},createElement:t=>{if(t==='details')return box;let el={style:{},children:[],append(...x){this.children.push(...x)}};if(t==='input')inputs.push(el);return el}};
const ctx={window,document,URLSearchParams,AbortSignal,setTimeout:()=>1,clearTimeout(){},setInterval(fn,ms){tick=fn;assert.equal(ms,15000)},fetch:async(u,o)=>{
  if(o.method==='POST'){
    assert(u.includes('&audit=1'));
    const event=JSON.parse(o.body);
    assert.deepEqual(Object.keys(event),['action','withCodes']);
    assert(['csv','recover'].includes(event.action));
    return {ok:true,json:async()=>({ok:true,sessionId:sid})};
  }
  assert.equal(o.method,'GET');assert.equal(o.cache,'no-store');calls++;
  if(offline)throw Error('offline');
  return {ok:true,json:async()=>({ok:true,session:{sessionId:sid,status:'closed'},canRecoverCode:active,canManageFacilitators:false,rows:{pre:[{participantCode:code,participantName:'Sim',participantGender:'P',participantAgeCategory:'26',participantDelegate:'YG'}],post:[]}})}
}};
vm.createContext(ctx);
const src=p=>fs.readFileSync(__dirname+'/../js/'+p+'.js','utf8');
vm.runInContext(src('live-d1'),ctx);
window.YGLiveD1={...window.YGLiveD1,download:(n,r)=>exported=r};
vm.runInContext(src('prepost-live-session').replace('  init();','  window.api={readReport,toolsD1};'),ctx);
(async()=>{
 const data=await window.api.readReport();window.api.toolsD1(data);
 const csv=async expected=>{
   const n=calls;exported=null;await panel.children[0].onclick();assert.equal(calls,n+1);
   if(expected===null)return assert.equal(exported,null);
   assert.equal(exported[0].includes('Kode peserta'),expected);
   assert.equal(JSON.stringify(exported).includes(code),expected);
 };
 inputs.forEach((e,i)=>e.value=['Sim','P','26','YG'][i]);await show.onclick();assert(status.textContent.includes('ABCDE'));
 await csv(true);active=false;await tick();
 assert.equal(status.textContent,'');assert(box.hidden);assert(!tables['live-pre-participants'].innerHTML.includes(code));
 await csv(false);
 await Promise.all([tick(),panel.children[0].onclick()]);
 assert.equal(alerts,0);assert(!JSON.stringify(exported).includes(code));
 active=true;await tick();assert(!box.hidden);
 active=false;await csv(false);assert(box.hidden);
 offline=true;await csv(null);assert.equal(alerts,1);
 console.log('PASS revoke on timer, revoke before export, fresh GET, offline cancellation');
})().catch(e=>{console.error(e);process.exitCode=1})
