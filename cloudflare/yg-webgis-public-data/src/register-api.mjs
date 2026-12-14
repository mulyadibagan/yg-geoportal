import {sites,validateVisit,distance} from '../../../desa/harapan-jaya/fasilitas-data.mjs'
import {familyProfile,profileKind} from '../../../desa/harapan-jaya/profil-kk.mjs'
import {agendaKind,recordOutgoing} from '../../../desa/harapan-jaya/agenda.mjs'
import {draft} from '../../../desa/harapan-jaya/surat.mjs'
import {household,familyKinds} from '../../../desa/harapan-jaya/keluarga.mjs'
import {mutation,types} from '../../../desa/harapan-jaya/mutasi.mjs'
import {change} from '../../../desa/harapan-jaya/services.mjs'
import {labels} from '../../../desa/harapan-jaya/demografi.mjs'
function updateResident(data,b){
 valid(data&&b.mode==='resident'&&Object.keys(b).every(k=>['revision','mode','person','kind','fields'].includes(k)))
 const {person,kind,fields}=b,date=today()
 const p=data.people.find(x=>x.id===person)
 const adding=['Kelahiran','Datang'].includes(kind)
 valid(adding?!Object.hasOwn(b,'person'):p&&!p.out)
 if(kind===profileKind)return familyProfile(data,b)
 if(kind===agendaKind)return recordOutgoing(data,b)
 if(kind==='Surat')return draft(data,b)
 if(familyKinds.includes(kind))return household(data,b)
 if(types.includes(kind))return mutation(data,b)
 if(kind==='Verifikasi penduduk'){
  valid(!fields&&!p.verifiedAt)
  const next=structuredClone(data)
  next.people.find(x=>x.id===person).verifiedAt=new Date().toISOString()
  next.date=date
  next.events.push({person,kind,date})
  return next
 }
 valid((adding||kind==='Perbaikan')&&fields)
 const keys=['nama','nik','lahir','sex','dusun','no','rt','rw',...Object.keys(labels)]
 valid(Object.keys(fields).length===keys.length&&keys.every(k=>typeof fields[k]==='string'&&fields[k].length<=120))
 if(adding){
  valid(fields.nama.trim()&&fields.lahir&&['1','2'].includes(fields.sex))
  valid(kind==='Kelahiran'||fields.nik)
  valid(!data.people.some(x=>x.tanggal_lahir===fields.lahir&&data.families.some(f=>f.id===x.kk&&f.no_kk===fields.no)&&x.nama?.trim().toLowerCase()===fields.nama.trim().toLowerCase()))
 }else valid(['','1','2'].includes(fields.sex)&&(!p.nik||fields.nik)&&(!p.tanggal_lahir||fields.lahir))
 valid(data.families.filter(f=>f.no_kk===fields.no).length===1)
 const next=change(data,{...fields,kind,person,date})
 const row=adding?next.people.at(-1):next.people.find(x=>x.id===person)
 for(const k of Object.keys(labels)){
  valid(!fields[k]||Object.hasOwn(labels[k],fields[k]))
  row[k]=fields[k]
 }
 delete row.verifiedAt
 return next
}
import {parseSid} from '../../../desa/harapan-jaya/sid-parser.mjs'
const headers={'Access-Control-Allow-Origin':'https://webgisyg.id','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const reply=(data,status=200)=>Response.json(data,{status,headers})
const groups=['people','families','letters','plots','events']
const valid=ok=>{if(!ok)throw new Error('invalid')}
const today=()=>new Date(Date.now()+25200000).toISOString().slice(0,10)

async function villageViewer(token){
 try{
  const r=await fetch('https://staff.yayasangambut.org/api/webgis/hj-register',{headers:{Authorization:'Bearer '+token},redirect:'manual',signal:AbortSignal.timeout(8000)})
  if(r.status>=500||r.status===429)throw Error()
  if(!r.ok)return false
  const user=await r.json()
  return user.ok===true&&user.scope==='hj-register'&&user.role==='viewer'&&Number(user.expiresAt)>Date.now()
 }catch{return null}
}
export async function staffIdentity(token){
 try{
  const r=await fetch('https://staff.yayasangambut.org/api/webgis/introspect',{headers:{Authorization:'Bearer '+token},redirect:'manual',signal:AbortSignal.timeout(8000)})
  if(r.status>=500||r.status===429)throw Error()
  if(!r.ok)return null
  const user=await r.json()
  return user.ok===true&&user.scope==='webgis-staff'&&Number(user.expiresAt)>Date.now()?String(user.email||'').trim().toLowerCase():null
 }catch{return undefined}
}
export async function registerApi(req,env,auth=staffIdentity,viewer=villageViewer){
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204})
 if(!['GET','POST'].includes(req.method))return reply({},405)
 const news=new URL(req.url).pathname==='/api/harapan-jaya/informasi'
 const gov=new URL(req.url).pathname==='/api/harapan-jaya/pemerintahan'
 if((gov||news)&&req.method==='GET'&&!req.headers.has('Authorization')){
  const ns=env.HJ_REGISTER
  return ns.get(ns.idFromName('harapan-jaya')).fetch(news?'https://sid.internal/public-news':'https://sid.internal/public-office')
 }
 const token=/^Bearer ((?:yg-google-|hj-view-)\S+)$/i.exec(req.headers.get('Authorization')||'')?.[1]
 if(!token)return reply({},403)
 const village=token.startsWith('hj-view-')
 if(village&&req.method==='POST'&&!req.headers.get('content-type')?.startsWith('application/json'))return reply({},403)
 const email=village?null:await auth(token)
 const grant=village?await viewer(token):false
 if(village?grant===null:email===undefined)return reply({},503)
 if(village?!grant:!(/^[^\s@]+@yayasangambut\.org$/.test(email)))return reply({},403)
 const readOnly=village||email!=='mulyadi@yayasangambut.org'
 if(req.method==='POST'&&(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>16000000))return reply({},400)
 try{
  const ns=env.HJ_REGISTER
  if(gov||news){
   const body=req.method==='POST'?await req.text():undefined
   if(body?.length>(news?40000:1500000))return reply({},413)
   return ns.get(ns.idFromName('harapan-jaya')).fetch(news?'https://sid.internal/news':'https://sid.internal/office',{method:req.method,body,headers:{'X-Operator':encodeURIComponent(village?'Pemdes Harapan Jaya':email)}})
  }
  if(new URL(req.url).pathname==='/api/harapan-jaya/fasilitas'){
   const body=req.method==='POST'?await req.text():undefined
   if(body&&body.length>705000)return reply({},413)
   return await ns.get(ns.idFromName('harapan-jaya')).fetch('https://sid.internal/facilities',{method:req.method,body,headers:{'X-Operator':encodeURIComponent(village?'Pemdes Harapan Jaya':email)}})
  }
  const stub=ns.get(ns.idFromName('harapan-jaya'))
  const response=await stub.fetch('https://sid.internal/'+(readOnly?'pemdes':'register'),{method:req.method,headers:readOnly&&!village?{'X-SID-Staff':encodeURIComponent(email)}:{},body:req.method==='POST'?await req.text():undefined})
  if(!readOnly||!response.ok)return response
  const result=await response.json()
  if(result.data){
   for(const row of result.data.events||[]){
    delete row.previousFileId;delete row.fileId;delete row.previousReview
   }
  }
  return reply({...result,staff:!village,readOnly:true,canEditResidents:true,canAddResidents:true,canMutate:true,canManageFamilies:true,canDraft:true,canAgenda:true,canProfile:true})
 }catch{return reply({},503)}
}
export function baseline(sql){
 valid(typeof sql==='string'&&sql.length<=12000000)
 const {tweb_keluarga:families,tweb_penduduk:people,tweb_dusun:units}=parseSid(sql)
 const names=['sukajadi','tunasbaru','sumberharum','sungaimakam']
 valid(units.length===4&&new Set(units.map(x=>x.nomor)).size===4&&units.every(x=>names[x.nomor-1]===x.nama_dusun.toLowerCase().replace(/\s/g,'')))
 for(const [rows,counts] of [[people,[488,274,368,460]],[families,[131,74,111,111]]]){
  valid(rows.length===counts.reduce((a,b)=>a+b)&&new Set(rows.map(x=>x.id)).size===rows.length)
  valid(rows.every(x=>x.id&&/^[1-4]$/.test(x.dusun))&&counts.every((n,i)=>rows.filter(x=>+x.dusun===i+1).length===n))
 }
 valid(people.filter(x=>!families.some(f=>f.id===x.kk)).length===39)
 return {people,families,events:[],letters:[],plots:[],date:'2014-01-09'}
}
// Accept standard baseline camera previews re-encoded by canvas.
function validJPEG(data){
 if(data.length<128||/[^A-Za-z0-9+/=]/.test(data))return false
 let raw
 try{raw=atob(data)}catch{return false}
 if(!raw.startsWith('\xff\xd8')||!raw.endsWith('\xff\xd9'))return false
 const word=i=>raw.charCodeAt(i)*256+raw.charCodeAt(i+1)
 let frame=false
 for(let i=2;i+4<raw.length;){
  if(raw.charCodeAt(i++)!==255)return false
  const marker=raw.charCodeAt(i++),size=word(i)
  if(size<2||i+size>raw.length-2)return false
  if(marker===192||marker===194){
   if(size<8||!(word(i+3)>0&&word(i+3)<=1280&&word(i+5)>0&&word(i+5)<=1280))return false
   frame=true
  }
  if(marker===218)return frame&&i+size<raw.length-2
  if(marker===225||marker===254)return false
  i+=size
 }
 return false
}
export class HarapanRegister{
 constructor(ctx){
  this.storage=ctx.storage
  this.sql=ctx.storage.sql
  this.sql.exec('CREATE TABLE IF NOT EXISTS journal (revision INTEGER PRIMARY KEY, recorded TEXT, actor TEXT, position TEXT); CREATE TABLE IF NOT EXISTS records (kind TEXT, ident TEXT, revision INTEGER, body TEXT, PRIMARY KEY(kind,ident,revision));')
 }
 read(){
  const meta=this.sql.exec('SELECT revision,position FROM journal ORDER BY revision DESC LIMIT 1').toArray()[0]
  if(!meta)return {revision:0,data:null}
  const data={date:meta.position,people:[],families:[],letters:[],plots:[],events:[]}
  for(const r of this.sql.exec('SELECT kind,body FROM records r WHERE revision=(SELECT MAX(revision) FROM records s WHERE s.kind=r.kind AND s.ident=r.ident) ORDER BY rowid'))
   data[r.kind].push(JSON.parse(r.body))
  return {revision:meta.revision,data}
 }
 commit(b,pemdes=false,staff=''){
  const actor=pemdes?(staff||'Pemdes Harapan Jaya'):'mulyadi@yayasangambut.org'
  if(pemdes&&b.mode!=='resident')return reply({},403)
  const old=this.read()
  if(b.revision!==old.revision)return reply({},409)
  const initial=!old.revision
  if(initial!== (b.mode==='baseline'))return reply({},409)
  let data
  try{data=(pemdes||b.mode==='resident')?updateResident(old.data,b):initial?baseline(b.sql):b.data}catch{return reply({},422)}
  valid(data&&/^\d{4}-\d{2}-\d{2}$/.test(data.date)&&data.date<=today()&&data.date>=(old.data?.date||'2014-01-09')&&new Date(data.date).toISOString().slice(0,10)===data.date)
  const version=old.revision+1,stamp=new Date().toISOString()
  for(const f of data.families)if(f.headId!=null&&!data.people.some(x=>x.id===f.headId&&x.kk===f.id&&!x.out))delete f.headId
  let changed=0
  for(const kind of groups){
   const rows=data[kind],prior=old.data?.[kind]||[]
   valid(Array.isArray(rows)&&rows.length>=prior.length)
   const previous=new Map(prior.map((row,i)=>[['events','plots'].includes(kind)?String(i):String(row.id),row]))
   const seen=new Set()
   for(const [i,row] of rows.entries()){
    const id=['events','plots'].includes(kind)?String(i):String(row.id??'')
    valid(id&&id.length<=100&&!seen.has(id))
    seen.add(id)
    const prev=previous.get(id)
    const body=JSON.stringify(row)
    if(prev&&JSON.stringify(prev)===body)continue
    valid(body.length<250000)
    if(kind==='plots'||kind==='letters')valid(!prev)
    if(kind==='letters')valid(b.mode==='resident'&&b.kind==='Surat')
    if(kind==='events'){
     valid(!prev&&typeof row.kind==='string')
     if(row.kind===profileKind)valid(b.mode==='resident'&&b.kind===profileKind)
     if(row.kind===agendaKind)valid(b.mode==='resident'&&b.kind===agendaKind)
     row.operator=actor;row.recorded=stamp;row.source='sesi'
    }
    if(kind==='people'||kind==='families')valid(/^[1-4]$/.test(String(row.dusun)))
    if(kind==='people'&&!initial){
     valid(typeof row.nama==='string'&&row.nama.trim())
     if(row.kk!==prev?.kk)valid(data.families.some(f=>f.id===row.kk&&String(f.dusun)===String(row.dusun)))
     const identityChanged=prev&&['nama','nik','kk','dusun','tanggal_lahir','rt','rw','sex'].some(k=>prev[k]!==row[k])
     if(row.verifiedAt&&row.verifiedAt!==prev?.verifiedAt){
      const family=data.families.find(f=>f.id===row.kk)
      valid(family&&String(family.dusun)===String(row.dusun)&&/^\d{16}$/.test(family.no_kk)&&/^\d{16}$/.test(row.nik)&&data.people.filter(x=>x.nik===row.nik).length===1&&data.families.filter(f=>f.no_kk===family.no_kk).length===1)
      valid(!row.out&&data.events.slice(old.data.events.length).some(e=>e.kind==='Verifikasi penduduk'&&e.person===row.id))
      row.verifiedAt=stamp
     }else if(identityChanged||row.out)delete row.verifiedAt
    }
    this.sql.exec('INSERT INTO records VALUES(?,?,?,?)',kind,id,version,JSON.stringify(row))
    changed++
   }
   for(const id of previous.keys())valid(seen.has(id))
  }
  valid(changed&& (initial||data.events.length>old.data.events.length))
  this.sql.exec('INSERT INTO journal VALUES(?,?,?,?)',version,stamp,actor,data.date)
  return reply({revision:version,data})
 }
 news(input,actor){
  const q=this.sql
  q.exec('CREATE TABLE IF NOT EXISTS hj_news (id INTEGER PRIMARY KEY, revision INTEGER, draft TEXT, live TEXT, stamp TEXT, actor TEXT)')
  if(!actor)return reply({items:q.exec('SELECT id,live,stamp FROM hj_news WHERE live IS NOT NULL ORDER BY stamp DESC').toArray().map(r=>({id:r.id,stamp:r.stamp,...JSON.parse(r.live)}))})
  if(!input)return reply({items:q.exec('SELECT id,revision,draft,live,stamp FROM hj_news ORDER BY id DESC').toArray().map(r=>({id:r.id,revision:r.revision,stamp:r.stamp,draft:JSON.parse(r.draft),live:JSON.parse(r.live)}))})
  const {id,revision,action}=input
  valid(Number.isSafeInteger(id)&&id>=0&&Number.isSafeInteger(revision))
  const old=q.exec('SELECT * FROM hj_news WHERE id=?',id).toArray()[0]
  if((id&&!old)||revision!==(old?.revision||0))return reply({},409)
  const next=revision+1
  if(action==='save'){
   const {title,kind,date,time,place,body}=input.draft||{}
   const ok=(x,n)=>typeof x==='string'&&x.length<=n
   valid(['Agenda','Berita','Pengumuman'].includes(kind)&&ok(title,120)&&title.trim()&&ok(body,5000)&&body.trim()&&ok(place,160))
   valid(ok(date,10)&&/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
   valid(ok(time,5)&&(!time||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))
   valid(kind==='Agenda'||(!time&&date<=today()))
   const draft=JSON.stringify({title:title.trim(),kind,date,time,place:place.trim(),body:body.trim()})
   if(!id){
    const row=q.exec('INSERT INTO hj_news(revision,draft,actor) VALUES(?,?,?) RETURNING id',next,draft,actor).toArray()[0]
    return reply({id:row.id,revision:next})
   }
   q.exec('UPDATE hj_news SET revision=?, draft=?, actor=? WHERE id=?',next,draft,actor,id)
  }else{
   valid(old&&input.confirm===true&&(action==='publish'||(action==='withdraw'&&old.live)))
   q.exec('UPDATE hj_news SET revision=?, live=?, stamp=?, actor=? WHERE id=?',next,action==='publish'?old.draft:null,new Date().toISOString(),actor,id)
  }
  return reply({id,revision:next})
 }
 office(input,actor){
  const q=this.sql
  q.exec('CREATE TABLE IF NOT EXISTS hj_office (slot TEXT PRIMARY KEY, revision INTEGER, stamp TEXT, actor TEXT, body TEXT)')
  const get=slot=>q.exec('SELECT revision,stamp,body FROM hj_office WHERE slot=?',slot).toArray()[0]
  const pub=get('published')
  if(!actor)return reply({profile:pub?JSON.parse(pub.body):null,stamp:pub?.stamp})
  const old=get('draft'),revision=old?.revision||0
  if(!input)return reply({revision,profile:old?JSON.parse(old.body):null,published:pub?.revision||0})
  if(input.revision!==revision)return reply({},409)
  const stamp=new Date().toISOString()
  if(input.action==='publish'){
   valid(old&&input.confirm===true&&pub?.revision!==revision)
   q.exec('INSERT OR REPLACE INTO hj_office VALUES(?,?,?,?,?)','published',revision,stamp,actor,old.body)
   return reply({published:revision})
  }
  valid(input.action==='save')
  const {phone,hours,email,team}=input.profile||{}
  const field=(s,n)=>typeof s==='string'&&s.length<=n&&!/[<>\\\x00-\x1f]/.test(s)
  valid(field(phone,32)&&(!phone||/^[+0-9() .-]+$/.test(phone))&&field(hours,250)&&field(email,120)&&(!email||/^[^ @]+@[^ @]+\.[^ @]+$/.test(email)))
  valid(Array.isArray(team)&&team.length<=30)
  const members=team.map(({name,role,unit,photo})=>{
   valid(field(name,90)&&name.trim()&&field(role,80)&&role.trim()&&field(unit,80))
   valid(photo===''||(typeof photo==='string'&&photo.length<=44000&&photo.startsWith('data:image/jpeg;base64,')&&validJPEG(photo.slice(23))))
   return {name,role,unit,photo}
  })
  const body=JSON.stringify({phone,hours,email,team:members})
  q.exec('INSERT OR REPLACE INTO hj_office VALUES(?,?,?,?,?)','draft',revision+1,stamp,actor,body)
  return reply({revision:revision+1})
 }
 facilities(v,actor){
  const q=this.sql
  q.exec('CREATE TABLE IF NOT EXISTS hj_facilities (site INTEGER, version INTEGER, body TEXT, PRIMARY KEY(site,version))')
  q.exec('CREATE TABLE IF NOT EXISTS hj_facility_photos (site INTEGER, version INTEGER, jpeg TEXT NOT NULL, PRIMARY KEY(site,version))')
  if(v?.mode==='photo'){
   valid(Number.isInteger(v.id)&&sites[v.id-1]&&Number.isSafeInteger(v.version)&&v.version>0)
   const row=q.exec('SELECT jpeg FROM hj_facility_photos WHERE site=? AND version=?',v.id,v.version).toArray()[0]
   return row?reply({photo:row.jpeg}):reply({},404)
  }
  if(v===undefined){
   const rows=q.exec('SELECT body FROM (SELECT body,row_number() OVER(PARTITION BY site ORDER BY version DESC) AS rank FROM hj_facilities) WHERE rank<=10 ORDER BY rank').toArray()
   return reply({visits:rows.map(r=>JSON.parse(r.body))})
  }
  const photo=v?.photo
  if(typeof photo!=='string'||photo.length>700000||!photo.startsWith('data:image/jpeg;base64,')||!validJPEG(photo.slice(23)))return reply({issue:'Ambil foto bukti dengan kamera HP, lalu simpan kembali.'},422)
  delete v.photo
  const issue=validateVisit(v,Date.now())
  if(issue)return reply({issue},422)
  const version=q.exec('SELECT COALESCE(MAX(version),0) AS version FROM hj_facilities WHERE site=?',v.id).toArray()[0].version
  if(version!==v.version)return reply({},409)
  const site=sites[v.id-1]
  const visit={...v,hasPhoto:true,note:v.note.trim(),site,operator:actor,recorded:new Date().toISOString(),version:version+1,meters:distance(site,v.lat,v.lon)}
  q.exec('INSERT INTO hj_facilities VALUES(?,?,?)',v.id,visit.version,JSON.stringify(visit))
  q.exec('INSERT INTO hj_facility_photos VALUES(?,?,?)',v.id,visit.version,photo)
  return reply({visit})
 }
 async fetch(req){
  try{
   const path=new URL(req.url).pathname
   if(path==='/public-office')return this.office(null,null)
   if(path==='/public-news')return this.news(null,null)
   if(path==='/news'||path==='/office'){
    const actor=decodeURIComponent(req.headers.get('X-Operator')||'')
    valid(actor)
    const input=req.method==='GET'?null:await req.json()
    return this.storage.transactionSync(()=>path==='/news'?this.news(input,actor):this.office(input,actor))
   }
   if(path==='/facilities'){
    const v=req.method==='GET'?undefined:await req.json()
    const actor=decodeURIComponent(req.headers.get('X-Operator')||'')
    valid(actor)
    return this.storage.transactionSync(()=>this.facilities(v,actor))
   }
   if(req.method==='GET')return reply(this.read())
   const b=await req.json()
   return this.storage.transactionSync(()=>this.commit(b,new URL(req.url).pathname==='/pemdes',decodeURIComponent(req.headers.get('X-SID-Staff')||'')))
  }catch(e){return reply({},e.message==='invalid'||e instanceof SyntaxError?422:500)}
 }
}
