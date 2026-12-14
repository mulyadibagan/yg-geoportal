const url='https://webgis-api.yayasangambut.org/api/harapan-jaya/pemerintahan'
const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e}
function portrait(src,name){
 const img=node('img');img.src=src;img.alt=name;img.style.cssText='width:76px;height:90px;object-fit:cover;border-radius:10px'
 return img
}
function render(box,p){
 box.replaceChildren()
 for(const [title,value] of [['Jam pelayanan',p.hours],['Telepon kantor',p.phone],['Email kantor',p.email]]){
  if(value)box.append(node('strong',title),node('p',value))
 }
 const grid=node('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px'
 if(p.team.length)box.append(node('h2','Perangkat desa'),grid)
 for(const m of p.team){
  const card=node('article'),label=node('div')
  card.style.cssText='display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:14px'
  if(m.photo)card.append(portrait(m.photo,m.name))
  label.style.cssText='flex:1;min-width:116px'
  label.append(node('small',m.unit),node('div',m.role),node('strong',m.name))
  card.append(label);grid.append(card)
 }
 if(!box.childElementCount)box.append(node('p','Belum ada informasi yang ditampilkan.'))
}
const publicBox=document.getElementById('officePublic')
if(publicBox){
 let loaded=false
 async function load(){
  if(loaded||location.hash!=='#pemerintahan')return
  loaded=true
  try{
   const r=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(18000)})
   if(!r.ok)throw Error()
   const {profile,stamp}=await r.json()
   if(!profile)return
   render(publicBox,profile)
   publicBox.prepend(node('p','Diperbarui '+new Date(stamp).toLocaleDateString('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'})))
   if(profile.team.length)document.getElementById('officePlaceholder').hidden=true
   if(profile.hours||profile.phone||profile.email)document.getElementById('contactPlaceholder').hidden=true
  }catch{loaded=false;publicBox.textContent='Profil terbaru belum dapat dimuat.'}
 }
 load();window.addEventListener('hashchange',load)
}
async function compress(file){
 if(file.size>20000000)throw Error()
 const img=await createImageBitmap(file,{imageOrientation:'from-image'})
 try{
  const c=node('canvas')
  for(const size of [360,280,200,144]){
   const scale=Math.min(1,size/Math.max(img.width,img.height))
   c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale)
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
   const data=c.toDataURL('image/jpeg',.78)
   if(data.startsWith('data:image/jpeg;base64,')&&data.length<=44000)return data
  }
  throw Error()
 }finally{img.close()}
}
export function mountOffice(getToken){
 const host=document.getElementById('officeEdit')
 if(!host)return
 const body=node('div'),msg=node('p'),form=node('form'),team=node('div'),preview=node('div')
 const button=(title,fn)=>{const b=node('button',title);b.type='button';b.onclick=fn;return b}
 const input=(parent,label,value,max,type='text')=>{
  const wrap=node('label',label),e=node('input')
  e.type=type;e.maxLength=max;e.value=value;wrap.append(e);parent.append(wrap);return e
 }
 msg.setAttribute('role','status')
 host.append(body,msg)
 let rev=0,published=0,ready=false,changed=false
 async function request(payload){
  const token=getToken()
  if(!token)throw Error('Masuk kembali ke SID.')
  const r=await fetch(url,{method:payload?'POST':'GET',headers:{Authorization:'Bearer '+token,...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)})
  if(!r.ok)throw Error(({409:'Draf sudah berubah. Salin perubahan Anda lalu muat ulang.',422:'Periksa nama, jabatan, kontak dan foto.',403:'Periksa akses SID.'})[r.status]||'Server belum merespons.')
  return r.json()
 }
 const staff=[]
 function edit(){changed=true;publish.disabled=true;preview.replaceChildren();msg.textContent='Perubahan belum disimpan.'}
 function member(m={}){
  if(staff.length>=30){msg.textContent='Maksimal 30 perangkat desa.';return}
  const row=node('fieldset'),legend=node('legend','Perangkat desa')
  row.append(legend)
  const name=input(row,'Nama lengkap',m.name||'',90),role=input(row,'Jabatan',m.role||'',80),unit=input(row,'Unit atau dusun',m.unit||'',80)
  role.required=name.required=true
  let photo=m.photo||''
  const frame=node('div'),file=input(row,'Foto profil (opsional)','',1,'file')
  file.accept='image/*'
  if(photo)frame.append(portrait(photo,m.name))
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return
   body.inert=true
   try{const jpeg=await compress(f);photo=jpeg;frame.replaceChildren(portrait(photo,name.value));edit()}
   catch{msg.textContent='Foto gagal diproses. Gunakan JPEG atau PNG hingga 20 MB. Foto sebelumnya tetap dipakai.'}
   finally{file.value='';body.inert=false}
  }
  const item={read:()=>({name:name.value.trim(),role:role.value.trim(),unit:unit.value.trim(),photo})}
  staff.push(item)
  row.append(frame,button('Hapus foto',()=>{photo='';frame.replaceChildren();edit()}),button('Hapus perangkat',()=>{
   if(confirm('Hapus entri ini dari draf?')){staff.splice(staff.indexOf(item),1);row.remove();edit()}
  }))
  team.append(row)
 }
 const phone=input(form,'Telepon kantor','',32,'tel'),email=input(form,'Email kantor','',120,'email'),hours=input(form,'Hari dan jam pelayanan','',250)
 const profile=()=>({phone:phone.value.trim(),email:email.value.trim(),hours:hours.value.trim(),team:staff.map(x=>x.read())})
 const publish=button('Terbitkan profil',async()=>{
  if(changed||!rev||published===rev||!confirm('Terbitkan seluruh isi pratinjau ke portal publik? Pastikan foto dan informasi diizinkan untuk ditampilkan.'))return
  await run(async()=>{published=(await request({action:'publish',revision:rev,confirm:true})).published;publish.disabled=true;msg.textContent='Profil diterbitkan. Buka ulang halaman publik untuk melihatnya.'})
 })
 async function run(fn){
  host.inert=true;msg.textContent='Memproses…'
  try{await fn()}catch(e){msg.textContent=e instanceof TypeError||e.name==='TimeoutError'?'Koneksi terputus. Periksa versi sebelum mencoba lagi.':e.message}
  finally{host.inert=false}
 }
 function status(){
  changed=false;publish.disabled=!rev||published===rev
  msg.textContent='Draf '+rev+' · Versi publik '+published
  render(preview,profile())
 }
 form.append(team,button('+ Tambah perangkat',()=>{member();edit()}),button('Simpan draf',()=>form.requestSubmit()))
 form.oninput=edit
 form.onsubmit=e=>{
  e.preventDefault()
  if(!ready)return
  const p=profile()
  if(p.team.some(m=>!m.name||!m.role)){msg.textContent='Isi nama dan jabatan.';return}
  run(async()=>{rev=(await request({action:'save',revision:rev,profile:p})).revision;status();msg.textContent+=' · Draf tersimpan.'})
 }
 const load=async()=>run(async()=>{
  const result=await request(),p=result.profile
  rev=result.revision;published=result.published
  if(p){phone.value=p.phone;email.value=p.email;hours.value=p.hours;p.team.forEach(member)}
  body.replaceChildren(node('p','Gunakan kontak kantor dan foto yang disetujui. Urutan entri mengikuti tampilan publik.'),form,node('h3','Pratinjau draf tersimpan'),preview,publish)
  ready=true;status()
 })
 body.append(button('Muat draf',load))
 host.ontoggle=()=>{if(host.open&&!ready&&!host.inert)load()}
 document.getElementById('officeLink').onclick=()=>{host.open=true}
}
