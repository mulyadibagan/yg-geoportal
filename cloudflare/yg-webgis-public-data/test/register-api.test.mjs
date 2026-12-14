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

test('SID desa: akses register dibatasi',async()=>{
 const req=method=>new Request('https://test/',{method,headers:{Authorization:'Bearer hj-view-simulated'}})
 const denied=()=>{throw Error('No staff or write path expected')}
 const env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:()=>Response.json({revision:1,data:{events:[{fileId:'old'}]}})})}}
 assert.equal((await registerApi(req('POST'),env,denied,denied)).status,403)
 assert.equal((await registerApi(req('GET'),env,denied,async()=>false)).status,403)
 const res=await registerApi(req('GET'),env,denied,async()=>true)
 assert.equal(res.status,200)
 const data=await res.json()
 assert.equal(data.readOnly,true)
 assert.equal(data.data.events[0].fileId,undefined)
})

test('Pemdes edits and verifies a single resident with server attribution',async()=>{
 const sid=setup()
 const submit=(url,b)=>sid.fetch(new Request('https://test/'+url,{method:'POST',body:JSON.stringify(b)}))
 await submit('',{revision:0,mode:'baseline',sql:seed()})
 const old=sid.read(),no='1234567890123456'
 old.data.families.find(f=>f.id==='1').no_kk=no
 old.data.events.push({kind:'KK'})
 assert.equal((await submit('',old)).status,200)
 const env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>sid.fetch(new Request(url,opt))})}}
 const post=b=>registerApi(new Request('https://test/',{method:'POST',headers:{Authorization:'Bearer hj-view-test','Content-Type':'application/json'},body:JSON.stringify(b)}),env,()=>false,()=>true)
 const fields={nama:'Contoh',nik:no,lahir:'2000-01-01',sex:'1',dusun:'1',no,rt:'1',rw:'1',agama:'',pendidikan_terakhir:'',status_kawin:'',usaha:''}
 const edit={revision:2,mode:'resident',kind:'Perbaikan',person:'40',fields}
 assert.equal((await post(old)).status,403)
 assert.equal((await post({...edit,data:{}})).status,422)
 assert.equal((await post({...edit,kind:'Meninggal'})).status,422)
 assert.equal((await post(edit)).status,200)
 assert.equal((await post(edit)).status,409)
 assert.equal((await post({...edit,revision:3,person:'41'})).status,422)
 assert.equal((await post({revision:3,mode:'resident',kind:'Verifikasi penduduk',person:'40'})).status,200)
 assert.ok(sid.read().data.people.find(x=>x.id==='40').verifiedAt)
 assert.equal(sid.read().data.events.at(-1).operator,'Pemdes Harapan Jaya')
 assert.equal((await post({...edit,revision:4,fields:{...fields,nama:'Baru'}})).status,200)
 assert.ok(!sid.read().data.people.find(x=>x.id==='40').verifiedAt)

 const birth={revision:5,mode:'resident',kind:'Kelahiran',fields:{...fields,nama:'Anak',nik:'',lahir:'2026-01-01'}}
 assert.equal((await post({...birth,person:'40'})).status,422)
 assert.equal((await post({...birth,fields:{...birth.fields,no:'9999999999999999'}})).status,422)
 assert.equal((await post({...birth,fields:{...birth.fields,dusun:'2'}})).status,422)
 assert.equal((await post(birth)).status,200)
 assert.equal((await post({...birth,revision:6})).status,422)
 const arrival={...birth,revision:6,kind:'Datang',fields:{...fields,nama:'Datang'}}
 assert.equal((await post(arrival)).status,422)
 arrival.fields.nik='1234567890123457'
 assert.equal((await post(arrival)).status,200)
 const d=sid.read().data
 assert.equal(d.people.length,1592)
 assert.equal(d.families.length,427)
 for(const event of d.events.slice(-2)){
  const person=d.people.find(x=>x.id===event.person)
  assert.equal(person.kk,'1')
  assert.ok(!person.verifiedAt)
  assert.equal(event.operator,'Pemdes Harapan Jaya')
 }

 const via=(email,b)=>registerApi(new Request('https://test/',{method:'POST',headers:{Authorization:'Bearer yg-google-test','Content-Type':'application/json','X-SID-Staff':'forged'},body:JSON.stringify(b)}),env,async()=>email)
 const verify={revision:7,mode:'resident',person:d.events.at(-1).person,kind:'Verifikasi penduduk'}
 assert.equal((await via('outside@example.org',verify)).status,403)
 assert.equal((await via('support@yayasangambut.org',{revision:7,data:d})).status,403)
 assert.equal((await via('support@yayasangambut.org',verify)).status,200)
 assert.equal(sid.read().data.events.at(-1).operator,'support@yayasangambut.org')
 assert.equal((await via('mulyadi@yayasangambut.org',{revision:0,data:d})).status,409)

 const move={...verify,revision:8,kind:'Pindah dusun',fields:{effective:'2026-01-01',no,rt:'01',rw:'02'}}
 assert.equal((await post(move)).status,422)
 const admin=sid.read()
 admin.data.families.find(f=>f.dusun==='2').no_kk='1111111111111111'
 admin.data.events.push({kind:'KK'})
 assert.equal((await submit('',admin)).status,200)
 move.revision=9;move.fields.no='1111111111111111'
 assert.equal((await post(move)).status,200)
 const moved=sid.read().data.people.find(p=>p.id===move.person)
 assert.equal(moved.dusun,'2');assert.ok(!moved.verifiedAt)
 const exit={...move,revision:10,kind:'Pindah keluar',fields:{effective:'2026-01-02'}}
 assert.equal((await post({...exit,fields:{effective:'2099-01-01'}})).status,422)
 assert.equal((await via('support@yayasangambut.org',exit)).status,200)
 assert.equal((await post({...exit,revision:11,kind:'Meninggal'})).status,422)
 assert.equal((await post({...exit,revision:11,person:'40',kind:'Meninggal'})).status,200)
 assert.equal(sid.read().data.people.length,1592)
 assert.equal(sid.read().data.people.filter(p=>p.out).length,2)

 const make={mode:'resident',revision:12,kind:'KK baru',person:'1',fields:{no:'9999999999999999'}}
 assert.equal((await post(make)).status,200)
 assert.equal((await post({...make,revision:13,person:'2'})).status,422)
 assert.equal((await post({...make,revision:13,person:'2',kind:'Tambahkan ke KK'})).status,200)
 assert.equal((await post({...make,revision:14,person:'2',kind:'Tetapkan kepala keluarga',fields:{}})).status,200)
 const split={...make,revision:15,person:'41',kind:'Pecah KK',fields:{no:'8888888888888888',members:['42']}}
 assert.equal((await post({...split,fields:{...split.fields,members:['1']}})).status,422)
 assert.equal((await via('support@yayasangambut.org',split)).status,200)
 const result=sid.read().data
 assert.equal(result.people.length,1592)
 assert.equal(result.families.length,429)
 assert.equal(result.families.find(f=>f.no_kk===make.fields.no).headId,'2')
 const family=result.families.find(f=>f.no_kk===split.fields.no)
 assert.equal(family.headId,'41')
 assert.equal(result.people.filter(p=>p.kk===family.id).length,2)
 assert.equal(result.events.at(-1).operator,'support@yayasangambut.org')

 const letter={mode:'resident',revision:16,kind:'Surat',person:'41',fields:{type:'Keterangan domisili',purpose:'Simulasi',detail:''}}
 assert.equal((await post(letter)).status,422)
 const correction={...edit,revision:16,person:'41',fields:{...fields,no:split.fields.no,nik:'8888888888888887'}}
 assert.equal((await post(correction)).status,200)
 assert.equal((await post({...verify,revision:17,person:'41'})).status,200)
 assert.equal((await post({...letter,revision:18,fields:{...letter.fields,nik:'fake'}})).status,422)
 assert.equal((await post({...letter,revision:18})).status,200)
 assert.equal((await via('support@yayasangambut.org',{...letter,revision:19})).status,200)
 assert.equal((await via('mulyadi@yayasangambut.org',{...letter,revision:20})).status,200)
 const docs=sid.read().data.letters
 assert.equal(new Set(docs.map(v=>v.number)).size,3)
 assert.equal(docs[0].nik,correction.fields.nik)
 assert.equal((await post({...letter,revision:21,person:'40'})).status,422)

 const entry={mode:'resident',kind:'Agenda surat keluar',person:'41',revision:21,fields:{letter:docs[0].id,number:'001/HJ',issued:docs[0].date,office:'Kepala Desa',signer:'Simulasi',to:'Contoh',address:''}}
 assert.equal((await post({...entry,fields:{...entry.fields,issued:'2099-01-01'}})).status,422)
 assert.equal((await post(entry)).status,200)
 assert.equal((await post({...entry,revision:22})).status,422)
 assert.equal((await post({...entry,revision:22,fields:{...entry.fields,letter:docs[1].id,number:'001 / hj'}})).status,422)
 assert.equal((await via('support@yayasangambut.org',{...entry,revision:22,fields:{...entry.fields,letter:docs[1].id,number:'002/HJ'}})).status,200)
 assert.ok(sid.read().data.events.at(-1).ref.endsWith('/0002'))
 const profile={mode:'resident',kind:'Profil keluarga',person:'41',revision:23,fields:{family:family.id,head:'41',condition:'Kebutuhan dasar terpenuhi',links:[['42','Anak']],aid:{program:'Contoh',received:'2025-03-12'}}}
 assert.equal((await post({...profile,fields:{...profile.fields,links:[['1','Anak']]}})).status,422)
 assert.equal((await post({...profile,fields:{...profile.fields,head:'42'}})).status,422)
 assert.equal((await post(profile)).status,200)
 profile.revision++
 assert.equal((await post(profile)).status,422)
 profile.fields.aid.received='2099-01-01'
 assert.equal((await post(profile)).status,422)
 profile.fields.aid.received='2025-04-12'
 assert.equal((await via('support@yayasangambut.org',profile)).status,200)
 const saved=sid.read().data
 assert.equal(saved.events.filter(e=>e.kind==='Profil keluarga').length,2)
 assert.equal(saved.events.at(-1).operator,'support@yayasangambut.org')
 assert.equal(saved.people.length,1592)
})

test('Worker auth uses manual redirects and rejects redirected or unavailable identity services',async t=>{
 const env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:()=>Response.json({revision:1,data:{events:[]}})})}}
 const get=token=>registerApi(new Request('https://test/',{headers:{Authorization:'Bearer '+token}}),env)
 let status=200
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(init.redirect!=='manual')throw Error('Unsupported redirect mode')
  const village=url.endsWith('hj-register')
  return Response.json({ok:true,scope:village?'hj-register':'webgis-staff',role:village?'viewer':'admin',email:'mulyadi@yayasangambut.org',expiresAt:Date.now()+60000},{status})
 })
 for(const token of ['yg-google-test','hj-view-test']){
  status=200
  assert.equal((await get(token)).status,200)
  status=302
  assert.equal((await get(token)).status,403)
  status=503
  assert.equal((await get(token)).status,503)
 }
})

test('facility GPS checks are private, append-only, independent of residents',async()=>{
 const sid=setup(),env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>sid.fetch(new Request(url,opt))})}}
 const call=(token,b)=>registerApi(new Request('https://test/api/harapan-jaya/fasilitas',{method:b?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Operator':'fake'},body:JSON.stringify(b)}),env,async token=>token==='yg-google-test'?'staff@yayasangambut.org':null,async token=>token==='hj-view-test')
 const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDiqKKK+aPjwooooAKKKKACiiigD//Z'
 const v={photo,id:13,version:0,lat:-0.4591562,lon:102.7655699,accuracy:8,at:Date.now(),result:'Sesuai',note:''}
 for(const token of ['none','yg-google-invalid','hj-view-invalid']){
  assert.equal((await call(token)).status,403)
  assert.equal((await call(token,v)).status,403)
 }
 for(const patch of [{photo:null},{photo:'data:image/jpeg;base64,AAAA'},{accuracy:35},{id:14},{lat:0},{at:1},{operator:'fake'},{result:'Tidak ditemukan'},{lat:-0.46}])assert.equal((await call('hj-view-test',{...v,...patch})).status,422)
 const saved=await call('hj-view-test',v)
 assert.equal(saved.status,200)
 assert.equal((await saved.json()).visit.operator,'Pemdes Harapan Jaya')
 assert.equal((await call('yg-google-test',v)).status,409)
 assert.equal((await call('yg-google-test',{...v,version:1,lat:-0.46,result:'Usulkan koreksi',note:'Test'})).status,200)
 const r=await (await call('hj-view-test')).json()
 assert.equal(r.visits.length,2)
 assert.equal(r.visits[0].hasPhoto,true)
 assert.ok(!JSON.stringify(r).includes(photo))
 const read={mode:'photo',id:13,version:1}
 assert.equal((await call('yg-google-invalid',read)).status,403)
 assert.equal((await call('hj-view-test',{...read,id:1})).status,404)
 assert.equal((await (await call('yg-google-test',read)).json()).photo,photo)
 assert.equal(r.visits[0].operator,'staff@yayasangambut.org')
 assert.equal(r.visits[0].site[2],v.lat)
 assert.equal(sid.read().revision,0)
})

test('office drafts require authorization and explicit versioned publication',async()=>{
 const sid=setup(),env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>sid.fetch(new Request(url,opt))})}}
 const call=(token,b)=>registerApi(new Request('https://test/api/harapan-jaya/pemerintahan',{method:b?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify(b)}),env,async token=>token==='yg-google-test'?'staff@yayasangambut.org':null,async token=>token==='hj-view-test')
 const village='hj-view-test',staff='yg-google-test'
 const photo="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDiqKKK+aPjwooooAKKKKACiiigD//Z"
 const member={name:'Nama',role:'Kepala Desa',unit:'Desa',photo}
 const data={action:'save',revision:0,profile:{phone:'',email:'',hours:'Senin',team:[member],secret:'never'}}
 assert.equal((await call(null,data)).status,403)
 assert.equal((await call('yg-google-invalid')).status,403)
 assert.equal((await call(staff,{...data,profile:{...data.profile,team:[{...member,photo:'bad'}]}})).status,422)
 assert.equal((await call(village,data)).status,200)
 assert.equal((await (await call()).json()).profile,null)
 assert.equal((await call(staff,data)).status,409)
 assert.equal((await (await call(staff)).json()).profile.team[0].photo,photo)
 assert.equal((await call(village,{action:'publish',revision:1})).status,422)
 assert.equal((await call(staff,{action:'publish',revision:1,confirm:true})).status,200)
 assert.equal((await call(village,{...data,revision:1,profile:{...data.profile,hours:'Selasa'}})).status,200)
 const r=await (await call()).json()
 assert.equal(r.profile.hours,'Senin')
 assert.equal(r.profile.secret,undefined)
 assert.equal(r.actor,undefined)
 assert.equal(sid.read().revision,0)
})

test('news drafts, revision, publication, edits, withdrawal',async()=>{
 const sid=setup(),env={HJ_REGISTER:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>sid.fetch(new Request(url,opt))})}}
 const call=(token,b)=>registerApi(new Request('https://test/api/harapan-jaya/informasi',{method:b?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify(b)}),env,async token=>token==='yg-google-test'?'staff@yayasangambut.org':null,async token=>token==='hj-view-test')
 const village='hj-view-test',staff='yg-google-test'

 const draft={kind:'Agenda',title:'Uji',date:'2027-01-01',time:'10:00',place:'Desa',body:'Tes',secret:'private'}
 const save={id:0,revision:0,action:'save',draft}
 assert.equal((await call(null,save)).status,403)
 assert.equal((await call(village,{...save,draft:{...draft,time:'26:00'}})).status,422)
 const {id}=await (await call(village,save)).json()
 const pub=async()=> (await (await call()).json()).items
 assert.equal((await pub()).length,0)
 const send={action:'publish',id,revision:1,confirm:true}
 assert.equal((await call(staff,{...send,confirm:false})).status,422)
 assert.equal((await call(staff,send)).status,200)
 assert.equal((await call(village,send)).status,409)
 assert.equal((await call(village,{...save,id,revision:2,draft:{...draft,title:'Update'}})).status,200)
 const [item]=await pub()
 assert.equal(item.title,'Uji');assert.equal(item.secret,undefined);assert.equal(item.actor,undefined)
 assert.equal((await call(staff,{id,revision:3,action:'withdraw',confirm:true})).status,200)
 assert.equal((await pub()).length,0)
 assert.equal((await (await call(staff)).json()).items[0].draft.title,'Update')
})
