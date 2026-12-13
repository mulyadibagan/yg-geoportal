(()=>{
'use strict'
const $=id=>document.getElementById(id), base='/desa/harapan-jaya/', key='hj-musrenbang-v1'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const units=['Sungai Makam','Sumber Harum','Tunas Baru','Sukajadi']
const goals=[
['Desa tanpa kemiskinan','Keluarga penerima layanan perlindungan sosial',0],
['Desa tanpa kelaparan','Luas panen dan produksi pangan',2],
['Desa sehat dan sejahtera','Jangkauan layanan kesehatan dan Posyandu',0],
['Pendidikan desa berkualitas','Anak usia sekolah yang bersekolah',0],
['Keterlibatan perempuan desa','Proporsi perempuan dalam musyawarah',1],
['Desa layak air bersih dan sanitasi','Rumah tangga dengan air minum dan sanitasi layak',0],
['Desa berenergi bersih dan terbarukan','Rumah tangga yang menggunakan energi terbarukan',4],
['Pertumbuhan ekonomi desa merata','Kesempatan kerja dan usaha per dusun',2],
['Infrastruktur dan inovasi desa sesuai kebutuhan','Panjang jalan dalam kondisi baik',4],
['Desa tanpa kesenjangan','Perbedaan akses layanan antardusun',1],
['Kawasan permukiman desa aman dan nyaman','Rumah layak huni dan akses evakuasi',4],
['Konsumsi dan produksi desa sadar lingkungan','Volume sampah yang diolah',3],
['Desa tanggap perubahan iklim','Titik pantau muka air aktif dan kesiapsiagaan kebakaran',3],
['Desa peduli lingkungan laut','Keterkaitan kegiatan desa dengan perairan hilir perlu dikaji',3],
['Desa peduli lingkungan darat','Luas gambut yang dipulihkan dan dipantau',3],
['Desa damai berkeadilan','Pengaduan yang selesai ditangani',5],
['Kemitraan untuk pembangunan desa','Kerja sama aktif beserta hasilnya',5],
['Kelembagaan desa dinamis dan budaya desa adaptif','Kegiatan lembaga desa dan pelestarian budaya',5]]
const themes=[
['Layanan dasar','Pendidikan, kesehatan, air minum dan sanitasi','Cakupan layanan per dusun dan jumlah rumah tangga terlayani','dusun'],
['Sosial','Partisipasi warga dan pemerataan layanan','Kehadiran musyawarah menurut kelompok dan akses warga rentan','penduduk'],
['Ekonomi','Pertanian, usaha dan kesempatan kerja','Luas panen, produksi, UMKM aktif dan laporan BUM Desa','pertanian'],
['Lingkungan','Gambut, tata air dan kebakaran','Kondisi sekat, rekaman muka air dan penanganan kebakaran','karhutla'],
['Aksesibilitas','Jalan dan akses transportasi','Kondisi ruas, waktu tempuh serta akses listrik dan internet','dusun'],
['Tata kelola pemerintahan desa','Perencanaan dan transparansi','Dokumen perencanaan, keputusan musyawarah dan realisasi APB Desa','keuangan']]
const policies=[
['RPJM Desa','Sasaran pembangunan jangka menengah','Nomor dokumen dan sasaran RPJM Desa yang berlaku',''],
['RKP Desa','Prioritas tahunan dan usulan lintas kewenangan','Daftar kegiatan dan daftar usulan RKP Desa',''],
['APB Desa','Anggaran dan realisasi per kegiatan','Kode kegiatan, pagu, sumber dana dan realisasi',''],
['RKPD Indragiri Hilir 2027','Konektivitas wilayah dan layanan dasar','Usulan ke kecamatan, kewenangan dan perangkat daerah tujuan','https://jdih.inhilkab.go.id/produk-hukum/pb-16-2026'],
['Indeks Desa','Enam dimensi pembangunan desa','Nilai resmi dan tahun penilaian','https://sid.kemendesa.go.id/indeks-desa'],
['SDGs Desa','18 tujuan pembangunan berkelanjutan','Target, satuan dan capaian per tahun','https://jdih.kemendesa.go.id/public/documents/e6cfcec0-997b-4a5c-b7da-9d77cf21bd6fKepmen_No_67_Tahun_2023_Panduan_Desa_Peduli_Lingkungan.pdf'],
['RPPEG Riau','Perlindungan dan pengelolaan gambut','Lokasi kegiatan, fungsi ekosistem dan target pemulihan','/rppeg-riau.html'],
['RTRW','Kesesuaian pemanfaatan ruang','Peta pola ruang dan keterangan instansi tata ruang',''],
['ProKlim','Adaptasi dan mitigasi berbasis masyarakat','Kegiatan, penerima manfaat dan bukti perubahan',''],
['NDC Indonesia','Kontribusi aksi iklim','Metode, kondisi awal dan hasil terverifikasi',''],
['Ketahanan pangan','Ketersediaan pangan dan produksi lokal','Luas panen, hasil dan akses pasar',''],
['Desa Tangguh Bencana','Kesiapsiagaan dan perlindungan warga','Kajian risiko, jalur evakuasi dan simulasi','']]
const sectors=[
['Jalan dan jembatan',4,[9,11],[3,7],'Jalan terpetakan','dusun'],
['Kesehatan dan pendidikan',0,[3,4,10],[3],'Fasilitas terpetakan','dusun'],
['Air minum dan sanitasi',0,[6,11],[3],'Akses layanan per dusun','penduduk'],
['Pertanian dan pangan',2,[2,8,12],[7,10],'Sawah dan perkebunan','pertanian'],
['Gambut dan tata air',3,[6,13,15],[6,7,8,9],'Ketebalan gambut dan KHG','beranda'],
['Karhutla dan bencana',3,[11,13,15],[6,8,11],'Titik panas per dusun','karhutla'],
['Ekonomi dan energi',2,[7,8,12],[10],'Potensi usaha tani','pertanian'],
['Sosial dan budaya',1,[1,5,10,18],[],'Statistik kependudukan','penduduk'],
['Pelayanan dan kelembagaan',5,[16,17,18],[],'Keterbukaan anggaran','keuangan']]
const opts=a=>a.map((n,i)=>'<option value="'+i+'">'+esc(n[0])+'</option>').join('')
const rup=x=>x===null?'Biaya belum tersedia':'Rp'+x.toLocaleString('id-ID')
function read(){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
function save(rows){try{localStorage.setItem(key,JSON.stringify(rows));return true}catch{alert('Penyimpanan browser tidak tersedia. Izinkan penyimpanan sebelum melanjutkan.');return false}}
function download(rows){
const features=rows.map(({xy,...r})=>({type:'Feature',geometry:{type:'Point',coordinates:xy},properties:{...r,bidang:sectors[r.sector][0],sdgs:sectors[r.sector][2],dimensi:themes[sectors[r.sector][1]][0]}}))
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',features},null,2)],{type:'application/geo+json'}));a.download='Musrenbang-Harapan-Jaya.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function brief(r){return '<strong>'+esc(r.title)+'</strong><br>'+esc(r.dusun)+' · '+esc(r.year)+' · '+esc(r.priority)+'<br>'+esc(r.volume)+' · '+rup(r.cost)+'<br>'+esc(r.problem)+'<br>'+esc(r.funding)+' · SDGs '+sectors[r.sector][2].join(', ')}
function summary(list){const mapped=list.filter(r=>r.cost!==null);return list.length+' usulan pada perangkat ini · '+(mapped.length?rup(mapped.reduce((s,r)=>s+r.cost,0))+' estimasi dari '+mapped.length+' usulan':'Belum ada estimasi biaya')}
const tabLinks='<div class="pl-links"><a href="#pembangunan">Kebijakan</a><a href="#sdgs">18 SDGs Desa</a><a href="#indeks">Indeks Desa</a><a href="#musrenbang">Musrenbang</a></div>'
const api='https://webgis-api.yayasangambut.org/api/harapan-jaya/musrenbang'
function session(){try{return JSON.parse(localStorage.getItem('ygEditorSessionV1')||sessionStorage.getItem('ygEditorSessionV1')||'null')}catch{return null}}
async function sync(change){
 const options={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)}
 if(change)Object.assign(options,{method:'POST',headers:{Authorization:'Bearer '+session()?.token,'Content-Type':'application/json'},body:JSON.stringify(change)})
 const res=await fetch(api,options)
 if(!res.ok)throw Error(({403:'Gunakan akun pengelola berwenang.',409:'Daftar telah berubah. Muat ulang sebelum melanjutkan.',422:'Periksa duplikasi, data pribadi dan lokasi dusun.'})[res.status]||'Daftar publik belum dapat dimuat.')
 const data=await res.json()
 if(!Array.isArray(data.rows))throw Error()
 return data
}
function draw(){
if(!$('pembangunan'))return
const rows=read()
const box=(id,title,body)=>{$(id).innerHTML=tabLinks+'<h2>'+title+'</h2>'+body;$(id).querySelector('a[href="#'+id+'"]').setAttribute('aria-current','page')}
box('pembangunan','Keterkaitan kebijakan','<p>Pilih bidang untuk melihat data desa, tujuan pembangunan dan dokumen yang relevan. Keterkaitan ini merupakan panduan pembahasan. Keputusan dan anggaran mengikuti dokumen yang disahkan.</p><label>Bidang kegiatan <select id="sector">'+opts(sectors)+'</select></label><div id="policyResult"></div>')
function policy(){
 const s=sectors[+$('sector').value],ids=[0,1,2,4,5,...s[3]]
 $('policyResult').innerHTML='<article class="pl-summary"><b>'+s[0]+'</b> · '+themes[s[1]][0]+'<p>SDGs Desa '+s[2].join(', ')+' · '+rows.filter(r=>r.sector===+$('sector').value).length+' usulan di perangkat ini</p><a href="#'+s[5]+'">'+s[4]+' →</a></article><div class="grid">'+ids.map(i=>{const [n,t,r,u]=policies[i];return '<article><strong>'+n+'</strong><p>'+t+'</p><small>Rujukan kegiatan</small><p>'+r+'</p>'+(u?'<a href="'+u+'">Buka rujukan ↗</a>':'')+'</article>'}).join('')+'</div><a class="btn" href="peta/?tema=usulan&bidang='+$('sector').value+'">Tandai usulan di peta →</a>'
}
$('sector').onchange=policy;policy()
box('sdgs','Matriks 18 SDGs Desa','<p>Contoh indikator untuk musyawarah desa. Satu usulan dapat mendukung beberapa tujuan. Jumlah usulan berasal dari perangkat ini dan tidak menunjukkan capaian resmi.</p><select id="dimension" aria-label="Saring dimensi"><option value="">Semua dimensi</option>'+opts(themes)+'</select><div class="scroll"><table><thead><tr><th>No.</th><th>Tujuan dan dimensi</th><th>Indikator yang dapat dipantau</th><th>Usulan</th></tr></thead><tbody id="matrix"></tbody></table></div>')
function matrix(){$('matrix').innerHTML=goals.map(([n,t,i],j)=>$('dimension').value!==''&&i!==+$('dimension').value?'':'<tr><th>'+(j+1)+'</th><td><b>'+n+'</b><br>'+themes[i][0]+'</td><td>'+t+'</td><td>'+rows.filter(r=>sectors[r.sector][2].includes(j+1)).length+'</td></tr>').join('')}
$('dimension').onchange=matrix;matrix()
box('indeks','Indeks Desa','<p>Enam dimensi dari <a href="https://sid.kemendesa.go.id/indeks-desa">Indeks Desa Kemendesa</a>. Nilai resmi Harapan Jaya belum tersedia di portal. Data peta di bawah membantu mengenali kebutuhan setiap dusun.</p><div id="dimCards" class="grid"></div>')
function cards(info){$('dimCards').innerHTML=themes.map(([n,t,r,u],i)=>'<article><small>0'+(i+1)+'　/　'+rows.filter(x=>sectors[x.sector][1]===i).length+' usulan lokal</small><h2>'+n+'</h2><p>'+t+'</p><b>'+esc(info[i])+'</b><p>Data pelengkap · '+r+'</p><a href="#'+u+'">Lihat informasi desa →</a></article>').join('')}
cards(themes.map(()=> 'Data belum tersedia'))
fetch(base+'lingkungan.json?v=khg-yg2').then(r=>r.json()).then(d=>{const km=a=>(a.reduce((s,x)=>s+x[2],0)/1000).toLocaleString('id-ID',{maximumFractionDigits:2});cards([d.fac.length+' titik fasilitas terpetakan','Data partisipasi belum tersedia',d.sawah.length+' hamparan sawah terpetakan',km(d.water)+' km jaringan tata air',km(d.roads)+' km jalan terpetakan','Belum ada laporan APB Desa di portal'])}).catch(()=>{})
box('musrenbang','Usulan Musrenbang','<article class="pl-summary"><strong>Usulan publik</strong><p id="pubStatus" role="status">Memuat daftar…</p><div id="pubRows" class="grid"></div></article><h3>Draf di perangkat ini</h3><p>Susun bahan musyawarah di peta. Usulan tersimpan di browser ini dan belum terkirim ke pemerintah desa. Unduh berkas GeoJSON untuk diserahkan kepada operator desa.</p><a class="btn" href="peta/?tema=usulan">Buka peta usulan →</a><div class="pl-links"><select id="vfilter" aria-label="Dusun"><option value="">Semua dusun</option>'+units.map(n=>'<option>'+n+'</option>').join('')+'<option>Periksa batas dusun</option></select><select id="yfilter" aria-label="Tahun"><option value="">Semua tahun</option>'+[...new Set(rows.map(r=>r.year))].sort().map(y=>'<option>'+esc(y)+'</option>').join('')+'</select><button id="exportPlan">Unduh GeoJSON</button><button id="printPlan">Cetak / PDF</button></div><p id="planCount"></p><div id="planList" class="grid"></div>')
const pub=$('pubStatus')
sync().then(data=>{
 pub.textContent=data.rows.length?'Diperbarui '+new Date(data.updated).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB · Usulan belum menjadi keputusan anggaran.':'Belum ada usulan yang diterbitkan.'
 if(pub.isConnected)$('pubRows').innerHTML=data.rows.map(r=>'<article>'+brief(r)+'<p><a href="peta/?tema=usulan&publik=1&ref='+encodeURIComponent(r.id)+'">Lihat lokasi →</a> · <a href="?usulan='+encodeURIComponent(r.id)+'#keuangan">Telusuri APB Desa →</a></p></article>').join('')
}).catch(()=>pub.textContent='Daftar publik belum dapat dimuat. Draf tetap tersedia.')
function list(){const shown=rows.filter(r=>(!$('vfilter').value||r.dusun===$('vfilter').value)&&(!$('yfilter').value||String(r.year)===$('yfilter').value));$('planCount').textContent=summary(shown);$('planList').innerHTML=shown.map(r=>'<article>'+brief(r)+'<p><a href="peta/?tema=usulan&ref='+encodeURIComponent(r.id)+'">Lihat lokasi dan ubah →</a></p></article>').join('');$('exportPlan').disabled=!shown.length;$('exportPlan').onclick=()=>download(shown)}
$('vfilter').onchange=$('yfilter').onchange=list;$('printPlan').onclick=()=>window.print();list()
}
window.addEventListener('pageshow',draw);window.addEventListener('storage',draw)
window.initHJPlan=({m,d,village,contains,inside,status,fit,boundary})=>{
 const q=new URLSearchParams(location.search)
 if(q.get('tema')!=='usulan')return false
 const layer=L.layerGroup().addTo(m)
 const panel=document.createElement('aside')
 panel.id='pl-map'
 panel.innerHTML='<a href="../#musrenbang">← Daftar usulan</a><button id="plMode">Usulan publik</button><button id="plNew">+ Tandai usulan</button><button id="plLoad">Impor</button><input type="file" hidden id="plFile" accept=".geojson,.json"><div id="plNote" role="status"></div>'
 document.body.append(panel)
 const modal=document.createElement('dialog');modal.id='pl-modal';document.body.append(modal)
 modal.innerHTML='<form id="plForm"><strong>Usulan Musrenbang</strong><p id="plWhere"></p><p>Gunakan nama kegiatan dan lokasi umum. Hindari identitas warga, alamat rumah dan nomor dokumen.</p><label>Kegiatan<input required maxlength="120" name="title"></label><label>Masalah dan manfaat<textarea required name="problem" maxlength="380"></textarea></label><label>Bidang<select name="sector">'+opts(sectors)+'</select></label><small id="plGuide"></small><label>Tahun usulan<input type="number" min="2020" max="2100" name="year" required></label><label>Volume dan satuan<input name="volume" required maxlength="60" placeholder="Misalnya 200 meter"></label><label>Estimasi biaya (Rp), jika diketahui<input type="number" min="0" max="999999999999" name="cost"></label><label>Rencana pendanaan<select name="funding"><option>Belum ditentukan</option><option>APB Desa</option><option>APBD</option><option>APBN</option><option>CSR</option><option>Hibah</option><option>Swadaya</option></select></label><label>Prioritas usulan<select name="priority"><option>Belum dinilai</option><option>Tinggi</option><option>Sedang</option><option>Rendah</option></select></label><p id="plWarning"></p><button>Simpan draf</button><button type="button" id="plCancel">Batal</button><button id="plDelete" type="button">Hapus</button></form>'
 const form=$('plForm'),fields=form.elements,notice=$('plNote')
 let editId,xy,placing=false
 const villageName=pt=>{const ids=d.dusun.map((r,i)=>inside(pt,r[0])?i:-1).filter(i=>i>=0);return ids.length===1?units[ids[0]]:'Periksa batas dusun'}
 const valid=pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite)&&contains(pt,village.geometry)
 const guide=()=>{const s=sectors[+fields.sector.value];$('plGuide').textContent=themes[s[1]][0]+' · SDGs '+s[2].join(', ')+' · '+[0,1,2,...s[3]].map(i=>policies[i][0]).join(' / ')}
 fields.sector.onchange=guide
 function edit(pt,r){
  xy=pt;editId=r?.id;form.reset();fields.year.value=new Date().getFullYear()+1
  if(q.has('bidang')&&sectors[Number(q.get('bidang'))])fields.sector.value=Number(q.get('bidang'))
  if(r)for(const k of ['title','problem','sector','year','volume','cost','funding','priority'])fields[k].value=r[k]??''
  $('plWhere').textContent=villageName(pt)+' · '+pt[1].toFixed(5)+', '+pt[0].toFixed(5)
  $('plDelete').hidden=!r;$('plWarning').textContent='Draf hanya tersimpan di perangkat ini.';guide();modal.showModal();modal.scrollTop=0
 }
 let published=false,remote=null
 async function review(r){
  const withdraw=published
  if(!withdraw&&(!valid(r.xy)||villageName(r.xy)!==r.dusun||!units.includes(r.dusun)))return alert('Periksa kembali lokasi dan dusun.')
  const action=withdraw?'Tarik dari daftar publik':remote.rows.some(x=>x.id===r.id)?'Perbarui usulan publik':'Terbitkan usulan'
  if(!confirm(action+'?\n'+r.title+' · '+r.dusun+' · '+r.year+'\n'+r.xy.join(', ')+(withdraw?'':'\nSaya sudah memeriksa isi dan lokasi, memastikan izin publikasi serta tidak ada data pribadi.')))return
  try{
   remote=await sync({revision:remote.revision,...(withdraw?{action:'withdraw',id:r.id}:{action:'publish',row:r,reviewed:true})})
   m.closePopup();refresh();notice.textContent=withdraw?'Usulan ditarik dari publik.':'Usulan sudah terbit. Draf tetap di perangkat ini.'
  }catch(e){alert(e.message||'Periksa koneksi lalu muat ulang.')}
 }
 $('plMode').onclick=async()=>{
  if(!published){
   try{remote=await sync()}catch{notice.textContent='Daftar publik belum dapat dimuat.';return}
  }
  published=!published;place(false)
  $('plMode').textContent=published?'Draf saya':'Usulan publik'
  $('plLoad').hidden=$('plNew').hidden=published
  refresh()
 }
 function refresh(){
  layer.clearLayers();const rows=published?remote.rows:read();notice.textContent=published?rows.length+' usulan publik':summary(rows)
  rows.forEach(r=>{
   const marker=L.marker([r.xy[1],r.xy[0]],{icon:L.divIcon({html:'<b style="display:block;text-align:center;background:#843974;color:white;border:2px solid white;border-radius:50%;font-size:18px">●</b>',className:'proposal-pin',iconSize:[26,26]})}).addTo(layer)
   const pop=document.createElement('div');pop.innerHTML=brief(r)+(published?'<p><a href="../?usulan='+encodeURIComponent(r.id)+'#keuangan">Telusuri APB Desa →</a></p>':'<br><br>');if(!published){const b=document.createElement('button');b.textContent='Ubah draf';b.onclick=()=>edit(r.xy,r);pop.append(b)}
   if(remote&&session()?.token){
    const btn=document.createElement('button')
    btn.textContent=published?'Tarik publikasi':'Tinjau dan terbitkan'
    btn.onclick=()=>review(r);pop.append(btn)
   }
   marker.bindPopup(pop)
   if(published===q.has('publik')&&r.id===q.get('ref')){m.setView(marker.getLatLng(),16);marker.openPopup()}
  })
 }
 function place(on){placing=on;$('plNew').textContent=on?'Batal menandai':'+ Tandai usulan';m.getContainer().style.cursor=on?'crosshair':'';notice.textContent=on?'Klik satu lokasi di dalam batas desa.':summary(read())}
 $('plNew').onclick=()=>place(!placing)
 m.on('click',ev=>{if(!placing)return;const pt=[ev.latlng.lng,ev.latlng.lat];if(!valid(pt)){notice.textContent='Titik di luar batas desa. Pilih lokasi lain.';return}place(false);m.closePopup();edit(pt)})
 $('plCancel').onclick=()=>modal.close()
 $('plDelete').onclick=()=>{if(confirm('Hapus draf ini dari perangkat?')&&save(read().filter(r=>r.id!==editId))){modal.close();refresh()}}
 function normalize(p,pt){
  if(!valid(pt)||!Number.isInteger(p.sector)||!sectors[p.sector]||!Number.isInteger(p.year)||p.year<2020||p.year>2100||!(p.cost===null||Number.isSafeInteger(p.cost)&&p.cost>=0&&p.cost<=999999999999))throw Error()
  const r={id:crypto.randomUUID(),xy:pt,dusun:villageName(pt),sector:p.sector,year:p.year,cost:p.cost}
  for(const [k,max] of Object.entries({title:120,problem:380,volume:60,priority:32,funding:32})){if(typeof p[k]!=='string'||!p[k].trim()||p[k].length>max)throw Error();r[k]=p[k].trim()}
  for(const k of ['priority','funding'])if(![...fields[k].options].some(o=>o.value===r[k]))throw Error()
  return r
 }
 const dup=(a,b)=>a.title.toLowerCase()===b.title.toLowerCase()&&a.year===b.year&&Math.hypot(a.xy[0]-b.xy[0],a.xy[1]-b.xy[1])<.0002
 form.onsubmit=ev=>{ev.preventDefault();try{
  const p=Object.fromEntries(new FormData(form));p.sector=+p.sector;p.year=+p.year;p.cost=p.cost===''?null:+p.cost
  const r=normalize(p,xy),rows=read().filter(x=>x.id!==editId);if(editId)r.id=editId
  if(rows.some(x=>dup(r,x))){$('plWarning').textContent='Usulan serupa sudah ada di sekitar titik ini pada tahun yang sama.';return}
  if(save([...rows,r])){modal.close();refresh()}
 }catch{$('plWarning').textContent='Periksa isian kegiatan dan angka anggaran.'}}
 $('plLoad').onclick=()=>$('plFile').click()
 $('plFile').onchange=async ev=>{try{
 const file=ev.target.files[0];if(!file)return;if(file.size>2000000)throw Error()
 const fc=JSON.parse(await file.text());if(fc.type!=='FeatureCollection'||!Array.isArray(fc.features)||!fc.features.length||fc.features.length>500)throw Error()
 const rows=read(),before=rows.length
 for(const f of fc.features){if(f.geometry.type!=='Point')throw Error();const r=normalize(f.properties,f.geometry.coordinates);if(!rows.some(x=>dup(x,r)))rows.push(r)}
 if(save(rows)){place(false);refresh();notice.textContent=(rows.length-before)+' usulan ditambahkan. Usulan serupa dilewati.'}
 }catch{notice.textContent='Gunakan GeoJSON hasil ekspor portal ini dengan titik di dalam desa. Tidak ada data yang diimpor.'}finally{ev.target.value=''}}
 refresh()
 if(q.has('publik'))$('plMode').click()
 else{
  if(!read().length)place(true)
  if(session()?.token)sync().then(data=>{if(!published&&!remote){remote=data;if(!placing)refresh()}}).catch(()=>{})
 }
 return ()=>placing
}
})()
