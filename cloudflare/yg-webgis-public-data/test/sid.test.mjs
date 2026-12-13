import assert from 'node:assert/strict'
import {sid} from '../src/sid.mjs'
let data={}
const bucket={get:k=>data[k],put:(k,v)=>data[k]={etag:'abc',json:()=>JSON.parse(v)}}
const run=(route,admin,b)=>sid(new Request('https://test/'+route,{headers:{Authorization:'Bearer test','Content-Type':'application/json'},method:b?'POST':'GET',body:JSON.stringify(b)}),bucket,()=>admin)
assert.equal((await run('sid',false)).status,403)
assert.equal((await run('sid',true,{revision:'0',nama:'test'})).status,422)
const b={revision:'0',counts:[[55,17],[70,20],[99,30],[80,24]],date:'2020-01-01',reviewed:true,nik:'test'}
assert.equal((await run('statistik',false,b)).status,403)
assert.equal((await run('statistik',true,b)).status,200)
assert.equal((await run('statistik',true,b)).status,409)
assert.deepEqual((await (await run('statistik',false)).json()).data,{counts:b.counts,date:b.date})

const sexes=[[25,30],[30,40],[50,49],[40,40]]
assert.equal((await run('statistik',true,{...b,revision:'abc',sexes:[[99,30],...sexes.slice(1)]})).status,422)
assert.equal((await run('statistik',true,{...b,revision:'abc',sexes})).status,200)
assert.deepEqual((await (await run('statistik',false)).json()).data,{counts:b.counts,date:b.date,sexes})
