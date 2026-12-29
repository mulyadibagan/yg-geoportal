import {publication} from '../cloudflare/yg-webgis-public-data/src/dayun-publication.mjs';
import assert from 'node:assert/strict';
let rows=[{title:'Monitoring KUPS Gold',notes:'private',state:'draft',id:'abc',version:1,history:[]}];
const env={PUBLIC_SNAPSHOTS:{get:async()=>({json:async()=>structuredClone(rows),etag:'v'}),put:async(k,v)=>{rows=JSON.parse(v);return true}}};
async function call(data,user='staff',path='staff/'){
 const req=new Request('https://example.org/api/'+path+'dayun-publication',{headers:{Authorization:'Bearer '+user},...data?{method:'POST',body:JSON.stringify(data)}:{}});
 return publication(req,env,async t=>t!=='invalid',async()=>false,async t=>t==='manager');
}
const x={id:'abc',version:1,action:'gold',point:1,state:'review',note:'abc',ref:'link',due:''};
assert.equal((await call(null,'invalid')).status,401);
assert.equal((await call({...x,action:'submit'})).status,403);
assert.equal((await call({...x,point:16})).status,400);
assert.equal((await call(x)).status,200);
assert.equal((await call(x)).status,409);
x.version=2;
assert.equal((await call(x)).status,200);
assert.equal(rows[0].gold.length,1);
x.state='done';
assert.equal((await call(x)).status,403);
assert.equal((await call(x,'manager')).status,200);
assert.deepEqual(await (await call(null,'public','')).json(),{items:[]});
console.log('10 checks OK')