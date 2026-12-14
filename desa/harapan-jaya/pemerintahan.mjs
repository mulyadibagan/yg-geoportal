const url='https://webgis-api.yayasangambut.org/api/harapan-jaya/pemerintahan'
const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e}
function portrait(src,name){
 const img=node('img');img.src=src;img.alt=name;img.style.cssText='width:76px;height:90px;object-fit:cover;border-radius:10px'
 return img
}
const groups=['Kepala desa','Sekretaris desa','Kepala urusan','Pelaksana teknis','Pelaksana kewilayahan','Jabatan lain']
function groupOf(role){
 const title=role.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/^(?:p\s*j\s*s?|plh|plt|penjabat|pelaksana tugas|pelaksana harian) +/,'')
 const index=[/^(kades|kepala desa)\b/,/^(sekdes|sekretaris desa)\b/,/^(kaur|kepala urusan)\b/,/^(kasi|kepala seksi)\b/,/^(kadus|kepala dusun)\b/].findIndex(re=>re.test(title))
 return index<0?5:index
}
function chart(box,team){
 const root=node('div');root.className='hjChart'
 const css=node('style',`
 .hjChart{container-type:inline-size;overflow-wrap:anywhere;margin:20px 0;color:#133f37}
 .hjChart .orgHead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:18px}
 .hjChart .orgHead h2{font-size:21px;margin:0}
 .hjChart .orgHead span{background:#e2f1eb;color:#095247;padding:5px 12px;border-radius:20px;font-size:14px}
 .hjChart .orgGroup{background:#edf4f0;padding:10px;border-radius:15px;min-width:0}
 .hjChart h3{margin:0 0 9px;padding:5px;font-size:16px;color:#154d42}
 .hjChart .orgMember{display:flex;align-items:center;gap:12px;padding:14px;background:white;border-radius:11px;border:1px solid #dbe7df}
 .hjChart .orgMember+.orgMember{margin-top:9px}
 .hjChart .orgMember>div{min-width:0}
 .hjChart .orgMember strong,.hjChart .orgMember small{display:block;letter-spacing:0;line-height:1.45}
 .hjChart .orgMember small{color:#41675d;font-size:13px}
 .hjChart .orgMember strong{font-size:16px;margin:3px 0}
 .hjChart .orgMember img{flex:none;border-radius:10px;object-fit:cover}
 .hjChart .orgLead{max-width:345px;margin:auto}
 .hjChart .orgLead .orgMember{background:#07554b;color:white}
 .hjChart .orgLead small{color:#d6f4df}
 .hjChart .orgFork{display:grid;gap:14px;grid-template-columns:repeat(var(--cols),minmax(0,1fr))}
 .hjChart .orgConnected{padding-top:36px;position:relative}
 .hjChart .orgConnected:before,.hjChart .orgConnected:after,.hjChart .orgConnected>.orgGroup:before{content:"";position:absolute;background:#84ad9e}
 .hjChart .orgConnected:before{top:0;height:19px;width:2px;left:50%}
 .hjChart .orgConnected:after{top:17px;height:2px;inset-inline:calc((100% + 14px) / (2 * var(--cols)) - 7px)}
 .hjChart .orgConnected>.orgGroup{position:relative}
 .hjChart .orgConnected>.orgGroup:before{top:-19px;left:50%;height:19px;width:2px}
 .hjChart .orgOther{margin-top:16px;background:#f5f3eb}
 .hjChart .orgJunior{margin-top:10px;border-top:1px solid #aac9bd;padding-top:10px}
 @container(max-width:820px){
  .hjChart .orgFork{grid-template-columns:1fr}
  .hjChart .orgConnected{margin-left:6px;border-left:2px solid #84ad9e;padding:16px 0 0 14px}
  .hjChart .orgLead{margin:0;max-width:none}
  .hjChart .orgConnected:before,.hjChart .orgConnected:after{display:none}
  .hjChart .orgConnected>.orgGroup:before{left:-14px;top:24px;width:14px;height:2px}
 }
 @container(max-width:305px){.hjChart .orgMember{flex-wrap:wrap;padding:10px}}
 @media print{.hjChart .orgMember{break-inside:avoid}}
 `)
 const head=node('div');head.className='orgHead'
 head.append(node('h2','Struktur pemerintahan desa'),node('span',team.length+' orang'))
 root.append(css,head)
 const buckets=groups.map(()=>[])
 for(const m of team)buckets[groupOf(m.role)].push(m)
 function cards(parent,index){
  for(const m of buckets[index]){
   const card=node('div'),label=node('div')
   card.className='orgMember'
   if(m.photo){const img=portrait(m.photo,m.name);img.style.width='60px';img.style.height='74px';card.append(img)}
   label.append(node('small',m.role),node('strong',m.name))
   if(m.unit)label.append(node('small',m.unit))
   card.append(label);parent.append(card)
  }
 }
 if(buckets[0].length){const lead=node('div');lead.className='orgLead';cards(lead,0);root.append(lead)}
 const fork=node('div');fork.className='orgFork'+(buckets[0].length===1?' orgConnected':'')
 for(const i of [1,3,4,5]){
  if(!buckets[i].length&&!(i===1&&buckets[2].length))continue
  const section=node('div');section.className='orgGroup'
  section.append(node('h3',i===1?'Sekretariat desa':groups[i]))
  cards(section,i)
  if(i===1&&buckets[2].length){
   const sub=node('div');if(buckets[1].length)sub.className='orgJunior'
   cards(sub,2);section.append(sub)
  }
  if(i===5){section.classList.add('orgOther');root.append(section)}
  else fork.append(section)
 }

 if(fork.childElementCount){fork.style.setProperty('--cols',fork.childElementCount);root.insertBefore(fork,root.querySelector('.orgOther'))}
 root.append(node('small','Pengelompokan otomatis berdasarkan jabatan yang tercatat di SID.'))
 box.append(root)
}
function render(box,p){
 box.replaceChildren()
 for(const [title,value] of [['Jam pelayanan',p.hours],['Telepon kantor',p.phone],['Email kantor',p.email]]){
  if(value)box.append(node('strong',title),node('p',value))
 }
 if(p.team.length)chart(box,p.team)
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
  const hint=node('small')
  const updateHint=()=>{hint.textContent=role.value.trim()?'Bagan · '+groups[groupOf(role.value)]:''}
  role.addEventListener('input',updateHint);updateHint();role.parentElement.append(hint)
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
  body.replaceChildren(node('p','Gunakan kontak kantor dan foto yang disetujui. Bagan mengikuti jabatan. Gunakan Kepala Desa, Sekretaris Desa, Kaur, Kasi atau Kepala Dusun di awal jabatan. Urutan dalam tiap kelompok mengikuti urutan entri.'),form,node('h3','Pratinjau draf tersimpan'),preview,publish)
  ready=true;status()
 })
 body.append(button('Muat draf',load))
 host.ontoggle=()=>{if(host.open&&!ready&&!host.inert)load()}
 document.getElementById('officeLink').onclick=()=>{host.open=true}
}
