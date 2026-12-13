import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {HarapanRegister,registerApi} from '../src/register-api.mjs'
function setup(){
 const db=new DatabaseSync(':memory:')
 const storage={sql:{exec(q,...values){
  if(q.startsWith('CREATE'))return db.exec(q)
  const rows=db.prepare(q).all(...values)
  rows.toArray=()=>rows
  return rows
 }},transactionSync(fn){
  db.exec('BEGIN')
  try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}
 }}
 return new HarapanRegister({storage})
}
function seed(){
 const people=[],families=[],units=[]
 for(const [i,n] of [488,274,368,460].entries()){
  units.push([i+1,['Suka Jadi','Tunas Baru','Sumber Harum','Sungai Makam'][i]])
  const first=families.length+1
  for(let j=0;j<[131,74,111,111][i];j++)families.push([families.length+1,i+1])
  for(let j=0;j<n;j++)people.push([people.length+1,i+1,'Simulasi',people.length<39?0:first])
 }
 function insert(name,cols,rows){
  return 'INSERT INTO '+String.fromCharCode(96)+'tweb_'+name+String.fromCharCode(96)+' ('+cols.map(x=>String.fromCharCode(96)+x+String.fromCharCode(96)).join(',')+') VALUES '+rows.map(r=>"('"+r.join("','")+"')").join(',')+';'
 }
 return insert('penduduk',['id','dusun','nama','kk'],people)+insert('keluarga',['id','dusun'],families)+insert('dusun',['nomor','nama_dusun'],units)
}
test('baseline is unique, revisions atomic, edits survive reload',async()=>{
 const sid=setup(),post=b=>sid.fetch(new Request('https://test/',{method:'POST',body:JSON.stringify(b)}))
 assert.equal((await post({revision:0,mode:'baseline',sql:'invalid'})).status,422)
 const initial={revision:0,mode:'baseline',sql:seed()}
 assert.equal((await post(initial)).status,200)
 assert.equal((await post(initial)).status,409)
 const state=sid.read()
 assert.equal(state.data.people.length,1590)
 state.data.people[0].nama='Test'
 state.data.events.push({kind:'Perbaikan',person:'1'})
 assert.equal((await post(state)).status,200)
 assert.equal((await post(state)).status,409)
 assert.equal(sid.read().data.people.find(x=>x.id==='1').nama,'Test')
 const bad=sid.read();bad.data.people[0].nama='Ganti';bad.data.families.pop()
 assert.equal((await post(bad)).status,422)
 assert.equal(sid.read().revision,2)
 assert.equal(sid.read().data.people[0].nama,'Simulasi')
})
test('register restricted before database read',async()=>{
 for(const headers of [{},{Authorization:'Bearer yg-google-example'}])assert.equal((await registerApi(new Request('https://test/',{headers}),{},async()=>false)).status,403)
})
