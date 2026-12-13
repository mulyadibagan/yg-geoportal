import {parseSid} from './sid-parser.mjs'
const $=id=>document.getElementById(id),base='https://webgis-api.yayasangambut.org/api/harapan-jaya/'
const names=['Suka Jadi','Tunas Baru','Sumber Harum','Sungai Makam']
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const mask=x=>x&&x.length>4?'•••• '+x.slice(-4):'—'
function session(){try{return JSON.parse(localStorage.getItem('ygEditorSessionV1')||sessionStorage.getItem('ygEditorSessionV1'))}catch{return null}}
let vault,stats,db,byId,counts,token=session()?.token,timer
const lock=()=>{db=null;byId=null;token=null;$('workspace').remove();location.replace('./#penduduk')}
$('lock').onclick=lock
if(window.top!==window.self)throw Error()
async function call(route,body){
 const r=await fetch(base+route,{method:body?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
 if(!r.ok)throw Error(({403:'Masuk dengan akun pengelola yang berwenang.',409:'Register berubah. Buka kembali sebelum menyimpan.',422:'Data belum memenuhi syarat. Periksa tanggal dan jumlah per dusun.'})[r.status]||'Layanan tidak tersedia.')
 return r.json()
}
const b64=a=>{let s='';for(const b of a)s+=String.fromCharCode(b);return btoa(s)}
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
async function key(salt){
 const pass=$('pass').value
 if(pass.trim().length<16)throw Error('Frasa sandi minimal 16 karakter.')
 const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function show(d,saved){
 const {people,families,date}=d
 byId=new Map(families.map(f=>[f.id,f]))
 counts=names.map((n,i)=>[people.filter(r=>+r.dusun===i+1).length,families.filter(r=>+r.dusun===i+1).length])
 const missing=people.filter(p=>!byId.has(p.kk)).length
 db=d;$('loaded').hidden=false;$('focus').hidden=true;$('focus').replaceChildren()
 $('heading').textContent='Posisi data · '+date
 $('summary').textContent=people.length+' catatan penduduk · '+families.length+' keluarga · '+missing+' catatan belum terhubung ke KK. Semua status tercakup.'
 $('stats').innerHTML=names.map((n,i)=>'<p>'+n+' · '+counts[i][0]+' penduduk · '+counts[i][1]+' KK</p>').join('')
 $('area').innerHTML='<option value="">Semua dusun</option>'+names.map((n,i)=>'<option value="'+(i+1)+'">'+n+'</option>').join('')
 $('save').disabled=saved;$('publish').disabled=!saved
 $('notice').textContent=saved?'Register terbuka.':'Pratinjau pada perangkat ini. Periksa tanggal sebelum menyimpan.'
 $('search').value='';find()
}
function find(){
 const q=$('search').value.trim().toLowerCase(),area=$('area').value
 $('focus').hidden=true;$('focus').replaceChildren();$('hits').replaceChildren()
 if(q.length<3){$('hits').textContent='Masukkan minimal tiga karakter.';return}
 const hits=db.people.filter(p=>(!area||p.dusun===area)&&[p.nama,p.nik,byId.get(p.kk)?.no_kk].some(x=>x?.toLowerCase().includes(q)))
 $('hits').textContent=hits.length+' hasil · maksimal 25 ditampilkan'
 for(const p of hits.slice(0,25)){
 const b=document.createElement('button');b.textContent=p.nama+' · '+names[p.dusun-1]+' · '+mask(p.nik)
 b.onclick=()=>{
 const f=byId.get(p.kk),el=$('focus');el.hidden=false
 el.innerHTML='<h2>'+esc(p.nama)+'</h2><p>'+names[p.dusun-1]+' · RT '+esc(p.rt)+' / RW '+esc(p.rw)+'</p><p>NIK '+mask(p.nik)+' · KK '+mask(f?.no_kk)+'</p><button id="reveal">Lihat identitas</button><p id="identity"></p><h3>Anggota keluarga</h3>'+(f?db.people.filter(x=>x.kk===f.id).map(x=>'<p>'+esc(x.nama)+' · '+mask(x.nik)+'</p>').join(''):'Belum terhubung ke KK.')
 $('reveal').onclick=()=>{const a=$('identity');a.textContent=a.textContent?'':'NIK '+(p.nik||'—')+' · KK '+(f?.no_kk||'—')+' · Lahir '+p.tanggal_lahir;setTimeout(()=>a.textContent='',20000)}
 el.scrollIntoView({block:'nearest'})
 };$('hits').append(b)
 }
}
$('search').oninput=$('area').onchange=find
function action(id,fn){
 $(id).onclick=async()=>{try{await fn()}catch(e){$('msg').textContent=e.name==='OperationError'?'Frasa sandi tidak sesuai atau data rusak.':e.message;$('msg').scrollIntoView()}}
}
action('preview',async()=>{
 const file=$('file').files[0],date=$('date').value
 if(!file||file.size>12000000||!date)throw Error('Pilih SQL SID dan tanggal data.')
 const t=parseSid(await file.text())
 const norm=s=>s.toLowerCase().replace(/\s/g,'')
 if(t.tweb_dusun.length!==4||t.tweb_dusun.some(x=>!names[x.nomor-1]||norm(x.nama_dusun)!==norm(names[x.nomor-1])))throw Error('Batas dusun tidak cocok.')
 const people=t.tweb_penduduk,families=t.tweb_keluarga
 for(const a of [people,families])if(new Set(a.map(r=>r.id)).size!==a.length||a.some(r=>!r.id||!names[r.dusun-1]))throw Error('Periksa ID dan nama dusun.')
 show({people,families,date},false)
})
action('save',async()=>{
 if(!confirm('Simpan register pada server dalam bentuk terenkripsi?'+(vault.data?' Register sebelumnya akan diganti.':'')))return
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(salt),new TextEncoder().encode(JSON.stringify(db))))
 await call('sid',{revision:vault.revision,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)})
 location.reload()
})
action('open',async()=>{
 const {iv,salt,cipher}=vault.data
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},await key(bytes(salt)),bytes(cipher))
 $('pass').value='';show(JSON.parse(new TextDecoder().decode(raw)),true)
})
action('publish',async()=>{
 if(!confirm('Terbitkan hanya tanggal dan jumlah catatan penduduk serta keluarga per dusun? Pastikan Pemdes telah memeriksa dan mengizinkan rekap ini.'))return
 if(db.date==='2014-01-09'&&JSON.stringify(counts)!=='[[488,131],[274,74],[368,111],[460,111]]')throw Error('Jumlah tidak cocok dengan arsip 2014.')
 if(stats.data&&db.date<stats.data.date)throw Error('Rekap yang lebih baru sudah tersedia.')
 const [a,b,c,d]=counts
 stats=await call('statistik',{revision:stats.revision,date:db.date,counts:[d,c,b,a],reviewed:true})
 $('notice').textContent='Rekap diterbitkan tanpa identitas warga.'
})
try{
 if(!token||!(session()?.expiresAt>Date.now()))throw Error('Masuk dengan akun pengelola yang berwenang.')
 ;[vault,stats]=await Promise.all([call('sid'),call('statistik')])
 $('workspace').hidden=false;$('msg').textContent='Register terkunci otomatis setelah 5 menit tanpa aktivitas.'
 $('archive').href=vault.archive
 $('state').textContent=vault.data?'Register terenkripsi tersedia.':'Belum ada register tersimpan. Mulai dengan impor arsip.'
 $('open').disabled=!vault.data;$('importer').open=!vault.data
 const reset=()=>{clearTimeout(timer);timer=setTimeout(lock,300000)}
 reset();for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,reset)
 setInterval(()=>{if(session()?.token!==token||!(session()?.expiresAt>Date.now()))lock()},3000)
 window.addEventListener('pagehide',()=>{$('workspace')?.remove()})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
}catch(e){$('msg').textContent=e.message;$('login').hidden=false}
