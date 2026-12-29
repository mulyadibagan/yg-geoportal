const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const context = {window:{}};
vm.createContext(context);
vm.runInContext(read('js/live-d1.js'),context);
const d1 = context.window.YGLiveD1;
const row = (email,score) => ({participantEmail:email,scorePercent:score});
const pairs = d1.pairs({
  pre:[row(' A@EXAMPLE.TEST ',0),row('b@example.test',90),row('c@example.test',50),
    row('d@example.test',40),row('d@example.test',60),row('',20),row('e@example.test',null),
    row('h@example.test',100),row('f@example.test',23),row('x***@example.test',0)],
  post:[row('a@example.test',100),row('b@example.test',60),row('c@example.test',50),
    row('d@example.test',80),row('',80),row('e@example.test',10),row('h@example.test',101),
    row('f@example.test',30),row('f@example.test',90),row('x***@example.test',100)]
});
assert.equal(pairs.n,3);
assert.equal(pairs.up,1);
assert.equal(pairs.down,1);
assert.equal(pairs.same,1);
assert.equal(pairs.gain.toFixed(2),'23.33');
assert.equal(d1.pairs({pre:[],post:[row('a@example.test',25)]}).gain,null);
assert.equal(d1.migrated.length,6);
for (const id of d1.migrated) {
  assert.equal(d1.closed({id,status:'open'}),true);
  for (const phase of ['pre','post']) {
    const nodes = {};
    const ctx = {window:{YGLiveD1:d1,location:{search:'?session='+id+'&phase='+phase}},URLSearchParams,
      document:{getElementById:key=>nodes[key]||= {},querySelectorAll:()=>[]}};
    vm.runInNewContext(read('js/prepost-test.js'),ctx);
    assert.equal(nodes['submit-test'].disabled,true);
    assert.equal(nodes['session-title'].textContent,'Sesi sudah ditutup');
  }
}
for (const script of ['js/prepost-test.js','js/live-dashboard.js','js/prepost-live-session.js','js/live-d1.js']) {
  assert.doesNotMatch(read(script),/script\.google\.com|prepost-session-state|prepost-submit-response|\/v1\/day28|data\/prepost-sessions/);
}
assert.doesNotMatch(read('capacity-sessions.html'),/js\/capacity-building\.js/);
assert.doesNotMatch(read('prepost-test.html'),/published-questionnaire/);
console.log('PASS pairing, invalid scores, all 12 closed test links and D1-only routing');

async function dashboard() {
  const nodes = {}, requests = [];
  function element(tag) {
    return {tag,children:[],append(...items){this.children.push(...items)},
      replaceChildren(){this.children=[]},querySelectorAll(){return []},click(){}};
  }
  const el = key => nodes[key] ||= element(key);
  let broken = false, csv;
  const native = 'D1P-00000000-0000-0000-0000-000000000001';
  const qa = 'QA3-' + native.slice(4);
  const sandbox = {
    window:{YG_AUTH:{readStoredSession:()=>({token:'fixture'})}},
    document:{createElement:element,getElementById:el,querySelector:el},
    AbortSignal,Blob,URL:{createObjectURL:b=>{csv=b;return 'blob:test'}},setTimeout(){},
    fetch:async (url,options)=>{
      assert.equal(options.method,'GET');
      requests.push(url);
      const id = new URL(url).searchParams.get('id');
      if (broken && id===d1.migrated[0]) return {ok:false};
      const report = {ok:true,session:{sessionId:id,title:'=Simulasi',activityDate:'2026-12-29'},
        rows:{pre:[{}],post:[{},{}]}};
      const list = {director:true,list:[{id:url===d1.production ? native : qa,
        status:'open',title:'Test',pre:3,post:4,target:10}]};
      if (url === d1.production) list.list.push({
        id:'D1P-315c0e5c-7510-43f2-8639-57d4da01cb77',status:'closed',title:'Uji sistem',pre:1,post:1,target:1
      });
      return {ok:true,json:async()=>id ? report : list};
    }
  };
  vm.createContext(sandbox);
  for (const file of ['js/live-d1.js','js/live-dashboard.js']) vm.runInContext(read(file),sandbox);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  assert.equal(el('prepost-stat-pre').textContent,'3');
  assert.equal(el('d1-list').children.length,2);
  el('session-groups').onclick({target:{closest:()=>({dataset:{group:'closed'}})}});
  await settle();
  assert.equal(el('d1-list').children.length,7);
  assert.equal(el('prepost-stat-sessions').textContent,'6');
  assert.equal(el('prepost-stat-pre').textContent,'6');
  assert.equal(el('prepost-stat-post').textContent,'12');
  assert.ok(el('d1-list').children.slice(0,6).every(card=>!card.children.some(c=>c.tag==='button')));
  assert.ok(requests.every(u=>u.startsWith(d1.production) || u===d1.simulation));
  el('session-export').onclick();
  const body = await csv.text();
  assert.equal(body.split('\r\n').length,7);
  assert.ok(!body.includes('Uji sistem'));
  assert.ok(body.includes("'=Simulasi"));
  broken=true;
  await el('prepost-refresh').onclick();
  await settle();
  assert.equal(el('session-export').disabled,true);
  assert.match(el('prepost-live-meta').textContent,/parsial/);
  broken=false;
  await el('prepost-refresh').onclick();
  await settle();
  assert.equal(el('session-export').disabled,false);
  console.log('PASS dashboard, simulations, read-only history, CSV sanitization, partial failure and refresh');
}
dashboard().catch(err=>{console.error(err);process.exitCode=1});
