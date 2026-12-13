import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/musrenbang.mjs',import.meta.url),'utf8')
const layers=readFileSync(new URL('../../../desa/harapan-jaya/layers.json',import.meta.url),'utf8')
const {musrenbang}=await import('data:text/javascript;base64,'+Buffer.from('const layers='+layers+';'+source.slice(source.indexOf('\n'))).toString('base64'))
import assert from 'node:assert/strict'
let value=null
const bucket={get:()=>value,put:(k,s,o)=>{if(!o)return;return value={etag:crypto.randomUUID(),json:()=>JSON.parse(s)}}}
const run=(b,allow=true)=>musrenbang(new Request('https://test/',b?{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(b)}:{}),bucket,()=>allow)
const row={id:crypto.randomUUID(),title:'Uji',problem:'Masalah',volume:'2 m',cost:null,year:2027,xy:[102.7848,-.453],dusun:'Tunas Baru',sector:4,priority:'Sedang',funding:'APBD',secret:'no'}
const body={action:'publish',row,reviewed:true,revision:'0'}
assert.equal((await run(body,false)).status,403)
for(const change of [{dusun:'Sukajadi'},{xy:[103,0]},{problem:'NIK 1234567890123456'}])assert.equal((await run({...body,row:{...row,...change}})).status,422)
assert.equal((await run(body)).status,200)
assert.equal((await run(body)).status,409)
let data=await (await run()).json()
assert.equal(data.rows.length,1);assert.equal(data.rows[0].secret,undefined)
assert.equal((await run({...body,revision:data.revision,row:{...row,id:crypto.randomUUID()}})).status,422)
assert.equal((await run({action:'withdraw',revision:data.revision,id:row.id})).status,200)
assert.equal((await (await run()).json()).rows.length,0)
console.log('OK')