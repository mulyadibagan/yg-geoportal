import {sites as facilitySites} from './fasilitas-data.mjs'
import {familyProfile,profileKind,relations,economy} from './profil-kk.mjs'
import {agendaKind,recordOutgoing} from './agenda.mjs'
import {draft,letterTypes,currentLetter} from './surat.mjs'
import {household,familyKinds} from './keluarga.mjs'
import {mutation,types} from './mutasi.mjs'
import {labels,titles,summarize,distribution,ageText} from './demografi.mjs?v=2'
import {today,change,polygon} from './services.mjs'
import {parseSid} from './sid-parser.mjs'
const $=id=>document.getElementById(id),base='https://webgis-api.yayasangambut.org/api/harapan-jaya/'
const names=['Suka Jadi','Tunas Baru','Sumber Harum','Sungai Makam']
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const numberText=x=>x||'Belum tercatat'
function session(){try{
 const viewer=JSON.parse(sessionStorage.getItem('hjViewer')||'null')
 if(viewer)return /^(hj-view-|yg-google-)/.test(viewer.token)&&viewer.expiresAt>Date.now()?viewer:null
 return JSON.parse(localStorage.getItem('ygEditorSessionV1')||sessionStorage.getItem('ygEditorSessionV1'))}catch{return null}}
let vault,stats,db,byId,counts,token=session()?.token,timer
const lock=(event)=>{if(event?.type==='click'&&dirty&&!confirm('Kunci register dan abaikan perubahan yang belum disimpan?'))return;if(token&&sessionStorage.getItem('hjViewer')){
 sessionStorage.removeItem('hjViewer')
 fetch('https://staff.yayasangambut.org/api/webgis/logout',{method:'POST',headers:{Authorization:'Bearer '+token},keepalive:true,credentials:'omit'}).catch(()=>{})
 }
 dirty=false;db=null;byId=null;token=null;$('workspace')?.remove();$('paper').replaceChildren();location.replace('./#penduduk')}
$('lock').onclick=lock
if(window.top!==window.self)throw Error()
async function call(route,body){
 if(token?.startsWith('hj-view-')&&!(route==='fasilitas'&&!body)&&((body&&body.mode!=='resident')||route!=='register'))throw Error('Akses Pemdes hanya untuk membaca.')
 const r=await fetch(base+route,{...(body?{}:{signal:AbortSignal.timeout(30000)}),method:body?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
 if(!r.ok)throw Error(({403:'Sesi ditolak server SID. Masuk ulang dengan akun terdaftar. (SID-403)',503:'Layanan pemeriksaan sesi SID belum tersedia. Muat ulang halaman. (SID-503)',409:'Register berubah. Buka kembali sebelum menyimpan.',422:'Periksa data, identitas dan hubungan keluarga. Perubahan belum disimpan.'})[r.status]||'Layanan tidak tersedia.')
 return r.json()
}
const opts=a=>a.map(v=>'<option>'+esc(v)+'</option>').join('')
const input=(n,t,v='',type='text')=>'<label>'+t+'<input autocomplete="off" name="'+n+'" type="'+type+'" maxlength="120" value="'+esc(v).replaceAll('"','&quot;')+'"></label>'
let layers,dirty=false,page=0
const byPerson=id=>db.people.find(p=>p.id===id)
async function loadSummary(){
 try{
 const [a,b,c]=await Promise.all(['apb','musrenbang','statistik'].map(k=>fetch(base+k,{cache:'no-store'}).then(r=>r.json())))
 const report=a.reports[0],sum=report?.rows.reduce((s,r)=>s+r.budget,0),real=report?.rows.every(r=>r.spent!=null)?report.rows.reduce((s,r)=>s+r.spent,0):null
 $('overview').innerHTML='<a href="./#keuangan">Belanja kegiatan · '+esc(report?.period||'Belum ada laporan')+'</a><p>'+(report?'Pagu Rp'+sum.toLocaleString('id-ID')+' · Realisasi '+(real==null?'belum lengkap':'Rp'+real.toLocaleString('id-ID')):'Menunggu laporan APB Desa')+'</p><a href="./#musrenbang">'+b.rows.length+' usulan publik</a> · <a href="./#tma">Muka air</a> · <a href="./#karhutla">Karhutla</a><p>Rekap publik · '+esc(c.data?.date||'Arsip 9 Januari 2014')+'</p>'
 }catch{$('overview').textContent='Ringkasan pembangunan belum dapat dimuat.'}
}
const archiveKind='Rekap demografi 2014'
const archiveEvent=()=>db.events?.find(e=>e.kind===archiveKind&&Array.isArray(e.groups))
function drawDemo(){
 const k=$('demoMetric').value,area=$('demoArea').value
 const source=$('demoSource')
 source.options[0].hidden=k!=='age'
 source.options[0].disabled=k!=='age'
 if(k!=='age'&&source.value==='auto')source.value='archive'
 const historic=source.value==='archive',automatic=source.value==='auto'
 const file=archiveEvent()
 $('demoSetup').hidden=!!file||!historic
 const rows=$('demoRows')
 rows.replaceChildren()
 if(historic&&!file){$('demoInfo').textContent='Rekap arsip belum tersedia.';return}
 const date=today()
 const selected=historic?[]:db.people.filter(p=>!p.out&&(automatic||p.verifiedAt)&&(!area||String(p.dusun)===area))
 const groups=historic?file.groups.filter((_,i)=>!area||String(i+1)===area):
  [summarize(selected,date)]
 const values=distribution(groups,k),total=values.reduce((s,[,n])=>s+n,0)
 const unknown=values.find(([label])=>label==='Belum tercatat')?.[1]||0
 const dated=new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'}).format(new Date(date+'T00:00:00Z'))
 $('demoInfo').textContent=automatic?
 'Umur per '+dated+' · '+(total-unknown).toLocaleString('id-ID')+' dari '+total.toLocaleString('id-ID')+' catatan memiliki tanggal lahir yang dapat digunakan. '+selected.filter(p=>!p.verifiedAt).length.toLocaleString('id-ID')+' catatan belum diverifikasi. Catatan keluar dan meninggal dikecualikan.':
 total?(historic?'Arsip 9 Januari 2014':'Terverifikasi · '+date)+' · '+total.toLocaleString('id-ID')+' orang · '+(total-unknown).toLocaleString('id-ID')+' dengan data '+titles[k].toLowerCase()+(k==='age'?' · Umur dihitung pada tanggal laporan.':''):'Belum ada warga terverifikasi untuk pilihan ini.'
 for(const [label,n] of values){
  const line=document.createElement('div'),num=document.createElement('strong'),bar=document.createElement('progress')
  num.textContent=n.toLocaleString('id-ID')+' · '+(100*n/total).toLocaleString('id-ID',{maximumFractionDigits:1})+'%'
  bar.max=total;bar.value=n;bar.setAttribute('aria-label',label)
  line.append(label,num,bar)
  if(label==='Belum tercatat')line.className='unknown'
  rows.append(line)
 }
}
for(const [k,v] of Object.entries(titles))$('demoMetric').add(new Option(v,k))
names.forEach((n,i)=>$('demoArea').add(new Option(n,i+1)))
$('demoArea').onchange=$('demoSource').onchange=drawDemo
$('demoMetric').onchange=()=>{
 if($('demoMetric').value==='age'&&$('demoSource').value!=='verified')$('demoSource').value='auto'
 drawDemo()
}
let ageDay=today(),ageTimer
function refreshAge(){
 const date=today()
 if(date!==ageDay&&db&&$('workspace')){
  ageDay=date
  flowRefresh()
  if($('demoMetric').value==='age')drawDemo()
  const age=$('residentAge')
  if(age)age.textContent=ageText(age.dataset.birth,date)
 }
 clearTimeout(ageTimer)
 if($('workspace'))ageTimer=setTimeout(refreshAge,86400000-(Date.now()+25200000)%86400000+100)
}
refreshAge()
window.addEventListener('focus',refreshAge)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAge()})
$('demoLoad').onclick=async()=>{
 const file=$('demoFile').files[0],source=db
 if(!file||file.size>30000||dirty||archiveEvent())return alert('Pilih rekap awal setelah menyimpan perubahan lain.')
 const raw=await file.arrayBuffer()
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('')
 if(digest!=='1de22eba5175878b4e76d0f5326e5e6b65e8928185de1bd2f5cf855db5170609'||db!==source||dirty)return alert('Berkas tidak cocok dengan rekap SID 2014.')
 if(!confirm('Tambahkan rekap agregat 2014 ke riwayat internal tanpa mengubah biodata warga?'))return
 const next=structuredClone(db)
 next.events??=[]
 next.events.push({kind:archiveKind,date:today(),groups:JSON.parse(new TextDecoder().decode(raw))})
 dirty=true;show(next,false);$('demoFile').value='';$('save').scrollIntoView({block:'center'})
}
function dashboard(){
 drawDemo()
 page=0
 $('edit').hidden=true;$('edit').replaceChildren()
 $('records').innerHTML=''
 const events=db.events||[],plots=db.plots||[],letters=db.letters||[]
 $('totals').textContent=db.people.filter(p=>!p.out).length+' catatan tanpa mutasi keluar baru · '+db.people.filter(p=>p.out).length+' keluar atau meninggal · '+letters.length+' draf surat · '+plots.length+' bidang'
 $('family').textContent='Keluarga ('+db.families.length+')'
 $('changes').textContent='Riwayat ('+events.length+')'
 $('letters').textContent='Surat ('+letters.length+')'
 $('plots').textContent='Tanah ('+plots.length+')'
 $('records').hidden=true
}
function display(content){
 $('records').hidden=false;$('records').innerHTML=content;$('records').scrollIntoView({block:'nearest'})
}
$('changes').onclick=()=>display('<h3>Riwayat pencatatan</h3>'+((db.events||[]).slice().reverse().map(x=>'<p>'+esc(x.date)+' · '+esc(x.kind)+(x.effective?' · Kejadian '+esc(x.effective)+(x.to?' · '+esc(names[x.from-1])+' → '+esc(names[x.to-1]):''):'')+(x.operator?' · '+esc(x.operator):'')+' · '+(x.kind===archiveKind?'4 dusun · 1.590 catatan':x.kind==='Perbaikan tautan KK'?esc(x.ref)+' · '+esc(x.reason)+' · '+esc(x.operator)+' ('+esc(x.source)+') · '+esc(new Date(x.recorded).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB<br>'+esc(reviewStates[x.previousReview?.result]||reviewStates.pending)+' → Belum diperiksa':x.kind==='Pemeriksaan arsip KK'?esc(x.ref)+' · '+esc(reviewStates[x.result])+' · '+esc(x.operator)+' ('+esc(x.source)+')':x.kind==='Referensi arsip KK'?esc(x.ref)+' · '+esc(x.operator):esc(byPerson(x.person)?.nama))+(x.kind==='Hubungkan KK'?'<br>KK …'+esc(x.last4)+' · Operator ('+esc(x.operatorSource)+') '+esc(x.operator)+' · '+esc(new Date(x.recorded).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB':'')+'</p>').join('')||'Belum ada perubahan.'))
function profileView(f){
 const source=db,people=db.people.filter(p=>p.kk===f.id&&!p.out)
 const history=db.events.filter(e=>e.kind===profileKind&&e.family===f.id)
 const latest=history.at(-1),head=f.headId??null
 const aids=history.filter(e=>e.aid).sort((a,b)=>b.aid.received.localeCompare(a.aid.received))
 const options=(list,value)=>list.map(x=>'<option'+(x===value?' selected':'')+'>'+esc(x)+'</option>').join('')
 const canEdit=people.length&&(!vault.readOnly||vault.canProfile)
 display('<button id="allFamilies">Daftar keluarga</button><h3>Profil keluarga · KK …'+esc(String(f.no_kk||'').slice(-4))+'</h3><p>'+esc(names[f.dusun-1]||'Dusun belum diketahui')+' · '+people.length+' anggota aktif</p>'+
 '<form id="familyProfile"><fieldset '+(canEdit?'':'disabled')+'><legend>Anggota aktif</legend>'+
 (head==null?'<p>Tetapkan kepala keluarga dari profil penduduk sebelum mengisi hubungan anggota.</p>':'')+
 people.map((p,i)=>{
  const rel=latest?.head===head?latest?.links.find(x=>x[0]===p.id)?.[1]:null
  return '<article><strong>'+esc(p.nama)+'</strong> · '+esc(ageText(p.tanggal_lahir,today()))+'<p>Pendidikan · '+esc(labels.pendidikan_terakhir[p.pendidikan_terakhir]||'Belum tercatat')+'<br>Pekerjaan · '+esc(labels.usaha[p.usaha]||'Belum tercatat')+'</p>'+
   (p.id===head?'<b>Kepala keluarga</b>':head==null?'':'<label>Hubungan dengan kepala keluarga<select data-rel="'+i+'">'+options(relations,rel)+'</select></label>')+'</article>'
 }).join('')+'</fieldset><fieldset '+(canEdit?'':'disabled')+'><legend>Kondisi ekonomi</legend><label>Pemenuhan kebutuhan menurut keluarga<select name="condition">'+options(economy,latest?.condition)+'</select></label><p>Catatan pendampingan. Tidak menentukan kelayakan bantuan.</p>'+
 (latest?'<small>Pembaruan terakhir · '+esc(latest.date)+' · '+esc(latest.operator)+'</small>':'')+'</fieldset>'+
 '<h3>Riwayat penerimaan bantuan</h3>'+(aids.map(e=>'<p>'+esc(e.aid.received)+' · '+esc(e.aid.program)+'<br><small>Dicatat oleh '+esc(e.operator)+'</small></p>').join('')||'<p>Belum ada penerimaan tercatat.</p>')+
 (canEdit?'<label><input type="checkbox" id="addBenefit"> Catat penerimaan bantuan</label><div id="benefitForm" hidden>'+input('program','Nama program')+input('received','Tanggal diterima','','date')+'</div><p role="alert"></p><button>Simpan profil keluarga</button>':'')+'</form>')
 $('allFamilies').onclick=()=>$('family').click()
 if(!canEdit)return
 const form=$('familyProfile'),fields=form.elements
 fields.program.maxLength=80;fields.received.max=today()
 $('addBenefit').onchange=()=>{$('benefitForm').hidden=!$('addBenefit').checked}
 form.onsubmit=async e=>{
  e.preventDefault()
  try{
   if(dirty||db!==source)throw Error('Simpan perubahan register dan buka kembali profil keluarga.')
   const links=[...form.querySelectorAll('[data-rel]')].map(x=>[people[x.dataset.rel].id,x.value])
   const aid=$('addBenefit').checked?{program:fields.program.value.trim(),received:fields.received.value}:null
   const action={mode:'resident',kind:profileKind,person:people[0].id,fields:{family:f.id,head,links,condition:fields.condition.value,aid}}
   familyProfile(db,action)
   if(!confirm('Simpan profil berdasarkan data yang sudah diperiksa bersama keluarga?'))return
   $('workspace').inert=true
   const result=await call('register',{revision:vault.revision,...action})
   if(!token)return
   activate(result);profileView(byId.get(f.id))
   $('familyProfile').querySelector('[role=alert]').textContent='Profil tersimpan · revisi '+result.revision
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
  finally{$('workspace').inert=false}
 }
}
$('family').onclick=()=>{
 const personIndex=new Map(db.people.map((p,i)=>[p,i]))
 const members=new Map()
 for(const person of db.people){
  if(!members.has(person.kk))members.set(person.kk,[])
  members.get(person.kk).push(person)
 }
 const rows=db.families.map((f,index)=>({
  f,index,area:names.findIndex((_,i)=>String(i+1)===String(f.dusun)),
  linked:!!f.kkArchives?.some(d=>/^[\w-]{10,200}$/.test(d.fileId||''))
 }))
 const areas=names.map((name,i)=>[i,name])
 if(rows.some(r=>r.area===-1))areas.push([-1,'Dusun belum dikenali'])
 const docs=db.families.flatMap(f=>f.kkArchives||[])
 const status=d=>d.review?.result||'pending'
 const summary=items=>{
  const n=items.filter(r=>r.linked).length
  return n+' dari '+items.length+' KK punya referensi · '+(items.length-n)+' belum'
 }
 display('<h3>Referensi arsip KK</h3><p><strong>'+summary(rows)+'</strong></p>'+
 '<p>Pemeriksaan manual per dokumen · '+Object.entries(reviewStates).map(([k,label])=>label+' '+docs.filter(d=>status(d)===k).length).join(' · ')+'</p>'+
 '<details><summary>Rekap per dusun</summary><p>Setiap keluarga dihitung sekali meskipun memiliki beberapa versi. Status ini tidak memeriksa isi atau izin file di Drive.</p>'+
 areas.map(([id,name])=>{
  const group=rows.filter(r=>r.area===id)
  return '<div><strong>'+esc(name)+'</strong><br>'+summary(group)+(group.some(r=>!r.linked)?'<br><button type="button" data-missing-kk="'+id+'">Lihat yang belum · '+esc(name)+'</button>':'')+'</div>'
 }).join('')+'</details><h3>Daftar keluarga</h3>'+
 '<label>Dusun <select id="fArea"><option value="">Semua dusun</option>'+areas.map(([id,name])=>'<option value="'+id+'">'+esc(name)+'</option>').join('')+'</select></label>'+
 '<label>Referensi Drive <select id="fState"><option value="">Semua KK</option><option value="missing">Belum ada referensi</option><option value="linked">Sudah ada referensi</option>'+Object.entries(reviewStates).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+
 '<label>Nama, nomor KK atau kode arsip <input id="fq" autocomplete="off"></label><button type="button" id="fClear">Atur ulang</button><p role="status" id="fCount"></p><div id="fl"></div>')
 const list=()=>{
 const v=$('fq').value.trim().toLowerCase(),area=$('fArea').value,state=$('fState').value
 let count=0
 $('fl').innerHTML=rows.map(({f,index,area:id,linked})=>{
 if(area!==''&&String(id)!==area)return ''
 if(state==='linked'&&!linked||state==='missing'&&linked)return ''
 if(Object.hasOwn(reviewStates,state)&&!f.kkArchives?.some(d=>status(d)===state))return ''
 const a=members.get(f.id)||[]
 if(v&&!String(f.no_kk||'').includes(v)&&!f.kkArchives?.some(d=>d.ref.toLowerCase().includes(v))&&!a.some(x=>x.nama.toLowerCase().includes(v)))return ''
 count++
 return '<details><summary>'+esc(numberText(f.no_kk))+' · '+(names[id]||'Dusun belum dikenali')+' · '+a.length+' anggota · '+(linked?'Ada referensi':'Belum ada referensi')+'</summary><button type="button" data-profile="'+index+'">Profil keluarga</button><p>Kepala keluarga · '+esc(a.find(x=>!x.out&&x.id===f.headId)?.nama||'Belum ditetapkan')+'</p>'+a.map(p=>'<button class="member" data-person="'+personIndex.get(p)+'">'+esc(p.nama)+' · '+esc(p.out?.kind||(p.verifiedAt?'Terverifikasi':'Belum diverifikasi'))+'</button>').join('')+archiveList(f,index)+'<button type="button" data-archive="'+index+'">Catat referensi arsip</button></details>'
 }).join('')||'Tidak ada hasil.'
 $('fl').querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>profileView(db.families[+b.dataset.profile]))
 $('fl').querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>openResident(db.people[+b.dataset.person],b))
 $('fl').querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>{
  const f=db.families[+b.dataset.review]
  reviewArchive(f,f.kkArchives[+b.dataset.doc])
 })
 $('fl').querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>archiveForm(db.families[+b.dataset.archive]))
 $('fCount').textContent=count+' keluarga'
 }
 const filter=(area,state)=>{
  $('fq').value='';$('fArea').value=area;$('fState').value=state;list()
  $('fState').focus();$('fArea').scrollIntoView({block:'center'})
 }
 $('records').querySelectorAll('[data-missing-kk]').forEach(b=>b.onclick=()=>filter(b.dataset.missingKk,'missing'))
 $('fClear').onclick=()=>filter('','')
 $('fq').oninput=$('fArea').onchange=$('fState').onchange=list;list()
}
function letterBody(v,info={}){
 const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}):'Belum tercatat'
 const rows=[['Nama',v.nama],['NIK',v.nik],['Tanggal lahir',date(v.lahir)],['Jenis kelamin',({1:'Laki-laki',2:'Perempuan'})[v.sex]],['Alamat','Dusun '+names[v.dusun-1]+', RT '+(v.rt||'—')+' / RW '+(v.rw||'—')+', Desa Harapan Jaya']]
 const label=['Keterangan domisili','Nama, jenis dan lokasi usaha','Tujuan pengantar','Hal yang diterangkan'][letterTypes.indexOf(v.type)]
 return '<div class="letterSheet"><center>PEMERINTAH KABUPATEN INDRAGIRI HILIR<br>KECAMATAN TEMPULING<br><strong>DESA HARAPAN JAYA</strong>'+(info.address?'<br>'+esc(info.address):'')+'<hr><h3>'+esc(v.type.toUpperCase())+'</h3>'+esc(v.number)+'<p>DRAF · BELUM DISAHKAN</p></center><p>Berdasarkan register Desa Harapan Jaya, tercatat penduduk berikut.</p><dl>'+rows.map(([k,x])=>'<dt>'+k+'</dt><dd>'+esc(x||'Belum tercatat')+'</dd>').join('')+'</dl>'+
 (v.type===letterTypes[0]?'<p>Yang bersangkutan tercatat berdomisili di alamat tersebut.</p>':'')+
 (v.detail?'<p><b>'+esc(label)+'</b><br>'+esc(v.detail)+'</p>':'')+'<p><b>Keperluan</b><br>'+esc(v.purpose)+'</p><p>Harapan Jaya, '+date(info.issued||v.date)+'</p>'+(info.office||info.signer?'<p>'+esc(info.office)+'<br><br>'+esc(info.signer)+'</p>':'')+'<hr><small>Bahan pemeriksaan Pemerintah Desa. Nomor draf ini hanya untuk pencatatan internal.</small></div>'
}
function agenda(){
 const letters=new Map(db.letters.map((v,i)=>[v.id,{v,i}]))
 const rows=db.events.filter(x=>x.kind===agendaKind).reverse()
 display('<button id="draftList">Daftar draf</button><h3>Buku agenda surat keluar</h3>'+input('query','Cari nomor, nama, tujuan atau penandatangan')+'<label>Bulan surat<input type="month" id="agMonth"></label><button id="agReset">Semua surat</button><p id="agCount"></p><div id="agSummary"></div><button id="agTotals">Cetak rekap tanpa nama</button> <button id="agBook">Cetak agenda internal</button><p id="agNote" role="status"></p><div id="agRows"></div>')
 $('draftList').onclick=()=>$('letters').click()
 const q=$('records').querySelector('[name=query]')
 const monthName=key=>new Date(key+'-01T00:00:00Z').toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'})
 $('agReset').onclick=()=>{q.value='';$('agMonth').value='';render()}
 function render(){
  const hits=rows.filter(x=>x.issued.startsWith($('agMonth').value)&&[x.ref,x.number,x.to,x.signer,letters.get(x.letter)?.v.nama,letters.get(x.letter)?.v.type].join(' ').toLowerCase().includes(q.value.toLowerCase().trim()))
  $('agCount').textContent=hits.length+' surat keluar'
  const months=new Map()
  for(const x of hits){
   const key=x.issued.slice(0,7)
   if(!months.has(key))months.set(key,new Map())
   const group=months.get(key),type=letters.get(x.letter).v.type
   group.set(type,(group.get(type)||0)+1)
  }
  const summary=[...months.keys()].sort().reverse().map(key=>{
   const group=months.get(key),total=[...group.values()].reduce((s,n)=>s+n,0)
   return '<section class="agPeriod"><strong>'+esc(monthName(key))+' · '+total+' surat</strong><dl>'+[...group].sort().map(([type,n])=>'<div><dt>'+esc(type)+'</dt><dd>'+n+'</dd></div>').join('')+'</dl></section>'
  }).join('')
  $('agSummary').innerHTML=summary
  $('agNote').textContent=hits.length?'Cetakan mengikuti filter. Agenda internal memuat nama warga.':''
  $('agTotals').disabled=$('agBook').disabled=!hits.length
  function print(internal){
   if(!hits.length||!token||session()?.token!==token||session().expiresAt<=Date.now())return
   const safe=value=>esc(String(value??'').replace(/(?:\d[ .-]*){16,}/g,'[disamarkan]'))
   const period=$('agMonth').value?monthName($('agMonth').value):'Semua bulan'
   const title=internal?'Buku agenda surat keluar · Internal':'Rekap bulanan surat keluar'
   const detail=internal?'<table><thead><tr><th>Tanggal dan agenda</th><th>Nomor dan jenis</th><th>Nama dan tujuan</th><th>Penandatangan</th></tr></thead><tbody>'+[...hits].sort((a,b)=>a.issued.localeCompare(b.issued)||a.ref.localeCompare(b.ref)).map(x=>{
    const v=letters.get(x.letter).v
    return '<tr><td>'+esc(x.issued)+'<br>'+esc(x.ref)+'</td><td>'+safe(x.number)+'<br>'+esc(v.type)+'</td><td>'+safe(v.nama)+'<br>'+safe(x.to)+'</td><td>'+safe(x.office)+'<br>'+safe(x.signer)+'</td></tr>'
   }).join('')+'</tbody></table>':summary
   const paper=$('paper')
   try{
    paper.innerHTML='<div class="agPrint"><strong>Desa Harapan Jaya · Kecamatan Tempuling</strong><h2>'+title+'</h2><p>'+esc(period)+(q.value.trim()?' · Hasil pencarian terbatas':'')+' · '+hits.length+' surat</p>'+detail+'<p>Dicetak '+today()+' · Register revisi '+vault.revision+'</p></div>'
    paper.hidden=false;window.print()
   }finally{paper.hidden=true;paper.replaceChildren()}
  }
  $('agTotals').onclick=()=>print(false)
  $('agBook').onclick=()=>print(true)
  $('agRows').innerHTML=hits.map(x=>{
   const {v,i}=letters.get(x.letter)
   return '<article><strong>Agenda '+esc(x.ref)+' · '+esc(x.issued)+'</strong><p>'+esc(x.number)+' · '+esc(v.type)+' · '+esc(v.nama)+'</p><p>Tujuan · '+esc(x.to)+'<br>'+esc(x.office)+' · '+esc(x.signer)+'<br>Dicatat oleh '+esc(x.operator)+'</p><button data-show="'+i+'">Lihat draf asal</button></article>'
  }).join('')||'<p>Belum ada surat yang cocok.</p>'
  $('agRows').querySelectorAll('button').forEach(b=>b.onclick=()=>previewLetter(db.letters[b.dataset.show]))
 }
 q.oninput=$('agMonth').oninput=$('agMonth').onchange=render;render()
}
function previewLetter(v){
 const entry=db.events.find(x=>x.kind===agendaKind&&x.letter===v.id)
 const valid=currentLetter(v,byPerson(v.person))&&!dirty
 const enabled=valid&&!entry&&(!vault.readOnly||vault.canAgenda)
 const controls=enabled?'<details id="agDetails"><summary>Kop, penandatangan dan nomor surat keluar</summary><form id="agForm" autocomplete="off"><p>Alamat dan penandatangan dapat ditinjau pada draf. Catat nomor resmi setelah surat disahkan Pemdes.</p><div class="pair">'+input('address','Alamat kantor pada kop (opsional)')+input('office','Jabatan penandatangan')+input('signer','Nama penandatangan')+input('to','Tujuan surat')+input('number','Nomor resmi dari Pemdes')+input('issued','Tanggal surat',today(),'date')+'</div><label><input type="checkbox" required> Saya sudah memeriksa surat yang disahkan Pemdes dan mencocokkan nomor resminya.</label><p role="alert"></p><button>Catat surat keluar</button></form></details>':''
 display('<button id="backLetters">Daftar surat</button> <button id="agenda">Agenda surat keluar</button> '+(valid?'<button id="printDraft">Cetak draf / Simpan PDF</button>':'<p>Draf lama atau biodata berubah. Periksa data dan buat draf baru sebelum mencetak.</p>')+(entry?'<p>Agenda '+esc(entry.ref)+' · Nomor resmi '+esc(entry.number)+' · '+esc(entry.issued)+'</p>':'')+controls+'<div id="draftBody"></div>')
 $('agenda').onclick=agenda
 const fields=()=>enabled?Object.fromEntries(new FormData($('agForm'))):entry||{}
 const body=()=>letterBody(v,fields())
 const render=()=>{$('draftBody').innerHTML=body()}
 render()
 if(enabled){
  const form=$('agForm')
  form.oninput=render
  form.onsubmit=async e=>{
   e.preventDefault()
   try{
    const action={mode:'resident',kind:agendaKind,person:v.person,fields:{...fields(),letter:v.id}}
    recordOutgoing(db,action)
    if(dirty||!confirm('Catat nomor '+action.fields.number+' pada agenda surat keluar?'))return
    $('workspace').inert=true
    const result=await call('register',{revision:vault.revision,...action})
    if(!token)return
    activate(result);agenda()
   }catch(err){form.querySelector('[role=alert]').textContent=err.message}
   finally{$('workspace').inert=false}
  }
 }
 $('backLetters').onclick=()=>$('letters').click()
 if(valid)$('printDraft').onclick=async()=>{
  try{
   const saved=await call('register')
   if(!token||dirty||saved.revision!==vault.revision||!currentLetter(v,saved.data.people.find(x=>x.id===v.person)))return alert('Register berubah. Buka kembali sebelum mencetak.')
   $('paper').innerHTML=body();$('paper').hidden=false;window.print()
  }catch{alert('Data belum dapat diperiksa. Coba lagi.')}
  finally{$('paper').hidden=true;$('paper').replaceChildren()}
 }
}
$('letters').onclick=()=>{
 display('<button id="agenda">Agenda surat keluar</button><h3>Draf surat</h3>'+((db.letters||[]).map((v,i)=>'<button data-letter="'+i+'">'+esc(v.number)+' · '+esc(v.type)+' · '+esc(v.nama)+'</button> ').reverse().join('')||'Buka profil warga terverifikasi dan pilih Surat.'))
 $('agenda').onclick=agenda
 document.querySelectorAll('[data-letter]').forEach(b=>b.onclick=()=>previewLetter(db.letters[b.dataset.letter]))
}
function letterForm(p){
 if(dirty)return alert('Simpan perubahan terlebih dahulu.')
 const el=$('edit')
 el.hidden=false
 el.innerHTML='<h3>Surat · '+esc(p.nama)+'</h3><form autocomplete="off"><label>Jenis surat<select name="type">'+opts(letterTypes)+'</select></label><label><span id="detailLabel"></span><textarea name="detail" maxlength="240"></textarea></label><label>Keperluan<textarea name="purpose" maxlength="240" required></textarea></label><p role="alert"></p><button>Pratinjau draf</button> <button type="button">Batal</button></form><div id="letterReview"></div>'
 const form=el.querySelector('form'),f=form.elements
 f.type.onchange=()=>{
  $('detailLabel').textContent=['Keterangan tambahan (opsional)','Nama, jenis dan lokasi usaha','Instansi atau tujuan pengantar','Hal yang diterangkan'][f.type.selectedIndex]
  f.detail.required=f.type.selectedIndex!==0;f.detail.value=''
 }
 f.type.onchange()
 form.oninput=()=>$('letterReview').replaceChildren()
 form.querySelector('button[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   if(dirty||!db.people.includes(p))throw Error('Buka kembali profil warga.')
   const action={mode:'resident',kind:'Surat',person:p.id,fields:Object.fromEntries(new FormData(form))}
   const next=draft(db,action)
   $('letterReview').innerHTML=letterBody(next.letters.at(-1))+'<button id="keepDraft">Simpan draf</button>'
   $('keepDraft').onclick=async()=>{
    if(dirty||!db.people.includes(p))return
    $('workspace').inert=true
    try{
     const result=await call('register',{revision:vault.revision,...action})
     if(!token)return
     activate(result);previewLetter(result.data.letters.at(-1))
    }catch(err){form.querySelector('p').textContent=err.message}
    finally{$('workspace').inert=false}
   }
   $('letterReview').scrollIntoView({block:'start'})
  }catch(err){form.querySelector('p').textContent=err.message}
 }
 el.scrollIntoView({block:'center'})
}
async function geodata(){return layers??=(await (await fetch('./layers.json')).json()).dusun}
$('plots').onclick=async()=>{
 if(!db.plots?.length)return display('Pilih warga untuk menambahkan bidang.')
 try{
 const rings=await geodata()
 display('<h3>Peta bidang internal</h3><small>Sketsa lokasi dari titik yang dicatat. Periksa batas dan hak pada dokumen asli.</small><div id="parcel"></div>'+db.plots.map((p,i)=>'<button data-plot="'+i+'">'+esc(p.number)+' · '+esc(byPerson(p.person)?.nama)+'</button> ').join(''))
 document.querySelectorAll('[data-plot]').forEach(b=>b.onclick=()=>{
 const r=db.plots[b.dataset.plot],all=rings.flatMap(d=>d[0])
 function map(points,shapes){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.max(...ys),scale=Math.min(430/(Math.max(...xs)-x),275/(y-Math.min(...ys)))
 const project=([a,b])=>[10+(a-x)*scale,10+(y-b)*scale].join(',')
 return '<svg viewBox="0 0 450 295" width="100%">'+shapes.map((s,i)=>'<polygon stroke="#07554b" fill="'+(i===shapes.length-1?'#e4a137':'#d8eee1')+'" points="'+s.map(project).join(' ')+'"/>').join('')+'<circle fill="#bd5725" r="4" cx="'+project(r.ring[0]).split(',')[0]+'" cy="'+project(r.ring[0]).split(',')[1]+'"/></svg>'
 }
 $('parcel').innerHTML='<p>'+esc(r.location)+' · '+esc(r.area)+' m² · '+esc(r.date)+'</p><div class="pair"><div>Posisi di desa'+map(all,[...rings.map(d=>d[0]),r.ring])+'</div><div>Detail bidang'+map(r.ring,[r.ring])+'</div></div>'
 });document.querySelector('[data-plot]').click()
 }catch{display('Peta bidang belum dapat dimuat.')}
}
function verifyHousehold(data,person,no){
 if(!person?.id||person.out||data.people.filter(x=>x.id===person.id).length!==1)throw Error('Periksa status dan identitas penduduk.')
 if(data.families.some(f=>f.id===person.kk))throw Error('Penduduk sudah terhubung ke KK.')
 if(!/^\d{16}$/.test(no))throw Error('Masukkan nomor KK 16 digit.')
 const matches=data.families.filter(f=>String(f.no_kk)===no)
 if(!matches.length)throw Error('KK tidak ditemukan. Periksa nomor pada dokumen.')
 const f=matches[0]
 if(matches.length!==1||!f.id||data.families.filter(x=>x.id===f.id).length!==1)throw Error('Identitas KK tidak unik. Periksa register keluarga.')
 if(!/^[1-4]$/.test(String(f.dusun))||String(person.dusun)!==String(f.dusun))throw Error('Dusun berbeda atau belum dikenali. Periksa alamat terlebih dahulu.')
 return f
}
function operatorName(){
 const user=session()
 return [user?.email,user?.user?.email,user?.name,user?.user?.name].find(x=>typeof x==='string'&&x.trim())?.trim()
}
function driveId(value){
 try{
  const url=new URL(value)
  if(url.origin!=='https://drive.google.com'||url.username||url.password)return ''
  const id=url.pathname==='/open'?url.searchParams.get('id'):url.pathname.match(/^\/file\/d\/([\w-]+)(?:\/view|\/preview)?\/?$/)?.[1]
  return /^[\w-]{10,200}$/.test(id||'')?id:''
 }catch{return ''}
}
const reviewStates={pending:'Belum diperiksa',verified:'Sesuai dan akses terbatas',access:'File tidak dapat dibuka',unknown:'Izin belum dapat diperiksa',sharing:'Izin perlu diperbaiki',mismatch:'Dokumen tidak sesuai'}
function correctArchiveLink(f,d){
 const source=db,account=operatorName(),el=$('edit')
 el.innerHTML='<h3>Perbaiki tautan · '+esc(d.ref)+'</h3><p>KK …'+esc(String(f.no_kk).slice(-4))+' · Terbit '+esc(d.issued)+'</p><p>Gunakan untuk salinan dokumen yang sama. Jika tanggal terbit berubah, catat arsip baru. File dan izin di Drive tetap seperti semula.</p>'+
 '<form autocomplete="off"><label>Tautan file Google Drive pengganti<input name="drive" type="url" maxlength="2048" required></label>'+
 '<label>Alasan<select name="reason" required><option value="">Pilih alasan</option><option>Tautan salah</option><option>File lama tidak tersedia</option><option>Salinan lebih jelas</option></select></label>'+
 (account?'<p>Operator · '+esc(account)+'</p>':input('operator','Nama operator'))+
 '<label><input type="checkbox" name="checkedDoc" required> Saya sudah mencocokkan nomor KK, tanggal terbit dan akses terbatas file pengganti.</label><p role="status"></p><button>Ganti tautan</button> <button type="button">Batal</button></form>'
 const form=el.querySelector('form')
 form.querySelector('[type=button]').onclick=()=>reviewArchive(f,d)
 form.onsubmit=e=>{
  e.preventDefault()
  const warn=msg=>form.querySelector('[role=status]').textContent=msg
  const fileId=driveId(form.elements.drive.value.trim()),operator=account||form.elements.operator.value.trim(),reason=form.elements.reason.value
  if(!fileId)return warn('Gunakan tautan file Google Drive.')
  if(fileId===d.fileId)return warn('Tautan mengarah ke file yang sama.')
  if(!reason||!operator||!form.elements.checkedDoc.checked)return warn('Lengkapi alasan, operator dan konfirmasi.')
  if(db!==source||!token||session()?.token!==token||!(session()?.expiresAt>Date.now()))return warn('Buka kembali register.')
  if(db.families.some(x=>x.kkArchives?.some(a=>a.fileId===fileId)))return warn('File sudah tercatat pada arsip lain.')
  if(!confirm('Ganti tautan '+d.ref+' dan kembalikan status ke Belum diperiksa?'))return
  const next=structuredClone(db)
  const doc=next.families[db.families.indexOf(f)].kkArchives[f.kkArchives.indexOf(d)]
  next.events??=[]
  next.events.push({kind:'Perbaikan tautan KK',date:today(),recorded:new Date().toISOString(),familyId:f.id,ref:d.ref,operator,source:account?'sesi':'manual',reason,previousFileId:d.fileId,fileId,previousReview:d.review||null})
  doc.fileId=fileId
  delete doc.review
  dirty=true;show(next,false)
  $('notice').textContent='Tautan diperbarui. Simpan perubahan, lalu periksa ulang dokumen.'
  $('save').scrollIntoView({block:'center'})
 }
 el.scrollIntoView({block:'center'})
}
function reviewArchive(f,d){
 const source=db,account=operatorName(),el=$('edit')
 const link=/^[\w-]{10,200}$/.test(d.fileId||'')?'<a href="https://drive.google.com/file/d/'+d.fileId+'/view" target="_blank" rel="noopener noreferrer">Buka file di Drive ↗</a>':''
 el.hidden=false
 el.innerHTML=link+'<h3>Periksa arsip '+esc(d.ref)+'</h3><p>KK …'+esc(String(f.no_kk).slice(-4))+' · Terbit '+esc(d.issued)+'</p><p>Buka PDF di Drive. Cocokkan nomor KK dan tanggal terbit. Periksa akses umum serta daftar orang yang memiliki akses. Jika izin tidak dapat diperiksa, jangan tandai sesuai.</p><form autocomplete="off"><label>Hasil pemeriksaan <select required name="result"><option value="">Pilih hasil</option>'+Object.entries(reviewStates).slice(1).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+(account?'<p>Operator · '+esc(account)+'</p>':input('operator','Nama operator'))+'<p role="status"></p><button>Catat hasil</button> <button type="button">Batal</button></form>'
 const repair=document.createElement('button')
 repair.type='button';repair.textContent='Perbaiki tautan';repair.onclick=()=>correctArchiveLink(f,d)
 el.append(repair)
 const form=el.querySelector('form')
 form.querySelector('[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=e=>{
  e.preventDefault()
  const result=form.elements.result.value,operator=account||form.elements.operator.value.trim()
  const warn=message=>form.querySelector('[role=status]').textContent=message
  if(!link&&result==='verified')return warn('Referensi file tidak valid.')
  if(!operator||!Object.hasOwn(reviewStates,result)||result==='pending')return warn('Lengkapi hasil dan operator.')
  if(source!==db||!token||session()?.token!==token||!(session()?.expiresAt>Date.now()))return warn('Buka kembali register.')
  if(!confirm('Catat hasil untuk '+d.ref+' · '+reviewStates[result]+'?'))return
  const next=structuredClone(db),recorded=new Date().toISOString()
  const review={result,operator,source:account?'sesi':'manual',recorded}
  next.families[db.families.indexOf(f)].kkArchives[f.kkArchives.indexOf(d)].review=review
  next.events??=[]
  next.events.push({...review,kind:'Pemeriksaan arsip KK',date:today(),familyId:f.id,ref:d.ref})
  dirty=true;show(next,false)
  $('notice').textContent='Hasil belum tersimpan. Pilih Simpan perubahan.'
  $('save').scrollIntoView({block:'center'})
 }
 el.scrollIntoView({block:'center'})
}
function archiveList(f,index){
 const docs=[...(f.kkArchives||[])].sort((a,b)=>b.issued.localeCompare(a.issued))
 return '<h4>Referensi arsip KK ('+docs.length+')</h4>'+docs.map(d=>'<p>Terbit '+esc(d.issued)+' · '+esc(d.ref)+'<br>Dicatat oleh '+esc(d.operator)+' ('+esc(d.source)+')'+(/^[\w-]{10,200}$/.test(d.fileId||'')?'<br><a target="_blank" rel="noopener noreferrer" href="https://drive.google.com/file/d/'+d.fileId+'/view">Buka KK di Google Drive ↗</a>':'')+'<br>'+esc(reviewStates[d.review?.result]||reviewStates.pending)+(d.review?' · '+esc(d.review.operator)+' · '+esc(new Date(d.review.recorded).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB':'')+(index===undefined?'':'<br><button type="button" data-review="'+index+'" data-doc="'+f.kkArchives.indexOf(d)+'">Periksa arsip '+esc(d.ref)+'</button>')+'</p>').join('')
}
function archiveForm(f){
 const source=db,account=operatorName(),el=$('edit')
 el.hidden=false
 el.innerHTML='<h3>Referensi arsip · KK …'+esc(String(f.no_kk).slice(-4))+'</h3><p>Gunakan kode penyimpanan internal tanpa NIK, nomor KK atau tautan. Simpan PDF di folder privat Google Drive. Periksa akses file di Drive sebelum menyalin tautan. SID hanya menyimpan referensi.</p><form autocomplete="off">'+input('ref','Kode arsip')+input('issued','Tanggal terbit','','date')+input('drive','Tautan file Google Drive','','url')+(account?'<p>Operator · '+esc(account)+'</p>':input('operator','Nama operator'))+'<label><input name="checkedDoc" type="checkbox"> Saya sudah mencocokkan KK dan tanggal terbit serta memeriksa bahwa akses Drive dibatasi untuk pihak berwenang.</label><p role="status"></p><button>Catat referensi</button> <button type="button">Batal</button></form>'
 const form=el.querySelector('form')
 form.elements.drive.maxLength=2048
 form.querySelector('[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=async e=>{
  e.preventDefault()
  const msg=form.querySelector('p[role=status]'),ref=form.elements.ref.value.trim().toUpperCase(),issued=form.elements.issued.value,operator=account||form.elements.operator.value.trim(),fileId=driveId(form.elements.drive.value.trim())
  try{
   if(!/^[A-Z0-9_-]{3,48}$/.test(ref)||/\d{16}/.test(ref))throw Error('Gunakan 3–48 huruf, angka, tanda hubung atau garis bawah tanpa nomor identitas.')
   if(!issued||issued>today()||!operator||!form.elements.checkedDoc.checked)throw Error('Periksa tanggal terbit, nama operator dan konfirmasi dokumen.')
   if(!f.id||!/^\d{16}$/.test(String(f.no_kk))||source.families.some(x=>x!==f&&(x.id===f.id||String(x.no_kk)===String(f.no_kk))))throw Error('Periksa identitas keluarga dan nomor KK.')
   if(!fileId)throw Error('Gunakan tautan file Google Drive, bukan tautan folder.')
   if(!form.isConnected||db!==source||!token||session()?.token!==token||!(session()?.expiresAt>Date.now()))throw Error('Sesi atau register berubah.')
   if(db.families.some(x=>x.kkArchives?.some(d=>d.ref===ref||fileId===d.fileId)))throw Error('Kode arsip atau PDF sudah tercatat.')
   if(!confirm('Catat '+ref+' untuk KK …'+String(f.no_kk).slice(-4)+' terbit '+issued+'?'))return
   const next=structuredClone(db),target=next.families.find(x=>x.id===f.id),recorded=new Date().toISOString()
   target.kkArchives??=[]
   target.kkArchives.push({ref,issued,fileId,operator,source:account?'sesi':'manual',recorded})
   next.events??=[]
   next.events.push({kind:'Referensi arsip KK',date:today(),familyId:f.id,operator,ref,recorded})
   dirty=true;show(next,false)
   $('notice').textContent='Referensi belum tersimpan. Pilih Simpan perubahan.'
   $('save').scrollIntoView({block:'center'})
  }catch(err){msg.textContent=err.message}
 }
 el.scrollIntoView({block:'center'})
}
function linkHousehold(p){
 const source=db,el=$('edit')
 const account=operatorName()
 el.hidden=false
 el.innerHTML='<h3>Hubungkan KK · '+esc(p.nama)+'</h3><p>Cocokkan nama dan alamat dengan dokumen KK.</p><form autocomplete="off">'+input('no','Nomor KK tujuan')+'<button>Periksa KK</button><p role="status"></p><div hidden></div><button type="button">Batal</button></form>'
 const form=el.querySelector('form'),field=form.elements.no,preview=form.querySelector('div'),msg=form.querySelector('p')
 form.dataset.linkKk='';field.inputMode='numeric'
 const clear=()=>{preview.hidden=true;preview.replaceChildren();msg.textContent=''}
 field.oninput=clear
 form.querySelector('button[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=e=>{
  e.preventDefault();clear()
  try{
   const no=field.value.trim(),family=verifyHousehold(source,p,no)
   const members=source.people.filter(x=>x.kk===family.id)
   preview.hidden=false
   preview.innerHTML='<h4>'+esc(names[family.dusun-1])+' · KK …'+no.slice(-4)+'</h4>'+archiveList(family)+'<p>Anggota tercatat ('+members.length+') · '+(members.map(m=>esc(m.nama)).join(', ')||'Belum ada')+'</p>'+(account?'<p>Operator · '+esc(account)+'</p>':input('operator','Nama operator'))+'<label><input type="checkbox"> Saya telah mencocokkan penduduk dan KK dengan dokumen.</label><button type="button">Hubungkan ke KK</button>'
   preview.querySelector('button').onclick=()=>{
    try{
     const operator=account||form.elements.operator.value.trim()
     if(!operator||!preview.querySelector('[type=checkbox]').checked)throw Error('Lengkapi operator dan konfirmasi pemeriksaan dokumen.')
     if(db!==source||!token||token!==session()?.token||!(session()?.expiresAt>Date.now())||field.value.trim()!==no||verifyHousehold(db,p,no)!==family)throw Error('Data atau sesi berubah. Buka kembali register.')
     const date=today()
     if(date<db.date)throw Error('Periksa tanggal register.')
     if(!confirm('Hubungkan '+p.nama+' ke KK berakhiran '+no.slice(-4)+'?'))return
     const next=structuredClone(db)
     next.people.find(x=>x.id===p.id).kk=family.id
     next.events??=[]
     next.events.push({kind:'Hubungkan KK',person:p.id,date,recorded:new Date().toISOString(),operator,operatorSource:account?'sesi':'manual',previousKK:p.kk??null,familyId:family.id,last4:no.slice(-4)})
     next.date=date
     dirty=true;show(next,false)
     $('notice').textContent='Hubungan KK belum tersimpan. Pilih Simpan perubahan.'
     $('save').scrollIntoView({block:'center'})
    }catch(err){msg.textContent=err.message}
   }
  }catch(err){msg.textContent=err.message}
 }
 el.scrollIntoView({block:'center'});field.focus()
}
let residentAction=null
function recordMutation(kind,p){
 if(dirty)return alert('Simpan perubahan sebelumnya terlebih dahulu.')
 const el=$('edit'),moving=kind==='Pindah dusun'
 el.hidden=false
 el.innerHTML='<h3>'+esc(kind)+' · '+esc(p.nama)+'</h3><form autocomplete="off"><div class="pair">'+input('effective','Tanggal kejadian',today(),'date')+(moving?input('no','Nomor KK tujuan')+input('rt','RT tujuan')+input('rw','RW tujuan'):'')+'</div><p>'+(moving?'Dusun mengikuti KK tujuan. Verifikasi kembali setelah pindah.':'Warga akan dikeluarkan dari hitungan aktif. Riwayat tetap tersimpan.')+'</p><label><input type="checkbox" required> Saya telah memeriksa identitas dan bukti kejadian.</label><p role="alert"></p><button>Catat mutasi</button> <button type="button">Batal</button></form>'
 const form=el.querySelector('form')
 form.elements.effective.max=today()
 form.querySelector('[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   if(dirty||!db.people.includes(p))throw Error('Buka kembali data warga.')
   const action={mode:'resident',person:p.id,kind,fields:Object.fromEntries(new FormData(form))}
   const next=mutation(db,action),event=next.events.at(-1)
   if(!confirm(kind+' · '+p.nama+' · '+event.effective+(moving?' · '+names[event.from-1]+' → '+names[event.to-1]:'')+'?'))return
   if(vault.readOnly)residentAction=action
   dirty=true;show(next,false)
   $('notice').textContent='Mutasi belum tersimpan. Pilih Simpan perubahan.'
   $('save').scrollIntoView({block:'center'})
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
 }
 el.scrollIntoView({block:'center'})
}
function edit(kind,p){
 if(types.includes(kind))return recordMutation(kind,p)
 if(vault.readOnly&&(!vault.canEditResidents||!(kind==='Perbaikan'||(vault.canAddResidents&&['Kelahiran','Datang'].includes(kind)))||dirty))return alert('Simpan perubahan terlebih dahulu.')
 const f=byId.get(p?.kk),el=$('edit')
 let body=''
 if(['Kelahiran','Datang','Pindah dusun','Perbaikan'].includes(kind)){
 body=input('nama','Nama lengkap',p?.nama)+input('nik','NIK',p?.nik)+input('lahir','Tanggal lahir',p?.tanggal_lahir,'date')+
 '<label>Jenis kelamin<select name="sex"><option value="">Belum tercatat</option><option value="1">Laki-laki</option><option value="2">Perempuan</option></select></label>'+
 '<label>Dusun<select name="dusun">'+names.map((n,i)=>'<option value="'+(i+1)+'">'+n+'</option>').join('')+'</select></label>'+
 Object.entries(labels).map(([key,options])=>'<label>'+titles[key]+'<select name="'+key+'"><option value="">Belum tercatat</option>'+Object.entries(options).map(([code,label])=>'<option value="'+code+'">'+esc(label)+'</option>').join('')+'</select></label>').join('')+
 input('no','Nomor KK tujuan',f?.no_kk)+input('rt','RT',p?.rt)+input('rw','RW',p?.rw)+'<label><input type="checkbox" name="newKK"> Buat KK jika belum terdaftar</label>'
 }else if(kind==='Bidang')body=input('number','Nomor surat tanah')+input('area','Luas pada dokumen (m²)')+input('location','Lokasi bidang')+'<label>Batas bidang · satu pasang bujur dan lintang per baris<textarea name="coords" rows="6" placeholder="102.7848, -0.4530"></textarea></label>'
 el.hidden=false;el.innerHTML='<h3>'+esc(kind)+' · '+esc(p?.nama||'Penduduk baru')+'</h3><form autocomplete="off"><div class="pair">'+input('date','Tanggal pencatatan',today(),'date')+body+'</div><p role="status"></p><button>Catat perubahan</button> <button type="button">Batal</button></form>'
 const form=el.querySelector('form')
 if(vault.readOnly){form.elements.newKK.closest('label').remove();form.elements.dusun.disabled=!!p;form.elements.date.readOnly=true
 if(!p){
  form.querySelector('p').before(Object.assign(document.createElement('p'),{textContent:'Pilih dusun dan isi nomor KK yang sudah terdaftar. Nama, tanggal lahir dan jenis kelamin wajib diisi. '+(kind==='Kelahiran'?'NIK boleh menyusul sebelum verifikasi.':'NIK wajib diisi.')+' Data baru perlu diverifikasi setelah disimpan.'}))
  for(const key of ['nama','lahir','sex','no',...(kind==='Datang'?['nik']:[])])form.elements[key].required=true
 }}
 if(p&&form.elements.dusun){form.elements.dusun.value=p.dusun;form.elements.sex.value=p.sex;for(const k of Object.keys(labels))form.elements[k].value=p[k]||''}
 el.querySelector('[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=async ev=>{
 ev.preventDefault()
 try{
 const v=Object.fromEntries([...new FormData(form)].map(([k,x])=>[k,x.trim()]))
 if(vault.readOnly&&!p){
  if(dirty)throw Error('Simpan perubahan sebelumnya.')
  const matches=db.families.filter(f=>f.no_kk===v.no)
  if(matches.length!==1)throw Error('Nomor KK harus cocok dengan satu KK terdaftar. Periksa nomor atau hubungi admin.')
  if(db.people.some(x=>x.kk===matches[0].id&&x.tanggal_lahir===v.lahir&&x.nama?.trim().toLowerCase()===v.nama.toLowerCase()))throw Error('Nama dan tanggal lahir sudah tercatat di KK ini. Periksa daftar warga.')
 }
 if(vault.readOnly&&p){v.dusun=p.dusun;if(dirty||p.nik&&!v.nik||p.tanggal_lahir&&!v.lahir)throw Error('Simpan perubahan sebelumnya dan pertahankan NIK serta tanggal lahir yang sudah tercatat.')}
 if(kind==='Bidang'){v.area=Number(v.area);v.ring=polygon(v.coords,await geodata())}
 const next=change(db,{...v,kind,person:p?.id})
 if(form.elements.dusun){
  const target=p?next.people.find(x=>x.id===p.id):next.people.at(-1)
  for(const k of Object.keys(labels))target[k]=v[k]||''
 }
 if(p&&['Perbaikan','Pindah dusun'].includes(kind))delete next.people.find(x=>x.id===p.id).verifiedAt
 if(!confirm('Catat '+kind+' dalam register? Pilih Simpan perubahan setelah memeriksa hasilnya.'))return
 if(vault.readOnly){delete v.date;residentAction={mode:'resident',person:p?.id,kind,fields:v}}
 dirty=true;show(next,false);$('notice').textContent='Perubahan belum tersimpan. Gunakan Simpan perubahan.';$('save').scrollIntoView({block:'center'})
 }catch(e){el.querySelector('p').textContent=e.message}
 }
 el.scrollIntoView({block:'center'})
}
$('born').onclick=()=>edit('Kelahiran')
$('arrival').onclick=()=>edit('Datang')
$('prev').onclick=()=>{page--;find()}
$('next').onclick=()=>{page++;find()}
$('missing').onchange=()=>{page=0;find()}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}})

function reviewFamilies(unlinked){
 const rows=$('kkRows')
 rows.replaceChildren()
 $('kkSummary').textContent='Belum terhubung ke KK · '+unlinked.length+' catatan'
 $('kkReview').open=false
 if(!unlinked.length){rows.textContent='Semua catatan terhubung ke KK.';return}
 const areas=names.map((name,i)=>[String(i+1),name])
 const unknown=unlinked.filter(p=>!areas.some(([id])=>id===String(p.dusun))).length
 if(unknown)areas.push(['unknown','Dusun belum dikenali'])
 for(const [id,name] of areas){
  const n=id==='unknown'?unknown:unlinked.filter(p=>String(p.dusun)===id).length
  const button=document.createElement('button'),count=document.createElement('strong')
  button.type='button';button.disabled=!n;count.textContent=n+' catatan'
  button.append(name,count)
  button.onclick=()=>{
   $('area').value=id;$('missing').checked=true
   $('search').value=$('checkState').value=$('departure').value=''
   page=0;find()
   $('area').focus({preventScroll:true})
   $('search').closest('section').scrollIntoView({block:'start'})
  }
  rows.append(button)
 }
}
const fmt=n=>n.toLocaleString('id-ID')
const pct=(n,total)=>total?(n/total).toLocaleString('id-ID',{style:'percent',maximumFractionDigits:1}):'—'
function movementSummary(){
 const month=$('flowMonth').value
 const period=month||today().slice(0,7)
 const kinds=['Kelahiran','Datang','Meninggal','Pindah keluar','Pindah dusun']
 const totals=new Map()
 for(const event of db.events||[]){
  const index=kinds.indexOf(event.kind)
  if(index<0||!event.date)continue
  const key=event.date.slice(0,7)
  if(!totals.has(key))totals.set(key,[0,0,0,0,0])
  totals.get(key)[index]++
 }
 const name=key=>new Date(key+'-01T00:00:00Z').toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'})
 const counts=totals.get(period)||[0,0,0,0,0]
 const delta=counts[0]+counts[1]-counts[2]-counts[3]
 const signed=n=>(n>0?'+':'')+fmt(n)
 $('flowTotal').textContent=name(period)+' · '+(totals.has(period)?'Perubahan bersih '+signed(delta)+' jiwa':'Belum ada mutasi tercatat')
 $('flowKinds').innerHTML=kinds.map((k,i)=>'<div>'+k+'<b>'+fmt(counts[i])+'</b></div>').join('')
 const series=Array.from({length:6},(_,i)=>{
  const d=new Date(period+'-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth()-5+i)
  const key=d.toISOString().slice(0,7),[a,b,c,e]=totals.get(key)||[0,0,0,0]
  return {key,plus:a+b,minus:c+e}
 })
 const max=Math.max(1,...series.flatMap(x=>[x.plus,x.minus]))
 $('flowChart').innerHTML=series.map(({key,plus,minus})=>'<div><strong>'+name(key)+'</strong><span>Masuk '+fmt(plus)+'</span><progress aria-label="Lahir dan datang '+name(key)+'" max="'+max+'" value="'+plus+'"></progress><span>Keluar '+fmt(minus)+'</span><progress aria-label="Meninggal dan pindah keluar '+name(key)+'" max="'+max+'" value="'+minus+'"></progress></div>').join('')
}
function flowRefresh(){
 const current=today().slice(0,7),el=$('flowMonth')
 if(!el.value||el.value===el.max)el.value=current
 el.max=current
 movementSummary()
}
$('flowMonth').onchange=()=>{
 const el=$('flowMonth')
 if(!el.value||!el.validity.valid||!/^\d{4}-\d{2}$/.test(el.value))el.value=today().slice(0,7)
 movementSummary()
}
$('flowNow').onclick=()=>{$('flowMonth').value=today().slice(0,7);movementSummary()}
function villageProgress(people){
 const active=people.filter(p=>!p.out),doneAll=active.filter(p=>p.verifiedAt).length
 $('verifiedShare').textContent=fmt(doneAll)+' dari '+fmt(active.length)+' warga aktif terverifikasi · '+pct(doneAll,active.length)
 $('sexChart').innerHTML=['Laki-laki','Perempuan','Belum tercatat'].map((label,i)=>{
  const n=active.filter(p=>i===2?![1,2].includes(+p.sex):+p.sex===i+1).length
  return '<div><span>'+label+'</span><b>'+fmt(n)+' · '+pct(n,active.length)+'</b><progress aria-label="'+label+'" value="'+n+'" max="'+Math.max(1,active.length)+'"></progress></div>'
 }).join('')
 flowRefresh()
 const container=$('stats')
 container.replaceChildren()
 names.forEach((name,i)=>{
  const residents=people.filter(p=>+p.dusun===i+1&&!p.out)
  const done=residents.filter(p=>p.verifiedAt).length
  const remaining=residents.length-done
  const card=document.createElement('div')
  card.innerHTML='<strong>'+name+'</strong><small>'+counts[i][0]+' warga aktif · '+counts[i][1]+' KK</small>'+
   '<progress aria-label="Verifikasi '+name+'" value="'+done+'" max="'+Math.max(1,residents.length)+'"></progress>'+
   '<small>'+done+' dari '+residents.length+' terverifikasi · '+pct(done,residents.length)+'</small>'
  const btn=document.createElement('button')
  btn.textContent=remaining?(vault.readOnly&&!vault.canEditResidents?'Lihat ':'Periksa ')+remaining+' warga':'Tidak ada antrean'
  btn.disabled=!remaining
  btn.onclick=()=>{
   $('area').value=String(i+1);$('checkState').value='pending'
   $('search').value=$('departure').value='';$('missing').checked=false
   page=0;find();$('penduduk').scrollIntoView({block:'start'})
  }
  card.append(btn);container.append(card)
 })
}
function show(d,saved){
 const areaBefore=$('area').value,verificationBefore=$('checkState').value
 const previousPage=page
 const {people,families,date}=d
 byId=new Map(families.map(f=>[f.id,f]))
 counts=names.map((n,i)=>[people.filter(r=>+r.dusun===i+1&&!r.out).length,families.filter(r=>+r.dusun===i+1).length])
 const unlinked=people.filter(p=>!byId.has(p.kk)),missing=unlinked.length
 db=d;$('loaded').hidden=false;$('focus').hidden=true;$('focus').replaceChildren()
 $('heading').textContent='Posisi data · '+date
 $('summary').textContent=people.length+' catatan penduduk · '+families.length+' keluarga · '+missing+' catatan belum terhubung ke KK. Semua status tercakup.'
 villageProgress(people)
 $('area').innerHTML='<option value="">Semua dusun</option>'+names.map((n,i)=>'<option value="'+(i+1)+'">'+n+'</option>').join('')
 if(people.some(p=>!names.some((_,i)=>String(i+1)===String(p.dusun))))$('area').add(new Option('Dusun belum dikenali','unknown'))
 reviewFamilies(unlinked)
 const checked=people.filter(p=>p.verifiedAt&&!p.out).length
 const pending=people.filter(p=>!p.verifiedAt&&!p.out).length
 if($('doPeople')){
  $('doPeople').hidden=$('doFamily').hidden=false
  $('todoPeople').textContent=pending.toLocaleString('id-ID')+' warga aktif belum diverifikasi'
  $('todoFamily').textContent=missing.toLocaleString('id-ID')+' catatan belum terhubung ke KK'
  $('doFamily').onclick=()=>{$('kkReview').open=true}
 }
 $('state').textContent=saved?'Register desa · revisi '+vault.revision:'Perubahan belum disimpan'
 $('metrics').innerHTML=[['Penduduk aktif',checked+pending],['Kartu keluarga',families.length],['Terverifikasi',checked],['Belum diverifikasi',pending]].map(([k,v])=>'<div>'+k+'<b>'+v.toLocaleString('id-ID')+'</b></div>').join('')
 $('baselineNote').textContent='Arsip awal 9 Januari 2014 · '+people.length+' catatan · '+people.filter(p=>p.out?.kind==='Pindah keluar').length+' pindah keluar · '+people.filter(p=>p.out?.kind==='Meninggal').length+' meninggal. Verifikasi dihitung untuk warga tanpa mutasi keluar.'
 $('save').disabled=saved;$('publish').disabled=!saved||pending>0||people.some(p=>p.out)
 $('publish').hidden=$('publish').disabled
 $('checkState').value=''
 $('notice').textContent=saved?'Register terbuka.':'Periksa hasil, lalu pilih Simpan perubahan.'
 $('area').value=areaBefore;$('checkState').value=verificationBefore;dashboard();page=previousPage;find()
}
function find(){
 if($('edit').querySelector('[data-link-kk]')){$('edit').hidden=true;$('edit').replaceChildren()}
 const departure=$('departure').value
 $('prev').disabled=$('next').disabled=true
 const q=$('search').value.trim().toLowerCase(),area=$('area').value
 $('focus').hidden=true;$('focus').replaceChildren();$('hits').replaceChildren()
 if(q.length>0&&q.length<3){$('hits').textContent='Masukkan minimal tiga karakter.';return}
 const hits=db.people.filter(p=>(!$('checkState').value||(!p.out&&!!p.verifiedAt===($('checkState').value==='checked')))&&(!area||(area==='unknown'?!names.some((_,i)=>String(i+1)===String(p.dusun)):String(p.dusun)===area))&&(!departure||(departure==='none'?!p.out:p.out?.kind===departure))&&(!$('missing').checked||!byId.has(p.kk))&&[p.nama,p.nik,byId.get(p.kk)?.no_kk].some(x=>!q||String(x??'').toLowerCase().includes(q)))
 page=Math.max(0,Math.min(page,Math.ceil(hits.length/25)-1))
 $('prev').disabled=page===0;$('next').disabled=(page+1)*25>=hits.length
 $('hits').textContent=hits.length+' hasil · Halaman '+(page+1)+' / '+Math.max(1,Math.ceil(hits.length/25))
 for(const p of hits.slice(page*25,page*25+25)){
 const b=document.createElement('button');b.textContent=p.nama+' · '+(names[p.dusun-1]||'Dusun belum dikenali')+' · '+(p.out?p.out.kind:p.verifiedAt?'Terverifikasi':'Belum diverifikasi')
 b.onclick=()=>openResident(p,b)
 $('hits').append(b)
 }
}
function familyForm(kind,p){
 if(dirty)return alert('Simpan perubahan sebelumnya terlebih dahulu.')
 const el=$('edit'),split=kind==='Pecah KK',head=kind==='Tetapkan kepala keluarga'
 const others=split?db.people.filter(x=>!x.out&&x.kk===p.kk&&x.id!==p.id):[]
 el.hidden=false
 el.innerHTML='<h3>'+esc(kind)+' · '+esc(p.nama)+'</h3><form autocomplete="off">'+
 (head?'':input('no',kind==='Tambahkan ke KK'?'Nomor KK tujuan':'Nomor KK baru sesuai dokumen'))+
 (split?'<fieldset><legend>Anggota yang ikut pindah</legend>'+others.map((x,i)=>'<label><input type="checkbox" name="member" value="'+i+'"> '+esc(x.nama)+' · '+esc(x.tanggal_lahir||'—')+'</label>').join('')+'</fieldset>':'')+
 '<p>'+(kind==='Tambahkan ke KK'?'Warga akan dihubungkan ke KK tujuan di dusun yang sama.':esc(p.nama)+' akan menjadi kepala keluarga.')+' Periksa kembali data setelah menyimpan.</p>'+
 '<label><input type="checkbox" required> Saya sudah mencocokkan data dengan KK terbaru.</label><p role="alert"></p><button>Catat perubahan KK</button> <button type="button">Batal</button></form>'
 const form=el.querySelector('form')
 if(!head){form.elements.no.inputMode='numeric';form.elements.no.maxLength=16}
 form.querySelector('[type=button]').onclick=()=>{el.hidden=true;el.replaceChildren()}
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   if(dirty||!db.people.includes(p))throw Error('Buka kembali data warga.')
   const fields=head?{}:{no:form.elements.no.value.trim()}
   if(split)fields.members=new FormData(form).getAll('member').map(i=>others[i].id)
   const action={mode:'resident',kind,person:p.id,fields}
   const next=household(db,action)
   if(!confirm(kind+' · '+p.nama+(head?'':' · KK …'+fields.no.slice(-4))+(split?' · '+(1+fields.members.length)+' orang':'')+'?'))return
   if(vault.readOnly)residentAction=action
   dirty=true;show(next,false)
   $('notice').textContent='Perubahan KK belum tersimpan. Pilih Simpan perubahan.'
   $('save').scrollIntoView({block:'center'})
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
 }
 el.scrollIntoView({block:'center'})
}
function openResident(p,origin){
 if(!$('edit').hidden){
  if(!confirm('Tutup formulir yang sedang diisi dan buka profil ini?'))return
  $('edit').hidden=true;$('edit').replaceChildren()
 }
 const f=byId.get(p.kk),el=$('focus')
 el.hidden=false
 const members=f?db.people.filter(x=>x.kk===f.id):[]
 const history=(db.events||[]).filter(e=>e.person===p.id).reverse()
 const status=p.out?.kind||(p.verifiedAt?'Terverifikasi':'Belum diverifikasi')
 el.innerHTML='<small>PROFIL PENDUDUK · '+esc(status)+'</small><h2>'+esc(p.nama)+'</h2>'+
  '<p>'+esc(names[p.dusun-1]||'Dusun belum dikenali')+' · RT '+esc(p.rt||'—')+' / RW '+esc(p.rw||'—')+'</p>'+
  '<dl class="facts">'+[['NIK',numberText(p.nik)],['Nomor KK',numberText(f?.no_kk)],['Kepala keluarga',members.find(x=>!x.out&&x.id===f?.headId)?.nama||'Belum ditetapkan'],['Tanggal lahir',p.tanggal_lahir||'Belum tercatat'],['Jenis kelamin',({1:'Laki-laki',2:'Perempuan'})[p.sex]||'Belum tercatat'],...Object.keys(labels).map(k=>[titles[k],labels[k][p[k]]||'Belum tercatat'])].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
  '<h3>Anggota keluarga · '+members.length+'</h3><div id="houseMembers"></div>'
 const age=document.createElement('div')
 age.innerHTML='<dt>Umur hari ini · kelompok umur</dt><dd id="residentAge"></dd>'
 el.querySelector('.facts').append(age)
 $('residentAge').dataset.birth=p.tanggal_lahir||''
 $('residentAge').textContent=p.out?'Mutasi keluar atau meninggal':ageText(p.tanggal_lahir,today())
 if(p.out)$('residentAge').removeAttribute('id')
 if(!f)$('houseMembers').textContent='Belum terhubung ke KK.'
 for(const member of members){
  const btn=document.createElement('button')
  btn.textContent=member.nama+' · '+(member.out?.kind||(member.verifiedAt?'Terverifikasi':'Belum diverifikasi'))
  btn.disabled=member===p
  btn.onclick=()=>openResident(member,origin)
  $('houseMembers').append(btn)
 }
 if(f){
  const details=document.createElement('details')
  details.innerHTML='<summary>Arsip KK · '+(f.kkArchives?.length||0)+' dokumen</summary>'+archiveList(f)
  el.append(details)
 }
 const log=document.createElement('details')
 log.innerHTML='<summary>Riwayat warga · '+history.length+'</summary>'+(history.map(x=>'<p>'+esc(x.date)+' · '+esc(x.kind)+(x.effective?' · Kejadian '+esc(x.effective)+(x.to?' · '+esc(names[x.from-1])+' → '+esc(names[x.to-1]):''):'')+(x.operator?' · '+esc(x.operator):'')+'</p>').join('')||'<p>Belum ada perubahan tercatat.</p>')
 const back=document.createElement('button')
 back.textContent='Kembali ke daftar'
 back.onclick=()=>{el.hidden=true;el.replaceChildren();const target=origin.isConnected?origin:$('search');target.focus();target.scrollIntoView({block:'center'})}
 el.append(log,back)

 if((!vault.readOnly||vault.canEditResidents)&&!p.out){
  if(vault.readOnly){
   const correct=document.createElement('button')
   correct.textContent='Perbaikan';correct.onclick=()=>edit('Perbaikan',p);el.append(correct)
   if(vault.canMutate)for(const k of types){
    const btn=document.createElement('button');btn.textContent=k;btn.onclick=()=>recordMutation(k,p);el.append(btn)
   }
  }
  if(!vault.readOnly||vault.canManageFamilies){
   const options=f?[2]:[0,2]
   if(f&&members.filter(x=>!x.out).length>1)options.unshift(1)
   if(f&&f.headId!==p.id)options.push(3)
   for(const i of options){
    const btn=document.createElement('button')
    btn.textContent=familyKinds[i];btn.onclick=()=>familyForm(familyKinds[i],p);el.append(btn)
   }
  }
  if(!vault.readOnly||vault.canDraft){
   const letter=document.createElement('button')
   letter.textContent=p.verifiedAt?'Surat':'Surat · verifikasi dahulu'
   letter.disabled=!p.verifiedAt
   letter.onclick=()=>letterForm(p);el.append(letter)
  }
  const verify=document.createElement('button')
  verify.textContent=p.verifiedAt?'Sudah diverifikasi':'Verifikasi penduduk'
  verify.disabled=!!p.verifiedAt
  verify.onclick=()=>{
   if(vault.readOnly&&dirty)return alert('Simpan perubahan terlebih dahulu.')
   if(!f||!/^\d{16}$/.test(p.nik)||!/^\d{16}$/.test(f.no_kk)||String(p.dusun)!==String(f.dusun)||db.people.filter(x=>x.nik===p.nik).length!==1||db.families.filter(x=>x.no_kk===f.no_kk).length!==1)return alert('Periksa NIK, hubungan KK, duplikasi dan dusun terlebih dahulu.')
   if(!confirm('Sudah mencocokkan identitas, alamat dan status domisili '+p.nama+' dengan data terkini Pemdes?'))return
   const next=structuredClone(db)
   next.people.find(x=>x.id===p.id).verifiedAt=new Date().toISOString()
   next.date=today();next.events??=[]
   if(vault.readOnly)residentAction={mode:'resident',person:p.id,kind:'Verifikasi penduduk'}
   next.events.push({person:p.id,kind:'Verifikasi penduduk',date:next.date})
   dirty=true;show(next,false);$('save').scrollIntoView({block:'center'})
  }
  el.append(verify)
 }
 if(!vault.readOnly&&!f&&!p.out){
  const link=document.createElement('button');link.textContent='Hubungkan KK';link.onclick=()=>linkHousehold(p);el.append(link)
 }
 if(!vault.readOnly)for(const k of (p.out?['Bidang']:['Perbaikan','Pindah dusun','Pindah keluar','Meninggal','Bidang'])){
 const btn=document.createElement('button');btn.textContent=k;btn.onclick=()=>edit(k,p);el.append(btn)}
 if(p.out)el.append(document.createTextNode(p.out.kind+' · '+p.out.date))
 el.scrollIntoView({block:'start'})
}
$('resetFilters').onclick=()=>{
 $('search').value=$('area').value=$('checkState').value=$('departure').value=''
 $('missing').checked=false
 page=0;find();$('search').focus()
}
$('checkState').onchange=$('departure').onchange=$('search').oninput=$('area').onchange=()=>{page=0;find()}
function action(id,fn){
 $(id).onclick=async()=>{try{await fn()}catch(e){$('msg').textContent=e.name==='OperationError'?'Frasa sandi tidak sesuai atau data rusak.':e.message;$('msg').scrollIntoView()}}
}
// Keep only the three SID tables and whitelisted fields. No SQL is executed.
function projection(tables){
 const quote=s=>"'"+String(s).replaceAll('\\','\\\\').replaceAll("'","''")+"'"
 const key=s=>String.fromCharCode(96)+s+String.fromCharCode(96)
 return Object.entries(tables).map(([table,rows])=>{
  const columns=Object.keys(rows[0])
  return 'INSERT INTO '+key(table)+' ('+columns.map(key).join(',')+') VALUES '+rows.map(row=>'('+columns.map(k=>quote(row[k]??'')).join(',')+')').join(',')+';'
 }).join('\n')
}
function activate(result){
 vault=result;dirty=false;residentAction=null
 $('file').value='';$('importer').hidden=true
 show(result.data,true)
}
action('preview',async()=>{
 const file=$('file').files[0]
 if(!file||file.size>12000000||vault.data)throw Error('Pilih cadangan awal SID 2014.')
 const tables=parseSid(await file.text())
 if(tables.tweb_penduduk.length!==1590||tables.tweb_keluarga.length!==427||tables.tweb_dusun.length!==4)throw Error('Jumlah data tidak cocok dengan arsip awal.')
 if(!confirm('Gunakan 1.590 catatan penduduk dan 427 KK tanggal 9 Januari 2014 sebagai data awal? Belum ada data yang dianggap terverifikasi.'))return
 $('preview').disabled=true
 try{activate(await call('register',{mode:'baseline',revision:0,sql:projection(tables)}))}
 finally{$('preview').disabled=false}
})
action('save',async()=>{
 if(!dirty||!db)return
 const pending=db
 $('workspace').inert=true
 try{
  const result=await call('register',vault.readOnly?{revision:vault.revision,...residentAction}:{revision:vault.revision,data:pending})
  activate(result)
  $('notice').textContent='Tersimpan di database desa · revisi '+result.revision
  $('msg').textContent='Perubahan tersimpan.'
 }finally{$('workspace').inert=false}
})
action('publish',async()=>{
 
 if(dirty||db.people.some(p=>!p.verifiedAt||p.out))throw Error('Selesaikan verifikasi data terlebih dahulu.')
 if(!stats)stats=await call('statistik')
 if(!confirm('Terbitkan hanya tanggal dan jumlah catatan penduduk, komposisi jenis kelamin dan jumlah keluarga per dusun? Pastikan Pemdes telah memeriksa dan mengizinkan rekap ini.'))return
 if(db.date==='2014-01-09'&&JSON.stringify(counts)!=='[[488,131],[274,74],[368,111],[460,111]]')throw Error('Jumlah tidak cocok dengan arsip 2014.')
 if(stats.data&&db.date<stats.data.date)throw Error('Rekap yang lebih baru sudah tersedia.')
 const [a,b,c,d]=counts
 const sexes=[4,3,2,1].map(n=>[1,2].map(s=>db.people.filter(p=>+p.dusun===n&&+p.sex===s).length))
 stats=await call('statistik',{revision:stats.revision,date:db.date,counts:[d,c,b,a],sexes,reviewed:true})
 $('notice').textContent='Rekap diterbitkan tanpa identitas warga.'
})
try{
 if(!token||!(session()?.expiresAt>Date.now()))throw Error('Masuk dengan akun Google terdaftar untuk membuka SID.')
 vault=await call('register')
 if(token.startsWith('hj-view-')&&!vault.readOnly)throw Error('Akses Pemdes tidak valid.')
 if(vault.readOnly)document.body.classList.add('viewer')
 $('login').hidden=true;loadSummary();$('workspace').hidden=false;$('msg').textContent='Administrator SID · Terkunci setelah 5 menit tanpa aktivitas.'
 if(vault.canAddResidents)document.body.classList.add('residentIntake')
 if(vault.canEditResidents){document.body.classList.add('residentEditor');$('msg').textContent=(vault.staff?'Staf YG':'Pemdes Harapan Jaya')+' · Perbaiki atau verifikasi satu warga, lalu pilih Simpan perubahan.'}
 else if(vault.readOnly)$('msg').textContent='Pemdes Harapan Jaya · Hanya baca · Terkunci setelah 5 menit tanpa aktivitas.'
 if($('todoSites'))call('fasilitas').then(({visits})=>{
  if(!$('todoSites'))return
  const latest=new Map()
  for(const v of visits)if(facilitySites[v.id-1]&&v.version>(latest.get(v.id)?.version||0))latest.set(v.id,v)
  const todo=[...latest.values()].filter(v=>v.result!=='Sesuai').length
  $('todoSites').textContent=latest.size+' dari '+facilitySites.length+' titik diperiksa'
  $('siteFollow').textContent=(facilitySites.length-latest.size)+' belum diperiksa · '+todo+' perlu tindak lanjut'
 }).catch(()=>{if($('todoSites'))$('todoSites').textContent='Progres belum dapat dimuat'})
 import('./informasi.mjs?v=1').then(m=>m.mountNews(()=>session()?.expiresAt>Date.now()&&session()?.token===token?token:null)).catch(()=>{if($('newsEdit'))$('newsEdit').append('Editor belum dapat dimuat. Muat ulang halaman.')})
 import('./pemerintahan.mjs?v=1').then(m=>m.mountOffice(()=>session()?.expiresAt>Date.now()&&session()?.token===token?token:null)).catch(()=>{if($('officeEdit'))$('officeEdit').append('Editor belum dapat dimuat. Muat ulang halaman.')})
 if(vault.data)activate(vault)
 else{
  $('state').textContent='Data awal belum dimuat'
  $('metrics').innerHTML='<div>Arsip penduduk<b>1.590</b></div><div>Arsip keluarga<b>427</b></div><div>Dusun<b>4</b></div><div>Data awal<b>2014</b></div>'
  if(!vault.readOnly){$('archive').href=(await call('sid')).archive;$('importer').hidden=false}
 }
 const reset=()=>{clearTimeout(timer);timer=setTimeout(lock,300000)}
 reset();for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,reset)
 setInterval(()=>{if(session()?.token!==token||!(session()?.expiresAt>Date.now()))lock()},3000)
 window.addEventListener('pagehide',()=>{$('workspace')?.remove()})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 }catch(e){
 $('state').textContent=token?'Register belum terbuka':'Silakan masuk'
 $('msg').textContent=e.name==='TimeoutError'?'Server SID belum merespons. Muat ulang untuk mencoba lagi.':e.message
 $('login').hidden=false
 if(token){
  const retry=document.createElement('button')
  retry.textContent='Coba lagi';retry.onclick=()=>location.reload()
  $('login').after(retry)
 }
}
