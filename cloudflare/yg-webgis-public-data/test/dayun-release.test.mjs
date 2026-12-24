import {publication,frozen} from '../src/dayun-publication.mjs';
import assert from 'node:assert/strict';
const db=new Map();let revision=1;
const env={DRONE_QUEUE:{idFromName(){},get:()=>({fetch:async req=>Response.json({revision,live:true,schema:req.url.includes('map')?'dayun-agro-map-live-v1':'dayun-live-work-counts-v1',rows:Array(40).fill({}),features:[{}]})})},PUBLIC_SNAPSHOTS:{get:async k=>db.has(k)?{body:db.get(k),json:()=>JSON.parse(db.get(k)),etag:'1'}:null,put:async(k,v)=>db.set(k,v)}};
let row={};async function run(action,extra={},status=200,staff=true,director=true,q=''){
const r=await publication(new Request('https://a/api/'+(staff?'staff/':'')+'dayun-publication'+q,{headers:{Authorization:'Bearer x'},...action&&{method:'POST',body:JSON.stringify({id:row.id,version:row.version,action,...extra})}}),env,()=>true,()=>director);
assert.equal(r.status,status,action||q);let d=await r.json();if(d.director&&d.rows)row=d.rows[0];return d}
const baseline=async()=> (await (await frozen(new Request('https://a/dayun/live-work-counts.json'),env)).json()).revision;
db.set('internal/dayun/release/baseline-0',JSON.stringify({revision:1}));assert.equal(await baseline(),1);revision=2;
const a={date:'2026-01-01',title:'A',body:'B',notes:'SECRET',media:{photos:['data:image/jpeg;base64,/9j/2Q=='],metrics:{nanas:10},geo:{type:'Feature',properties:{notes:'SECRET'},geometry:{type:'Polygon',coordinates:[[[1,2],[1,3],[2,3],[1,2]]]}},capture:true}};
await run('create',a);let q='?bundle='+row.bundle;await run(null,{},404,false,false,q);
await run('edit',{...a,media:{...a.media,metrics:{nanas:-1}}},422);
await run('submit');await run('approve',{},403,true,false);await run('approve',{approvedOn:a.date,reference:'SECRET',confirmed:true});await run('edit',a,409);revision=3;
assert.equal(await baseline(),1);await run('publish');assert.equal(await baseline(),2);
for(const suffix of ['',q,q+'&part=0'])assert(!JSON.stringify(await run(null,{},200,false,false,suffix)).includes('SECRET'));
await run('withdraw');assert.equal(await baseline(),1);await run(null,{},404,false,false,q);
console.log('PASS')