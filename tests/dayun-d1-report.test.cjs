const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require('node:path').join(__dirname,'../js/prepost-live-session.js'),'utf8');
const day='SESS-20261227-004526-901';
function fixture(id, authorized) {
  const makeRows=(phase,n)=>Array.from({length:n},(_,i)=>({
    responseId:phase+i,participantCode:phase+i,participantName:'Fixture '+i,
    submittedAt:'2026-12-28T10:00:00Z',participantGender:'Fixture',
    totalScore:i===0?0:15,scorePercent:i===0?0:100
  }));
  return {ok:true,authorized,session:{sessionId:id,status:'closed',targetParticipants:40},generatedAt:'2026-12-28T10:00:00Z',
    summary:{preRespondents:3,postRespondents:2,preAvgPercent:66.7,postAvgPercent:50},
    questions:['pre','post'].flatMap(phase=>Array.from({length:15},(_,i)=>({phase,questionText:'Fixture '+i,options:[{label:'A',isCorrect:true}]}))),
    detailCount:75,rows:{pre:makeRows('pre',3),post:makeRows('post',2)}};
}
function context(id, token, d1, report) {
  let nodes=new Map();
  function makeNode(tag='div') {
    let ident='';const el={tagName:tag,children:[],attributes:{},textContent:'',innerHTML:'',
       options:[{value:'pre'},{value:'post'}],
       setAttribute(k,v){this.attributes[k]=v},
       appendChild(n){this.children.push(n)},
       after(n){this.children.push(n)}
    };
    Object.defineProperty(el,'id',{get(){return ident},set(v){ident=v;nodes.set(v,el)}});
    return el;
  }
  let ids=['live-title','live-meta','live-generated','target-value','edit-target','target-input','target-dialog','target-form','target-cancel','live-links','live-pre','live-post','live-pre-pct','live-post-pct','live-gain-pct','live-completion','post-coverage','demographic-phase','live-gender','live-age','live-delegate','gain-basis','live-pre-title','live-post-title','live-pre-questions','live-post-questions','live-pre-participants','live-post-participants','live-pre-count','live-post-count'];
  ids.forEach(id=>{let n=makeNode();n.id=id;});
  let calls=[];
  const ctx={window:{location:{search:'?session='+id+(d1?'&d1=1':''),pathname:'/prepost-live-session.html'},YG_AUTH:{readStoredSession:()=>token?{token:'fixture-auth'}:null}},document:{getElementById:id=>nodes.get(id)||null,createElement:makeNode},URLSearchParams,AbortSignal,fetch:async(url,opts)=>{calls.push([url,opts]);return {ok:true,json:async()=>report}}};
  vm.createContext(ctx);
  const code=src.replace('  init();','  globalThis.expose={init,applyMeta,dayunD1ReportRows,responseTableMarkup};');
  vm.runInContext(code,ctx);
  return {ctx,nodes,calls};
}
(async()=>{
  let q=fixture(day,undefined), c=context(day,true,true,q);
  await c.ctx.expose.init();
  assert.equal(c.calls.length,1);
  assert.match(c.calls[0][0],/yg-prepost-prod.*\/v1\/training\?id=SESS-20261227-004526-901&report=1/);
  assert.equal(c.calls[0][1].method,'GET');
  assert.equal(c.calls[0][1].headers.Authorization,'Bearer fixture-auth');
  for(const [p,n] of [['pre',3],['post',2]]){
    let markup=c.nodes.get('live-'+p+'-participants').innerHTML;
    assert.equal((markup.match(/data-label="Nilai"/g)||[]).length,n);
    assert.equal((markup.match(/data-label="Nilai">15 \(100%\)/g)||[]).length,n-1);
    assert.match(markup,/data-label="Nilai">0 \(0%\)/);
    assert.doesNotMatch(markup,/Hapus respons/);
    assert.equal(q.rows[p][0].hasScore,undefined);
  }
  let nav=c.nodes.get('day-report-source');
  assert.equal(nav.children.length,2);
  assert.equal(nav.children[1].attributes['aria-current'],'page');
  assert.equal(nav.children[0].href,'?session='+day);
  let c2=context(day,true,false,fixture(day));
  c2.ctx.expose.applyMeta(fixture(day));
  assert.equal(c2.nodes.get('day-report-source').children[0].attributes['aria-current'],'page');
  let other=context('SESS-FIXTURE-OTHER',true,true,fixture('SESS-FIXTURE-OTHER'));
  other.ctx.expose.applyMeta(fixture('SESS-FIXTURE-OTHER'));
  assert.equal(other.nodes.has('day-report-source'),false);
  let anon=context(day,false,true,q);
  anon.ctx.expose.applyMeta(q);
  assert.equal(anon.nodes.has('day-report-source'),false);
  assert.equal(anon.ctx.expose.dayunD1ReportRows([{totalScore:15,scorePercent:100}],q)[0].hasScore,false);
  let refused=context(day,true,true,fixture(day,false));
  await refused.ctx.expose.init();
  for(let p of ['pre','post'])assert.equal((refused.nodes.get('live-'+p+'-participants').innerHTML.match(/data-label="Nilai">-<\/td>/g)||[]).length,p==='pre'?3:2);
  const cases=[{totalScore:null,scorePercent:100},{totalScore:'',scorePercent:0},{totalScore:'abc',scorePercent:10},{totalScore:16,scorePercent:100},{totalScore:0,scorePercent:101},{totalScore:0,scorePercent:null},{totalScore:false,scorePercent:0},{totalScore:0,scorePercent:0},{totalScore:'15',scorePercent:'100'}];
  assert.deepEqual(Array.from(c.ctx.expose.dayunD1ReportRows(cases,q),r=>r.hasScore),[false,false,false,false,false,false,false,true,true]);
  console.log('PASS: skor sintetis, nilai nol, pembatasan akses, data kosong/tidak valid, GET read-only, navigasi Dayun, dan isolasi sesi.');
})().catch(e=>{console.error(e);process.exitCode=1});

