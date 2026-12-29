const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const js=fs.readFileSync(path.join(__dirname,'../js/prepost-live-session.js'),'utf8');
const cases=[
 ['SESS-20260725-100054-986',0,15],['SESS-20260827-135540-314',0,15],
 ['SESS-20261017-021844-243',0,20],['SESS-20261113-220555-969',0,12],
 ['SESS-20261129-151604-954',14,14],['SESS-20261227-004526-901',15,15]
];
const director={token:'fixture-token',email:'mulyadi@yayasangambut.org',username:'mulyadi'};
function context(id,pre,post,session=director,authorized=undefined) {
 const makeRows=(p,n)=>n?[
 {responseId:p+'-a',participantCode:p+'-a',totalScore:0,scorePercent:0},
 {responseId:p+'-b',participantCode:p+'-b',totalScore:n,scorePercent:100},
 {responseId:p+'-c',participantCode:p+'-c',totalScore:n+1,scorePercent:100},
 {responseId:p+'-d',participantCode:p+'-d',totalScore:n,scorePercent:100,hasScore:false},
 {responseId:p+'-e',participantCode:p+'-e',totalScore:null,scorePercent:null}
 ]:[];
 let report={ok:true,authorized,session:{sessionId:id,status:'archived',targetParticipants:10},
 generatedAt:'2026-12-29T00:00:00Z',summary:{preRespondents:pre?5:0,postRespondents:post?5:0},
 questions:[...Array.from({length:pre},(_,i)=>({phase:'pre',questionText:'Fixture '+i,options:[{label:'A',isCorrect:true}]})),
 ...Array.from({length:post},(_,i)=>({phase:'post',questionText:'Fixture '+i,options:[{label:'A',isCorrect:true}]}))],
 rows:{pre:makeRows('pre',pre),post:makeRows('post',post)}};
 const nodes=new Map();
 const element=()=>({textContent:'',innerHTML:'',hidden:true,value:'',options:[{value:'pre'},{value:'post'}],after(){},appendChild(){},setAttribute(){},addEventListener(){}});
 const document={getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)},createElement:element,querySelectorAll(){return []}};
 const calls=[];
 const ctx={window:{location:{search:'?session='+id,pathname:'/prepost-live-session.html'},YG_AUTH:{readStoredSession:()=>session}},document,URLSearchParams,AbortSignal,
 fetch:async (url,options)=>{calls.push([url,options.method]);return {ok:true,json:async()=>report}}};
 vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/live-d1.js'),'utf8'),ctx);
 vm.runInContext(js.replace('  init();','  globalThis.testApi={init,archivedScoreRow};'),ctx);
 return {nodes,calls,report,api:ctx.testApi};
}
(async()=>{
 for (const [id,pre,post] of cases){
  const c=context(id,pre,post);
  await c.api.init();
  assert.deepEqual(c.calls,[[`https://yg-prepost-prod.yg-webgis-public-data-worker.workers.dev/v1/training?id=${id}&report=1`,'GET']]);
  for(const [phase,max] of [['pre',pre],['post',post]]){
   const markup=c.nodes.get('live-'+phase+'-participants').innerHTML;
   if(!max){assert.match(markup,/Belum ada peserta/);continue}
   assert.match(markup,/data-label="Nilai">0 \(0%\)/);
   assert.match(markup,new RegExp('data-label="Nilai">'+max+' \\(100%\\)'));
   assert.equal((markup.match(/data-label="Nilai">-<\/td>/g)||[]).length,3);
   assert.doesNotMatch(markup,/Hapus respons/);
   assert.equal(c.report.rows[phase][0].hasScore,undefined);
  }
  for(const deny of [{session:{token:'fixture-token',email:'staff@example.test',username:'staff'}},{session:director,authorized:false}]){
   const d=context(id,pre,post,deny.session,deny.authorized);await d.api.init();
   if(deny.authorized===false){
    assert.equal(d.nodes.get('live-title').textContent,'Gagal memuat live session');
    assert.ok(!d.nodes.has('live-post-participants'));
    continue;
   }
   for(const [phase,max] of [['pre',pre],['post',post]])if(max){
    const html=d.nodes.get('live-'+phase+'-participants').innerHTML;
    assert.equal((html.match(/data-label="Nilai">-<\/td>/g)||[]).length,5);
   }
  }
  console.log('PASS',id,'valid scores, read-only GET, invalid and unauthorized flags preserved');
 }
 const c=context(cases[0][0],0,15);
 for(const [row,max,expected] of [[{totalScore:'20',scorePercent:'100'},20,true],[{totalScore:15,scorePercent:100},12,false],[{totalScore:0,scorePercent:0},0,false],[{totalScore:1.5,scorePercent:10},15,false],[{totalScore:0,scorePercent:101},15,false],[{totalScore:0,scorePercent:0},15,true],[{totalScore:'',scorePercent:0},15,false],[{totalScore:14,scorePercent:100,hasScore:false},14,false]]){
  assert.equal(c.api.archivedScoreRow(row,max).hasScore,expected)
 }
 console.log('PASS all six sessions and eight validation edge cases.');
})().catch(e=>{console.error(e);process.exitCode=1});
