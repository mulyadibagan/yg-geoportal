const endpoint='https://webgis-api.yayasangambut.org/api/harapan-jaya/informasi'
const el=(tag,t='')=>{const n=document.createElement(tag);n.textContent=t;return n}
const $=id=>document.getElementById(id)
const today=()=>new Date(Date.now()+25200000).toISOString().slice(0,10)
const kinds=['Berita','Agenda','Pengumuman']
function card(d,open=false){
 const row=el('details'),head=el('summary')
 row.className='hjBulletin';row.open=open
 const day=new Date(d.date).toLocaleDateString('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'})
 const date=day+(d.time?' · '+d.time+' WIB':'')
 head.append(el('small',d.kind+' · '+date),el('strong',d.title))
 row.append(head)
 if(d.place)row.append(el('b',d.place))
 const text=el('p',d.body);text.style.whiteSpace='pre-wrap';row.append(text)
 return row
}
async function api(token,payload){
 const r=await fetch(endpoint,{method:payload?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error(({403:'Periksa sesi SID.',409:'Versi berubah. Salin isian lalu muat ulang sebelum melanjutkan.',422:'Periksa judul, isi, tanggal dan jam.'})[r.status]||'Server belum merespons.')
 return r.json()
}
if($('newsList')){
 const list=$('newsList'),filter=$('newsFilter'),brief=$('newsBrief')
 let entries=[]
 function draw(){
  const rows=entries.filter(d=>!filter.value||d.kind===filter.value)
  const upcoming=rows.filter(d=>d.kind==='Agenda'&&d.date>=today()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const other=rows.filter(d=>!upcoming.includes(d))
  list.replaceChildren()
  if(upcoming.length)list.append(el('h2','Agenda hari ini dan mendatang'),...upcoming.map(d=>card(d)))
  if(other.length)list.append(el('h2',filter.value==='Agenda'?'Agenda sebelumnya':'Terbitan lainnya'),...other.map(d=>card(d)))
  if(!rows.length)list.append(el('p','Belum ada terbitan untuk pilihan ini.'))
 }
 let last=0
 async function refresh(){
  const run=++last
  try{
   const {items}=await api()
   if(run!==last)return
   entries=items;draw();filter.disabled=false
   brief.replaceChildren(...items.slice(0,3).map(d=>card(d)))
   $('newsHome').hidden=!items.length
  }catch{
   if(run!==last)return
   $('newsHome').hidden=true;filter.disabled=true
   const retry=el('button','Coba lagi');retry.onclick=refresh
   list.replaceChildren(el('p','Informasi desa belum dapat dimuat.'),retry)
  }
 }
 filter.onchange=draw
 window.addEventListener('hashchange',()=>{if(['','#beranda','#informasi'].includes(location.hash))refresh()})
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
 refresh()
}
export function mountNews(getToken){
 const host=$('newsEdit'),area=el('div'),msg=el('p')
 if(!host)return
 host.append(area,msg);msg.setAttribute('role','status')
 const button=(t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;return b}
 let loaded=false,changed=false
 async function run(fn){
  const token=getToken()
  if(!token){msg.textContent='Masuk kembali ke SID.';return}
  host.inert=true;msg.textContent='Memproses…'
  try{await fn(token)}catch(e){msg.textContent=e.name==='Error'?e.message:'Koneksi terputus. Periksa daftar sebelum mencoba lagi.'}
  finally{host.inert=false}
 }
 function editor(items,selected=0){
  const current=items.find(d=>d.id===selected)
  const draft=current?.draft||{kind:'Berita',date:today()}
  const select=el('select');select.setAttribute('aria-label','Pilih terbitan')
  select.add(new Option('+ Buat terbitan baru','0'))
  for(const row of items){
   const state=!row.live?'Draf':JSON.stringify(row.draft)===JSON.stringify(row.live)?'Terbit':'Revisi'
   select.add(new Option(state+' · '+row.draft.kind+' · '+row.draft.title,row.id))
  }
  select.value=String(selected)
  select.onchange=()=>{
   if(changed&&!confirm('Abaikan perubahan yang belum disimpan?')){select.value=String(selected);return}
   editor(items,Number(select.value))
  }
  const form=el('form'),preview=el('div')
  const field=(label,key,type,max)=>{
   const wrap=el('label',label),input=el(type==='textarea'||type==='select'?type:'input')
   if(input.tagName==='INPUT')input.type=type
   if(max)input.maxLength=max
   if(key==='kind')kinds.forEach(k=>input.add(new Option(k,k)))
   input.value=draft[key]||'';input.required=!['time','place'].includes(key)
   wrap.append(input);form.append(wrap);return input
  }
  const kind=field('Kategori','kind','select'),title=field('Judul','title','text',120),date=field('Tanggal kegiatan atau informasi','date','date'),time=field('Jam mulai (WIB)','time','time'),place=field('Lokasi (opsional)','place','text',160),body=field('Isi terbitan','body','textarea',5000)
  body.rows=6
  function configure(){
   const agenda=kind.value==='Agenda'
   time.parentElement.hidden=!agenda
   date.max=agenda?'':today()
  }
  configure();kind.onchange=configure
  const data=()=>({kind:kind.value,title:title.value.trim(),date:date.value,time:kind.value==='Agenda'?time.value:'',place:place.value.trim(),body:body.value.trim()})
  const action=type=>{
   if(!current||changed||!confirm(type==='publish'?'Terbitkan draf ini untuk umum?':'Tarik dari portal publik dan pertahankan draf?'))return
   run(async token=>{
    const r=await api(token,{action:type,id:selected,revision:current.revision,confirm:true})
    current.live=type==='publish'?current.draft:null;current.revision=r.revision
    editor(items,selected);msg.textContent=type==='publish'?'Sudah diterbitkan.':'Terbitan ditarik. Draf tetap tersimpan.'
   })
  }
  const publish=button('Terbitkan',()=>action('publish')),withdraw=button('Tarik terbitan',()=>action('withdraw'))
  publish.disabled=!current||JSON.stringify(current.live)===JSON.stringify(current.draft)
  withdraw.hidden=!current?.live
  form.oninput=()=>{changed=true;publish.disabled=withdraw.disabled=true;preview.replaceChildren();msg.textContent='Perubahan belum disimpan.'}
  form.onsubmit=e=>{
   e.preventDefault()
   const value=data()
   if(!value.title||!value.body){msg.textContent='Isi judul dan naskah.';return}
   run(async token=>{
    const r=await api(token,{action:'save',id:selected,revision:current?.revision||0,draft:value})
    if(current)Object.assign(current,r,{draft:value})
    else items.unshift({...r,draft:value,live:null})
    editor(items,r.id);msg.textContent='Draf tersimpan. Periksa pratinjau sebelum menerbitkan.'
   })
  }
  const save=el('button','Simpan draf');save.type='submit';form.append(save)
  if(current)preview.append(el('h3','Pratinjau draf tersimpan'),card(draft,true))
  changed=false;msg.textContent=''
  area.replaceChildren(select,el('p','Gunakan informasi publik. Hindari data pribadi warga. Hanya agenda yang boleh bertanggal mendatang.'),form,preview,publish,withdraw)
 }
 function load(){return run(async token=>{const {items}=await api(token);editor(items);loaded=true})}
 area.append(button('Muat daftar',load))
 host.ontoggle=()=>{if(host.open&&!loaded&&!host.inert)load()}
 $('newsLink').onclick=()=>{host.open=true}
 if(host.open)load()
}
