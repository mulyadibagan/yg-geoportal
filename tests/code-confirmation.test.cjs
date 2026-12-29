const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const native='D1P-00000000-abcd-aaaa-0000-123412341234';
async function run(phase,entered,confirm=entered,rejectCode=false,storage=new Map(),name='Simulasi',sid=native) {
 let payload;const calls=[],nodes={},radio={value:'A',addEventListener(k,f){this[k]=f}};
 const el=id=>nodes[id]||={style:{},value:'Simulasi',disabled:true,addEventListener(k,f){this[k]=f},
   querySelectorAll:()=>[radio],insertAdjacentHTML(){},focus(){},closest(){return this},parentElement:{insertAdjacentHTML(){}},style:{},remove(){}};
 el('participant-name').value=name;
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 const context={TextEncoder,crypto:require('node:crypto').webcrypto,document:{getElementById:el,querySelectorAll:()=>[]},window:{localStorage,location:{search:'?session='+sid+'&phase='+phase}},URLSearchParams,AbortSignal,
 fetch:async (url,opts)=>{
  if(opts.method==='POST'){const body=JSON.parse(opts.body);assert.equal(body.participantEmail,'');assert.equal(body.participantCode.length,10);payload=body}
  if (opts.method==='POST' && rejectCode==='offline') throw new TypeError('offline');
  if (opts.method==='POST' && rejectCode==='conflict') return {ok:false,status:409,json:async()=>({code:'YG_PRE_CODE_CONFLICT'})};
  if (opts.method==='POST' && rejectCode==='unknown') return {ok:false,status:500,json:async()=>{throw Error('not JSON')}};
  if(rejectCode && opts.method==="POST")return {ok:false,status:422};
  calls.push([url,opts.method]);
  return {ok:true,status:200,json:async()=>({ok:true,session:{sessionId:sid,status:'open'},questions:[{questionId:'question1',questionText:'Simulasi',phase,options:[radio]}]})};
 }};
 vm.createContext(context);
 for(const file of ['js/live-d1.js','js/prepost-test.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));

 radio.change();el('identity-mode').value=phase==='pre' && entered ? 'reuse' : 'code';el('identity-mode').onchange();
 if(phase==='post'||entered)el('pair-code').value=entered;
 if(phase==='post'||entered)el('confirm-code').value=confirm;
 await el('submit-test').click();
 return {status:el('submit-status').textContent,disabled:el('submit-test').disabled,payload,d1:context.window.YGLiveD1}
}
(async()=>{
 const {payload:pre,d1}=await run('pre');
 const key=pre.participantCode;
 const conflict=await run('pre',key,key,'conflict');
 assert.match(conflict.status,/Kode baru ditolak/);
 assert.equal(conflict.disabled,false);
 for (const reason of ['offline','unknown']) {
   const failure=await run('pre',key,key,reason);
   assert.match(failure.status,/belum dapat dipastikan/);
   assert.doesNotMatch(failure.status,/Kode baru ditolak/);
   assert.equal(failure.disabled,false);
 }
 const store=new Map();
 const test=(entered,name,sid)=>run('pre',entered,entered,false,store,name,sid);
 assert.ok((await test(key,'Uji Satu')).payload);
 const blocked=await test(undefined,'  UJI   satu ');
 assert.equal(blocked.payload,undefined);
 assert.match(blocked.status,/kode lain/);
 assert.equal((await test('ABCDE23456','Uji Satu')).payload,undefined);
 assert.ok((await test(key,'Uji Satu')).payload);
 assert.ok((await test(undefined,'Uji Dua')).payload);
 assert.ok((await test(undefined,'Uji Satu',native.slice(0,-1)+'5')).payload);
 assert.ok([...store].every(([k,v])=>/^yg\.pre\.v1\.[a-f0-9]{64}$/.test(k)&&/^[a-f0-9]{64}$/.test(v)));
 assert.match((await run('pre',undefined,undefined,false,null)).status,/penyimpanan situs/);
 const formatted=key.slice(0,5).toLowerCase()+'-'+key.slice(5);
 assert.equal((await run('pre',formatted,'123')).payload,undefined);
 assert.equal((await run('pre','123')).payload,undefined);
 const retry=(await run('pre',formatted,key)).payload;
 assert.equal(retry.participantCode,key);
 const {payload:post}=await run('post',key.slice(0,5).toLowerCase()+'-'+key.slice(5));
 assert.equal(post.participantCode,key);
 assert.equal((await run('post','123')).payload,undefined);
 const typo=(key[0]==='A'?'B':'A')+key.slice(1);
 const wrong=(await run('post',typo,key)).payload;assert.equal(wrong,undefined);console.log('PASS mismatch prevented');
 const denied=await run('post',typo,typo,true);
 assert.match(denied.status,/belum disimpan/);
 assert.equal(denied.disabled,false);
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(':memory:');
 db.exec('create table responses(session_id text,phase text,participant_key text,participant_code text,score real,unique(session_id,phase,participant_key))');
 const insert=db.prepare('insert into responses values(?,?,?,?,?) on conflict(session_id,phase,participant_key) do nothing');
 const save=(r,n)=>insert.run(r.sessionId,r.phase,'code:'+r.participantCode,r.participantCode,n).changes;
 const rows=phase=>db.prepare('select participant_code participantCode,score scorePercent from responses where phase=?').all(phase);
 const report=()=>d1.pairs({pre:rows('pre'),post:rows('post')},true);
 assert.equal(save(pre,40),1);assert.equal(save(retry,100),0);assert.equal(rows('pre')[0].scorePercent,40);assert.equal(save(post,80),1);assert.equal(save(post,100),0);
 assert.equal(report().gain,40);assert.equal(report().n,1);
 console.log('PASS matched, duplicate ignored, gain',report().gain);
 db.close()
})().catch(e=>{console.error(e);process.exitCode=1})
