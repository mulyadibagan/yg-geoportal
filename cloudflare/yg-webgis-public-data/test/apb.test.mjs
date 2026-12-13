import assert from 'node:assert/strict'
import {apb} from '../src/apb.mjs'
import {sum} from '../../../desa/harapan-jaya/apb-model.mjs'
const ref=crypto.randomUUID(),xy=[102.7848,-.453],dusun='Tunas Baru'
let obj=null
const bucket={get:k=>k.endsWith('musrenbang.json')?{json:()=>({rows:[{id:ref,xy,dusun}]})}:obj,put:(k,s,o)=>{if(o)return obj={etag:crypto.randomUUID(),json:()=>JSON.parse(s)}}}
const run=(b,ok=true)=>apb(new Request('https://test/',b?{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(b)}:{}),bucket,()=>ok)
const r={code:'01',title:'Uji',fund:'Dana Desa',source:'Uji',budget:100,spent:40,dusun,ref,progress:50}
const body={rows:[r],reviewed:true,period:'2026-01',revision:'0'}
assert.equal((await run(body,false)).status,403)
for(const change of [{spent:-1},{progress:101},{ref:'bad'},{ref:null,xy:[0,0]},{dusun:'Sukajadi'}])assert.equal((await run({...body,rows:[{...r,...change}]})).status,422)
assert.equal((await run({...body,rows:[r,r]})).status,422)
assert.equal((await run(body)).status,200)
assert.equal((await run(body)).status,409)
const a=await (await run()).json()
assert.deepEqual(a.reports[0].rows[0].xy,xy)
assert.deepEqual(sum(a.reports[0].rows),{budget:100,spent:40,left:60,rate:40})
assert.equal(sum([r,{...r,spent:null}]).spent,null)
assert.equal(sum([]).budget,null)
assert.equal(sum([{budget:0,spent:0}]).rate,null)
const b=await (await run({...body,revision:a.revision,period:'2026-02'})).json()
assert.equal(b.reports[0].period,'2026-02')
assert.equal((await (await run({...body,revision:b.revision})).json()).reports.length,2)
