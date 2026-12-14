import {names,sum,validate} from './apb-model.mjs'
const api='https://webgis-api.yayasangambut.org/api/harapan-jaya/'
const $=id=>document.getElementById(id), q=new URLSearchParams(location.search)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const rp=v=>v==null?'—':'Rp'+v.toLocaleString('id-ID')
const pct=v=>v==null?'—':v.toLocaleString('id-ID',{maximumFractionDigits:1})+'%'
const month=p=>new Date(p+'-01T12:00:00').toLocaleDateString('id-ID',{year:'numeric',month:'long'})
const opt=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>'
const path='/desa/harapan-jaya/'
function session(){try{return JSON.parse(localStorage.getItem('ygEditorSessionV1')||sessionStorage.getItem('ygEditorSessionV1')||'null')}catch{return null}}
async function get(route,body){
 const res=await fetch(api+route,{cache:'no-store',signal:AbortSignal.timeout(15000),...(body?{method:'POST',headers:{Authorization:'Bearer '+session()?.token,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const d=await res.json()
 if(!res.ok)throw Error(d.message||({403:'Akses pengelola diperlukan.',409:'Data telah berubah. Muat ulang sebelum menerbitkan.'})[res.status]||'Laporan belum dapat dimuat.')
 return d
}
const url=(p,d='',i='')=>path+'peta/?tema=apb&periode='+p+'&dusun='+encodeURIComponent(d)+'&kegiatan='+i
const back=(p,d='')=>path+'?periode='+p+'&wilayah='+encodeURIComponent(d)+'#keuangan'
function detail(r){
 return '<small>'+esc(r.code)+' · '+esc(r.dusun)+'</small><h3>'+esc(r.title)+'</h3><div>'+esc(r.fund)+' · Pagu '+rp(r.budget)+'</div><div>Realisasi '+rp(r.spent)+' · Fisik '+pct(r.progress)+'</div><p>Sumber · '+esc(r.source)+'</p>'
}
function filter(report,d,ref){
 return (report?.rows||[]).filter(r=>(!d||r.dusun===d)&&(!ref||r.ref===ref))
}
const root=$('keuangan')
async function init(){
 root.innerHTML='<h2>APB Desa dan realisasi pembangunan</h2><p role="status">Memuat laporan…</p>'
 try{
 let [{reports,revision},plans]=await Promise.all([get('apb'),get('musrenbang').catch(()=>null)])
 const proposals=plans?.rows||[]
 let ref=q.get('usulan')||''
 root.innerHTML='<div class="apHead"><small>HARAPAN JAYA　 /　 TRANSPARANSI</small><h2>APB Desa dan realisasi pembangunan</h2><div class="apTools"><label>Posisi kumulatif <select id="apPeriod">'+(reports.map(x=>opt(x.period,month(x.period))).join('')||opt('','Belum tersedia'))+'</select></label><label>Wilayah <select id="apArea">'+opt('','Seluruh desa')+names.map(n=>opt(n,n)).join('')+'</select></label><a href="#musrenbang">Musrenbang ↗</a></div></div><div id="apResult"></div><div id="apInput"></div>'
 const period=$('apPeriod'),area=$('apArea')
 if(reports.some(r=>r.period===q.get('periode')))period.value=q.get('periode')
 if(names.includes(q.get('wilayah')))area.value=q.get('wilayah')
 const card=(t,v)=>'<article><small>'+t+'</small><strong>'+v+'</strong></article>'
 function draw(){
 const report=reports.find(x=>x.period===period.value),d=area.value,p=period.value
 const rows=filter(report,d,ref),s=sum(rows)
 const all=filter(report,'',ref),full=sum(report?.rows||[])
 const grouped=names.map(n=>[n,all.filter(r=>r.dusun===n)]).filter(([n,a],i)=>i<4||a.length)
 const proposal=id=>proposals.find(r=>r.id===id)
 const tracked=new Set(rows.map(r=>r.ref).filter(Boolean))
 $('apResult').innerHTML=(ref?'<p>Usulan terpilih · '+esc(proposal(ref)?.title||'Musrenbang')+' <button id="apClear">Semua kegiatan</button></p>':'')+
 (report?'<p>Januari hingga '+month(p)+' · Diperbarui '+new Date(report.updated).toLocaleDateString('id-ID')+'</p>':'<p class="apNote">Laporan APB Desa dan realisasi belum tersedia. Tanda — menunjukkan data yang belum dilaporkan.</p>')+
 (report?'<h3>Ringkasan desa</h3><div class="stats">'+card('Pendapatan dianggarkan',rp(report.income))+card('Pendapatan diterima',rp(report.received))+card('Pagu belanja desa',rp(report.total))+card('Pembiayaan neto dianggarkan',report.finIn!=null&&report.finOut!=null?rp(report.finIn-report.finOut):'—')+'</div>':'')+
 (report&&report.total!==full.budget?'<p class="apNote">Rincian kegiatan mencakup '+rp(full.budget)+'. '+(report.total==null?'Pagu total belum dilaporkan.':'Selisih dengan pagu desa '+rp(report.total-full.budget)+'.')+'</p>':'')+
 '<h3>Belanja kegiatan · '+esc(d||'Seluruh desa')+'</h3><div class="stats">'+card('Pagu kegiatan',rp(s.budget))+card('Realisasi belanja',rp(s.spent))+card('Sisa pagu',rp(s.left))+card('Serapan',pct(s.rate))+'</div>'+
 (rows.length&&s.spent==null?'<p>Realisasi sebagian kegiatan belum dilaporkan. Total realisasi dan serapan menunggu kelengkapan data.</p>':'')+
 '<h3>Perbandingan wilayah</h3><div class="grid">'+grouped.map(([n,a])=>{
 const t=sum(a)
 return '<button class="apRow" data-area="'+n+'" aria-pressed="'+(d===n)+'"><b>'+n+'</b> · '+(a.length?a.length+' kegiatan':'Belum ada rincian')+'<div class="apBar"><i style="width:'+Math.min(t.rate||0,100)+'%"></i></div>'+rp(t.spent)+' dari '+rp(t.budget)+' · '+pct(t.rate)+'</button>'
 }).join('')+'</div><p>Realisasi dibandingkan dengan pagu masing-masing wilayah. Kegiatan lintas dusun dihitung sekali.</p>'+
 '<div class="apTools"><a class="btn" href="'+url(p,d)+(ref?'&usulan='+encodeURIComponent(ref):'')+'">Peta pembangunan →</a><span>'+(report?rows.filter(r=>r.xy).length+' dari '+rows.length+' kegiatan memiliki titik · '+tracked.size+' usulan terhubung':'Lokasi menunggu data kegiatan')+'</span></div>'+
 '<h3>Rincian kegiatan</h3><div class="grid">'+(rows.map(r=>'<article>'+detail(r)+(r.xy?'<a href="'+url(p,r.dusun,report.rows.indexOf(r))+'">Lihat titik →</a> ':'<small>Lokasi rinci belum tersedia</small>')+(proposal(r.ref)?'<p><a href="peta/?tema=usulan&publik=1&ref='+encodeURIComponent(r.ref)+'">Usulan asal · '+esc(proposal(r.ref).title)+'</a></p>':r.ref?'<p>Usulan asal belum dapat ditampilkan.</p>':'')+'</article>').join('')||'<p>Belum ada rincian untuk pilihan ini.</p>')+'</div>'
 root.querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>{area.value=d===b.dataset.area?'':b.dataset.area;draw()})
 if($('apClear'))$('apClear').onclick=()=>{ref='';draw()}
 }
 area.onchange=period.onchange=draw;draw()
 if(session()?.token&&plans)editor(proposals,revision,reports)
 }catch{root.innerHTML='<h2>APB Desa</h2><p>Laporan belum dapat dimuat.</p><button id="apRetry">Coba lagi</button>';$('apRetry').onclick=init}
}
if(root)init()
function editor(proposals,revision,reports){
 const el=$('apInput')
 el.innerHTML='<details><summary>Kelola laporan bulanan</summary><p>Salin seluruh baris kumulatif satu periode dari lembar 03 APB Desa, tanpa judul. Gunakan periode YYYY-MM atau angka bulan. Gunakan rupiah bulat tanpa desimal. Kolom tambahan opsional setelah Sumber adalah bujur lalu lintang. Kosongkan jika lokasi belum diketahui.</p><p>Wilayah · '+names.join(', ')+'</p><label>Bulan laporan <input id="apMonth" type="month" required></label><div class="grid">'+['Pagu total belanja','Pagu pendapatan','Pendapatan diterima','Penerimaan pembiayaan dianggarkan','Pengeluaran pembiayaan dianggarkan'].map((n,i)=>'<label>'+n+' (Rp)<input type="number" min="0" id="apNum'+i+'"></label>').join('')+'</div><textarea id="apText" aria-label="Tabel APB Desa" rows="6" placeholder="Tahun　Periode　Kode kegiatan　Kegiatan　Dusun　Sumber dana　Pagu　Realisasi　Progres fisik　Sumber"></textarea><button id="apCheck">Periksa dan hubungkan usulan</button><div id="apPreview"></div><p id="apMsg" role="status"></p></details>'
 const preview=$('apPreview'),msg=$('apMsg')
 el.oninput=e=>{if(!preview.contains(e.target)){preview.innerHTML='';msg.textContent=''}}
 const num=v=>v===''?null:Number(v.replace(/^Rp\s*/i,'').replace(/\.(?=\d{3}(?:\.|$))/g,''))
 $('apCheck').onclick=()=>{
 try{
 preview.innerHTML='';msg.textContent=''
 const period=$('apMonth').value
 const rows=$('apText').value.trim().split(/\r?\n/).map((line,i)=>{
 const a=line.split('\t').map(v=>v.trim())
 const [year,mo,code,title,dusun,fund,b,s,f,source,x='',y='']=a
 if(a.length<10||a.length>12||year!==period.slice(0,4)||!(mo===period||mo.padStart(2,'0')===period.slice(5)))throw Error('Periksa periode dan jumlah kolom baris '+(i+1))
 return {code,title,dusun,fund,budget:num(b),spent:num(s),progress:f===''?null:Number(f.replace('%','').replace(',','.')),source,xy:x||y?[x?Number(x.replace(',','.')):NaN,y?Number(y.replace(',','.')):NaN]:null}
 })
 const input={period,rows}
 ;['total','income','received','finIn','finOut'].forEach((k,i)=>input[k]=num($('apNum'+i).value))
 const draft=validate(input,proposals),t=sum(draft.rows)
 const prior=reports.find(r=>r.period===period)
 preview.innerHTML='<h3>'+month(period)+' · '+rows.length+' kegiatan · '+rp(t.budget)+'</h3><p>Realisasi '+rp(t.spent)+' · '+pct(t.rate)+'</p>'+(prior?'<p class="apNote">Mengganti seluruh laporan bulan ini ('+prior.rows.length+' kegiatan). Periksa kembali semua tautan dan nilai.</p>':'')+'<p>Pilih usulan untuk memakai titik Musrenbang sebagai lokasi kegiatan. Pastikan letaknya sesuai.</p>'+draft.rows.map((r,i)=>{
 const prev=prior?.rows.find(v=>v.code===r.code&&v.fund===r.fund&&v.dusun===r.dusun)
 return '<article>'+detail(r)+'<small>'+(r.xy?r.xy.join(', '):'Tanpa koordinat mandiri')+'</small><br><label>Usulan asal <select id="apRef'+i+'">'+opt('','Tanpa tautan')+proposals.filter(x=>x.dusun===r.dusun).map(x=>opt(x.id,x.year+' · '+x.title+' · '+x.xy.join(', '))).join('')+'</select></label>'+(prev?.ref?'<p>Periksa ulang usulan yang sebelumnya terhubung.</p>':'')+'</article>'
 }).join('')+'<button id="apPublish">Terbitkan laporan</button>'
 $('apPublish').onclick=async()=>{
 const btn=$('apPublish')
 try{
 const publish=validate({...draft,rows:draft.rows.map((r,i)=>({...r,ref:$('apRef'+i).value}))},proposals)
 if(!confirm('Terbitkan seluruh laporan '+month(period)+' untuk publik? Pastikan angka, lokasi, sumber dan tautan sudah benar serta bebas data pribadi.'+(prior?' Laporan bulan ini akan diganti.':'')))return
 btn.disabled=true
 await get('apb',{...publish,reviewed:true,revision})
 location.replace(back(period));if(q.get('periode')===period)location.reload()
 }catch(e){msg.textContent=e.message;btn.disabled=false}
 }
 }catch(e){msg.textContent=e.message}
 }
}
window.addEventListener('hj-apb-map',e=>{
 const {m,layer,status,pick}=e.detail
 let seq=0
 async function render(){
 const id=++seq
 layer.clearLayers()
 try{
 const {reports}=await get('apb')
 if(id!==seq||!m.hasLayer(layer))return
 const report=reports.find(r=>r.period===q.get('periode'))||reports[0]
 if(!report){status.textContent='Belum ada laporan APB Desa.';return}
 const d=pick.value===''?(names.slice(4).includes(q.get('dusun'))?q.get('dusun'):''):names[+pick.value]
 const rows=filter(report,d,q.get('usulan'))
 const points=rows.filter(r=>r.xy)
 status.textContent=month(report.period)+' · '+points.length+' dari '+rows.length+' kegiatan memiliki titik.'
 const groups=new Map()
 for(const r of points){let k=r.xy.join(',');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 for(const items of groups.values()){
 const [x,y]=items[0].xy
 const marker=L.circleMarker([y,x],{radius:9,color:'#fff',weight:2,fillColor:'#00695c',fillOpacity:1}).addTo(layer)
 marker.bindPopup('<b>APB Desa · '+month(report.period)+'</b><hr>'+items.map(r=>detail(r)+(r.ref?'<a href="?tema=usulan&publik=1&ref='+encodeURIComponent(r.ref)+'">Musrenbang</a>':'')).join('<hr>')+'<hr><a href="'+back(report.period,items[0].dusun)+'">Realisasi per dusun →</a>',{maxHeight:260})
 if(items.some(r=>String(report.rows.indexOf(r))===q.get('kegiatan'))){m.setView([y,x],16);marker.openPopup()}
 }
 }catch{status.textContent='Laporan APB Desa belum dapat dimuat.'}
 }
 layer.on('add',render)
 pick.addEventListener('change',()=>{if(m.hasLayer(layer))render()})
 document.querySelector('#home').addEventListener('click',()=>{if(m.hasLayer(layer))render()})
 layer.on('remove',()=>{status.textContent='Klik wilayah untuk melihat informasi titik'})
 if(q.get('tema')==='apb')layer.addTo(m)
})

function composition(n,a){
 if(!a||!n)return ''
 const [m,w]=a,unknown=n-m-w
 const percent=v=>(100*v/n).toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+'%'
 return '<div style="display:flex;height:10px;background:#e4e8e8;border-radius:8px;overflow:hidden;margin:12px 0" aria-hidden="true"><i style="background:#117267;width:'+100*m/n+'%"></i><i style="background:#805a94;width:'+100*w/n+'%"></i></div><div style="display:flex;flex-wrap:wrap;gap:6px 20px"><span style="color:#07564c">● Laki-laki <b>'+m+' ('+percent(m)+')</b></span><span style="color:#69427f">● Perempuan <b>'+w+' ('+percent(w)+')</b></span></div>'+(unknown?'<small>Belum tercatat '+unknown+' ('+percent(unknown)+')</small>':'')
}
function villageMix(data){
 return composition(data.counts.reduce((s,a)=>s+a[0],0),data.sexes&&[0,1].map(i=>data.sexes.reduce((s,a)=>s+a[i],0)))
}
if($('mix2014')){
 const rows=[[237,223],[210,158],[147,127],[265,223]]
 $('mix2014').innerHTML=composition(1590,[859,731])
 rows.forEach((a,i)=>$('mix'+i).innerHTML=composition(a[0]+a[1],a))
}
if($('sidStats'))get('statistik').then(({data})=>{
 if(!data){$('sidStats').textContent='Rekap terbaru dari Pemdes belum tersedia.';return}
 if(data.date==='2014-01-09'){$('sidStats').textContent='Rekap arsip 2014 telah diterbitkan. Rekap terbaru belum tersedia.';return}
 const summary=document.querySelector('.hjArchive')
 if(summary&&/^\d{4}-\d{2}-\d{2}$/.test(data.date)&&data.date>'2014-01-09'&&data.counts.length===4&&data.counts.every(row=>[row[0],row[1]].every(n=>Number.isSafeInteger(n)&&n>=0))){
  const total=i=>data.counts.reduce((sum,row)=>sum+row[i],0).toLocaleString('id-ID')
  summary.querySelector('h2').textContent='Rekap kependudukan · '+new Date(data.date+'T00:00:00Z').toLocaleDateString('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'})
  summary.querySelector('p').textContent=total(0)+' catatan penduduk · '+total(1)+' KK · Semua status penduduk'
  summary.classList.add('published')
 }
 $('sidStats').innerHTML='<h3>Rekap per '+esc(data.date)+'</h3><p>'+data.counts.reduce((s,a)=>s+a[0],0)+' catatan penduduk · '+data.counts.reduce((s,a)=>s+a[1],0)+' KK</p>'+villageMix(data)+'<div class="grid">'+data.counts.map(([n,k],i)=>'<article><b>'+names[i]+'</b><p>'+esc(n)+' catatan penduduk · '+esc(k)+' KK</p>'+composition(n,data.sexes?.[i])+'</article>').join('')+'</div>'
}).catch(()=>$('sidStats').textContent='Rekap terbaru belum dapat dimuat.')
