import {sites,outcomes,distance,validateVisit} from './fasilitas-data.mjs'
const $=id=>document.getElementById(id),url='https://webgis-api.yayasangambut.org/api/harapan-jaya/fasilitas'
function session(){
 try{return JSON.parse(sessionStorage.getItem('hjViewer')||localStorage.getItem('ygEditorSessionV1')||sessionStorage.getItem('ygEditorSessionV1')||'null')}catch{return null}
}
const token=session()?.token
const authorized=()=>token&&session()?.token===token&&session().expiresAt>Date.now()
let id=Number(new URLSearchParams(location.search).get('id'))||1
if(!Number.isInteger(id)||!sites[id-1])id=1
let visits=[],point=null,seq=0,timer,locked=false
const rows=()=>visits.filter(x=>x.id===id)
const message=(s,error=false)=>{$('result').textContent=s;$('result').classList.toggle('error',error)}
const coords=(lat,lon)=>lat.toFixed(6)+', '+lon.toFixed(6)
function login(){
 $('workspace').hidden=true;$('loading').textContent='Masuk dengan akun Pemdes atau staf YG untuk memeriksa titik '+id+' · '+sites[id-1][0]+'.'
 $('login').href='./login.html?fasilitas='+id;$('login').hidden=false
}
function lock(){
 locked=true;seq++;$('workspace').remove();visits=[];point=null
 if(token&&session()?.token===token){
  if(sessionStorage.getItem('hjViewer'))sessionStorage.removeItem('hjViewer')
  else for(const store of [localStorage,sessionStorage])store.removeItem('ygEditorSessionV1')
  fetch('https://staff.yayasangambut.org/api/webgis/logout',{method:'POST',headers:{Authorization:'Bearer '+token},keepalive:true,credentials:'omit'}).catch(()=>{})
 }
 location.replace('./peta/')
}
async function api(body){
 const r=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})
 if(r.status===403){login();throw Error('Periksa akses akun SID.')}
 if(r.status===409){$('retry').hidden=false;throw Error('Ada pemeriksaan baru. Muat ulang data dan periksa riwayatnya.')}
 if(r.status===422)throw Error((await r.json()).issue||'Periksa isian.')
 if(!r.ok)throw Error('Server belum dapat menyimpan atau membaca data.')
 return r.json()
}
// Derived from layers.json using the same archive polygons as peta/index.html.
const archiveAreas=["Sumber Harum","Sumber Harum","Sumber Harum","Sukajadi","Sukajadi","Sukajadi","Sukajadi","Sukajadi","Sukajadi","Sukajadi","Tunas Baru","Tunas Baru","Sukajadi"]
function area(key){return 'Dusun '+archiveAreas[key-1]}
function direction(lon,lat,target){
 const east=(target[1]-lon)*Math.cos(lat*Math.PI/180),north=target[2]-lat
 return ['utara','timur laut','timur','tenggara','selatan','barat daya','barat','barat laut'][(Math.round(Math.atan2(east,north)*4/Math.PI)+8)%8]
}
function drawQueue(){
 const list=document.createElement('details'),title=document.createElement('summary')
 list.id='queue';list.style.cssText='padding:0;margin:10px 0;color:#075649'
 list.append(title)
 const [,lon,lat]=sites[id-1]
 const tasks=sites.map((site,i)=>({key:i+1,name:site[0],meters:distance(site,lat,lon),status:visits.find(v=>v.id===i+1)?.result||'Belum diperiksa'}))
 tasks.sort((a,b)=>a.meters-b.meters)
 const pending=tasks.filter(t=>t.status==='Belum diperiksa').length
 title.textContent=pending+' belum diperiksa · '+tasks.filter(t=>outcomes.slice(1).includes(t.status)).length+' perlu tindak lanjut'
 const hint=document.createElement('small')
 hint.textContent='Jarak dan arah garis lurus dari titik arsip '+id+' ('+sites[id-1][0]+'). Ketuk fasilitas untuk memilihnya.'
 list.append(hint)
 for(const status of ['Belum diperiksa',...outcomes.slice(1),'Sesuai']){
  const group=tasks.filter(t=>t.status===status)
  if(!group.length)continue
  const heading=document.createElement('strong')
  heading.textContent=status+' ('+group.length+')'
  list.append(heading)
  for(const t of group){
   const button=document.createElement('button')
   button.type='button';button.style.textAlign='left'
   button.textContent=t.key+' · '+t.name+(t.key===id?' · Dipilih':'')
   const detail=document.createElement('small')
   detail.style.fontWeight='400'
   detail.textContent=area(t.key)+(t.key===id?'':' · '+t.meters+' m ke '+direction(lon,lat,sites[t.key-1]))
   button.append(detail)
   button.disabled=t.key===id
   button.onclick=()=>{
    $('site').value=t.key
    $('site').dispatchEvent(new Event('change'))
    if(id===t.key){$('site').focus();$('site').scrollIntoView({block:'center'})}
   }
   list.append(button)
  }
 }
 $('queue')?.remove();$('bar').after(list)
}
function draw(){
 drawQueue()
 const ids=new Set(visits.map(v=>v.id))
 $('progress').textContent=ids.size+' dari '+sites.length+' titik pernah diperiksa'
 $('bar').max=sites.length;$('bar').value=ids.size
 $('site').replaceChildren(...sites.map(([name],i)=>new Option((i+1)+' · '+name,i+1)))
 $('site').value=id
 if(!$('siteStatus')){
  const status=document.createElement('small')
  status.id='siteStatus';status.setAttribute('role','status')
  status.style.cssText='font-weight:650;color:#075649'
  $('site').closest('label').after(status)
  $('site').setAttribute('aria-describedby',status.id)
 }
 $('siteStatus').textContent=area(id)+' · '+(rows()[0]?.result||'Belum diperiksa')
 for(const summary of document.querySelectorAll('summary')){
  summary.style.minHeight='44px';summary.style.paddingBlock='10px'
 }
 const [,lon,lat]=sites[id-1]
 $('archive').textContent='Koordinat arsip · '+coords(lat,lon)
 $('pin').href=$('map').href='./peta/?fasilitas='+id
 $('history').textContent=rows().length?'Maksimal 10 pemeriksaan terakhir':'Belum ada pemeriksaan.'
 for(const v of rows().slice(0,10)){
  const el=document.createElement('article')
  el.textContent=[v.result,new Date(v.recorded).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB',v.operator,coords(v.lat,v.lon),'±'+Math.ceil(v.accuracy)+' m','Selisih '+v.meters+' m',v.note].filter(Boolean).join(' · ')
  $('history').append(el)
 }
}
function reset(){
 seq++;point=null;$('form').reset();$('save').disabled=true;$('gps').disabled=false;$('log').open=false
 $('gpsInfo').textContent='Belum ada pembacaan GPS.';$('hint').textContent='';$('note').required=false;message('')
}
$('site').onchange=()=>{
 if((point||$('note').value||$('outcome').value||$('gps').disabled)&&!confirm('Ganti titik dan abaikan isian yang belum disimpan?')){$('site').value=id;return}
 id=Number($('site').value);history.replaceState(null,'','?id='+id);reset();draw()
}
for(const name of outcomes)$('outcome').add(new Option(name,name))
$('outcome').onchange=()=>{
 const choice=$('outcome').value
 $('note').required=!!choice&&choice!=='Sesuai'
 $('hint').textContent=({'Sesuai':'Jarak maksimal 50 m dari titik arsip.','Usulkan koreksi':'GPS menjadi usulan titik baru. Jelaskan perbedaan lokasinya.','Tidak ditemukan':'Periksa dalam radius 50 m dari arsip dan jelaskan kondisi di lapangan.'})[choice]||''
 $('confirm').checked=false
}
$('gps').onclick=()=>{
 if(!navigator.geolocation)return message('GPS tidak tersedia di browser ini.',true)
 const n=++seq;point=null;$('confirm').checked=false;$('save').disabled=true;$('gps').disabled=true
 $('gpsInfo').textContent='Mencari posisi…';message('')
 navigator.geolocation.getCurrentPosition(pos=>{
  if(n!==seq)return
  $('gps').disabled=false
  const {latitude:lat,longitude:lon,accuracy}=pos.coords
  const meters=distance(sites[id-1],lat,lon)
  $('gpsInfo').textContent=coords(lat,lon)+' · Akurasi ±'+Math.ceil(accuracy)+' m · Jarak dari arsip '+meters+' m'
  if(!(accuracy>0&&accuracy<=30)||meters>2000)return message(meters>2000?'Periksa pilihan titik. Jarak lebih dari 2 km.':'Akurasi belum cukup. Ambil ulang GPS di tempat terbuka.',true)
  $('gpsInfo').textContent+=meters>accuracy?' · Dari posisi HP, titik arsip berada di arah '+direction(lon,lat,sites[id-1])+' (garis lurus).':' · Titik arsip berada dalam radius akurasi GPS.'
  point={lat,lon,accuracy,at:pos.timestamp};$('save').disabled=false
 },err=>{
  if(n!==seq)return
  $('gps').disabled=false;$('gpsInfo').textContent=err.code===1?'Izinkan lokasi di pengaturan browser, lalu ambil GPS kembali.':'GPS belum terbaca. Coba lagi di tempat terbuka.'
 },{enableHighAccuracy:true,maximumAge:0,timeout:20000})
}
$('form').onsubmit=async ev=>{
 ev.preventDefault()
 if(!point||!authorized())return message('Periksa sesi dan ambil ulang GPS.',true)
 const v={id,version:rows()[0]?.version||0,...point,note:$('note').value.trim(),result:$('outcome').value}
 const issue=validateVisit(v,Date.now())
 if(issue)return message(issue,true)
 $('workspace').inert=true;message('Menyimpan…')
 try{
  const {visit}=await api(v)
  if(locked)return
  if(!visit||visit.id!==id||visit.version!==v.version+1)throw Error('Periksa ulang riwayat sebelum mencoba lagi.')
  visits.unshift(visit);reset();draw();$('log').open=true
  message('Tersimpan · '+visit.site[0]+' · '+visit.result+' · '+visit.meters+' m dari arsip')
 }catch(e){message(e.message+' Periksa riwayat jika koneksi terputus.',true);$('retry').hidden=false}
 finally{if(!locked)$('workspace').inert=false}
}
$('retry').onclick=()=>location.reload()
$('lock').onclick=lock
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('pagehide',()=>{$('workspace')?.remove()})
if(!authorized())login()
else try{
 const data=await api()
 visits=data.visits;draw();$('loading').hidden=true;$('workspace').hidden=false
 function arm(){clearTimeout(timer);timer=setTimeout(lock,300000)}
 arm();for(const e of ['keydown','pointerdown'])document.addEventListener(e,arm)
 setInterval(()=>{if(!locked&&!authorized())lock()},3000)
}catch(e){message(e.message,true);$('loading').textContent='Data pemeriksaan belum terbuka.';$('retry').hidden=false}
