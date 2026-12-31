(()=>{
'use strict';
const $=id=>document.getElementById(id), el=(p,n,t='')=>{let a=document.createElement(n);a.textContent=t;p.append(a);return a};
const session=()=>JSON.parse(sessionStorage.getItem('ygEditorSessionV1')||localStorage.getItem('ygEditorSessionV1')||'null');
const auth=session(), endpoint='https://staff.yayasangambut.org/api/webgis/ter-2027';
const day=$('day'),tab=$('tab'),view=$('view'),status=$('status');
let data,rows,task,inputs,before,timer,busy=false,dirty=false;
async function api(body){
 if(location.protocol!=='file:'&&location.origin!=='https://lanskap.yayasangambut.org')throw Error('Gunakan domain Lanskap YG.');
 if(!auth?.token||auth.expiresAt<=Date.now()||auth.token!==session()?.token)throw Error('Masuk kembali dengan akun Direktur.');
 const photo=body instanceof Blob;
 const r=await fetch(endpoint+(body?'?row='+task:''),{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+auth.token,...(body?{'Content-Type':photo?'image/jpeg':'application/json'}:{})},body:photo?body:JSON.stringify(body)});
 const d=await r.json();
 if(!r.ok)throw Error(d.error||'Akses belum tersedia. Periksa sesi Google.');
 return d;
}
function link(parent,name,url){
 if(!/^https:\/\/(docs|drive)\.google\.com\//.test(url))return;
 const a=el(parent,'a',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';
}
function show(){
 view.replaceChildren();const q=$('search').value.trim().toLowerCase(),name=tab.value;
 const match=x=>String(x).toLowerCase().includes(q);
 if(draw(name,match))return;
 if(name==='Aide Memoire'){view.textContent=data.memo.split(/\r?\n/).filter(match).join('\n');return}
 if(name==='Drive'){for(const f of data.files)if(match(f.name)){link(view,f.name,f.webViewLink);el(view,'br')}return}
 const [header,...all]=data.tables[name]||[];
 const list=all.filter(row=>row.some(v=>v!==''&&v!=null)&&match(row.join(' ')));
 el(view,'p',list.length+' baris · ketuk untuk rincian');
 if(name==='Stasiun TMA'){
 const points=list.filter(r=>+r[2]>90&&+r[2]<145&&Math.abs(+r[3])<12&&r[3]!=='');
 if(points.length){
 const canvas=el(view,'canvas');canvas.width=720;canvas.height=440;canvas.style.width='100%';
 const c=canvas.getContext('2d'),x=points.map(r=>+r[2]),y=points.map(r=>+r[3]),left=Math.min(...x),top=Math.max(...y),s=Math.min(560/(Math.max(...x)-left||.001),340/(top-Math.min(...y)||.001));
 c.font='20px sans-serif';c.fillText('↑ U',655,38);
 el(view,'small','Nomor pada gambar mengikuti urutan daftar di bawah.');
 const used=[];
 points.forEach((r,i)=>{
 const a=28+(x[i]-left)*s,b=40+(top-y[i])*s;
 let yy=b;
 while(used.some(([xx,y0])=>Math.abs(xx-a)<43&&Math.abs(y0-yy)<30))yy+=32;
 if(yy>419){yy=b-32;while(used.some(([xx,y0])=>Math.abs(xx-a)<43&&Math.abs(y0-yy)<30))yy-=32}
 used.push([a,yy]);c.beginPath();c.arc(a,b,5,0,7);c.fill();c.beginPath();c.moveTo(a,b);c.lineTo(a+19,yy);c.stroke();c.fillText(String(i+1),a+22,yy+6);
 });
 points.forEach((r,i)=>el(view,'small',(i+1)+'. '+r[0]+' · '+r[1]));
 el(view,'small','Sebaran relatif menurut koordinat cetak. Periksa GPS aktual pada rincian stasiun.');
 }}
 for(const row of list){
 const d=el(view,'details');el(d,'summary',row.slice(0,2).join(' · ').slice(0,115));
 row.forEach((v,i)=>{if(v===''||v==null)return;el(d,'small',header[i]||'');if(/^https:\/\/(docs|drive)\.google\.com\//.test(v))link(d,'Buka di Drive',v);else el(d,'article',v)});
 }
}
const goals=[
'Daftar desa beserta dasar penetapan dan dokumen yang masih diperlukan',
'Rekap jumlah penerima manfaat, satuan hitung dan selisih yang perlu dijelaskan',
'Tabel perubahan luas, tahun data dan rujukan peta',
'Daftar komitmen pihak terkait, penanggung jawab dan dukungan setelah proyek',
'Catatan penerima manfaat, partisipasi dan kontribusi proyek di lokasi',
'Bukti alat berfungsi dan contoh penggunaan data atau materi pelatihan',
'Perbandingan data awal dan akhir dengan catatan batas perbandingan',
'Daftar selisih yang sudah dijelaskan dan yang perlu ditindaklanjuti',
'Catatan keterbandingan data antarwilayah dan keterwakilan kelompok',
'Contoh produk pengetahuan, penggunanya dan bukti penerapan',
'Catatan kondisi kegiatan, manfaat ekonomi dan kendala pelaksanaan',
'Perbandingan rencana dengan hasil aktual dan kesiapan pemeliharaan',
'Bukti usaha yang berjalan dan bagian yang didukung proyek',
'Status fungsi aset, pemilik dan rencana biaya pemeliharaan',
'Tabel perbandingan angka mitigasi, metode dan dokumen pendukung',
'Ringkasan cakupan desa beserta batasan interpretasi hasil survei',
'Jejak satu indikator dari sumber ke laporan dan bukti serah terima',
'Usulan penilaian beserta bukti, alasan dan batas keyakinan',
'Tanggapan resmi dan lisan yang dipisahkan dari bukti tertunda',
'Daftar rekomendasi, penanggung jawab, tenggat dan jadwal penyerahan'];
const mandates=['Keandalan sistem M&E dan kesenjangan data','Capaian indikator dan rating M&E','Keterlibatan pemangku kepentingan dan ketepatan sasaran','Pemanfaatan pengetahuan dan pembelajaran','Kegunaan MIS dan keberlanjutan arsip','Hambatan pelaksanaan dan tindakan korektif','Serah terima dan pemantauan pascaproyek','Masukan teknis untuk ketua tim'];
const groups=[
 ['Agenda dan target harian','Hasil per tugas','Misi','Panduan misi'],
 ['Temuan pertemuan dan kunjungan','Catatan saya','Catatan lapangan','Rujukan Kuesioner','Dayun','Tanjung','Muara Merang'],
 ['Penilaian B.1–B.8','Delapan mandat','Kesenjangan TER','Profil desa'],
 ['Matriks capaian dan rating','Usulan rating','Matriks','Endline desa','Baseline Riau'],
 ['Bukti dan dokumen','Sumber','Drive','Rujukan desa','Stasiun TMA'],
 ['Aide Memoire dan TER','Bahan laporan','Aide Memoire']];
const nav=document.createElement('nav');
nav.id='sections';$('grid').before(nav);
el(document.head,'style','#sections{display:grid;grid-template-columns:repeat(3,1fr)}#sections button{text-align:left;font-weight:600}#view button{margin:4px 0;width:100%;text-align:left}#view article{padding:8px 0;border-bottom:1px solid #ccc}#links{font-size:15px;gap:16px}#task{border-left:3px solid #222}#fields textarea{min-height:74px}@media(max-width:940px){#sections{grid-template-columns:1fr 1fr}#sections button{font-size:15px}#view{max-height:30vh}}');
const captions=['Temuan','Bukti','Kesenjangan','Kesimpulan','Rekomendasi','Rating desain M&E','Rating pelaksanaan M&E','Foto','Status'];
const cell=i=>String(rows[i-1]?.[1]??'');
let lang='ID';
function guide(i){
 const [header,body]=cell(i).split('\nID\n');
 if(!body)return null;
 const [id,en]=body.split('\nEN\n');
 if(!en)return null;
 return {header,lines:(lang==='EN'?en:id).split('\n')};
}
const goal=i=>guide(i)?.lines[3]?.replace(/^Output — /,'')||goals[data.tasks.indexOf(i)]||'Hasil klarifikasi';
function renderGuide(){
 const box=$('task'),g=guide(task);box.replaceChildren();
 if(!g){el(box,'div',cell(task));return}
 const bar=el(box,'div');bar.className='row';
 for(const [key,label] of [['ID','Indonesia'],['EN','English']]){
 const b=el(bar,'button',label);b.className=lang===key?'primary':'';b.setAttribute('aria-pressed',String(key===lang));
 b.onclick=()=>{lang=key;renderGuide();show()};
 }
 el(box,'h2',g.header);
 for(const line of g.lines){
 const cut=line.indexOf(' — ');el(box,'strong',line.slice(0,cut));el(box,'article',line.slice(cut+3));
 }
 el(box,'small',lang==='ID'?'Isi hasil verifikasi saja. Gunakan bukti yang ada dan tandai informasi yang belum dikonfirmasi.':'Record verification results only. Use existing evidence and flag unconfirmed information.');
}
function splitNote(s){
 const titles=['Kesenjangan','Kesimpulan','Rating desain M&E','Rating pelaksanaan M&E'];
 const first=s.indexOf('\n\n[');
 if(first<0||!titles.some(x=>s.startsWith('\n\n['+x+']\n',first)))return [s,'','','',''];
 const v=[s.slice(0,first),'','','',''];
 for(const item of s.slice(first).split(/\n\n(?=\[(?:Kesenjangan|Kesimpulan|Rating desain M&E|Rating pelaksanaan M&E)\]\n)/)){
 const k=titles.findIndex(x=>item.startsWith('['+x+']\n'));
 if(k>=0)v[k+1]=item.slice(titles[k].length+3);
 }
 return v;
}
let extra=[];
function note(i){
 const [a,b,c,d,e]=splitNote(cell(i+1));
 return [a,cell(i+2),b,c,cell(i+5),d,e,cell(i+3),data.queued?.includes(i)?'Belum masuk Sheets':rows[i-1][0]?'Selesai':'Dalam proses'];
}
function openTask(i){
 day.value=String(i);select();
 if(task===i)$('task').scrollIntoView({block:'start'});
}
function draw(name,match){
 if(!['Hasil per tugas','Catatan saya','Delapan mandat','Usulan rating','Bahan laporan'].includes(name))return false;
 const agenda=name==='Hasil per tugas',rating=name==='Usulan rating',report=name==='Bahan laporan';
 if(report)el(view,'p','Bahan untuk ketua tim dari catatan tersimpan. Tinjau dan pindahkan bagian yang disepakati ke dokumen utama. Tenggat 5 Februari untuk Aide Memoire, 15 Februari untuk draf TER dan 28 Februari untuk TER final.');
 if(rating)el(view,'p','Nilai desain dan pelaksanaan M&E secara terpisah. Cantumkan dasar penilaian di Kesimpulan. Gunakan tugas 19-2 untuk usulan tim.');
 if(name==='Delapan mandat'){
 mandates.forEach((m,j)=>{
 const code='B.'+(j+1),ids=data.tasks.filter(i=>cell(i).split('\n')[0].includes(code));
 if(!match([code,m,...ids.map(i=>note(i).join(' '))].join(' ')))return;
 const d=el(view,'details');el(d,'summary',code+' · '+m);
 for(const i of ids){el(d,'button',cell(i).split('\n')[0]+' · '+goal(i)).onclick=()=>openTask(i);el(d,'article',note(i)[3]||note(i)[0]||'Belum ada kesimpulan')}
 });return true;
 }
 let count=0;
 for(const i of [...data.tasks,21,23,25,27,29,31]){
 const kick=!data.tasks.includes(i),title=kick?'Kick-off · '+rows[i-1][0]:cell(i).split('\n')[0];
 const v=kick?[cell(i+1)]:note(i);
 if(rating&&(kick||(!v[5]&&!v[6]&&!title.includes('19-2'))))continue;
 if(!agenda&&!rating&&!(kick?v:v.slice(0,-1)).some(Boolean))continue;
 if(!match([cell(i),goal(i),...v].join(' ')))continue;
 count++;const a=el(view,'article');
 el(a,'button',title+(kick?'':rows[i-1][0]?' · Selesai':'')).onclick=()=>openTask(i);
 if(agenda){if(!kick)el(a,'small',guide(i)?.header.split('\n')[1]||'');el(a,'div',goal(i))}
 else v.forEach((x,k)=>{if(x){el(a,'small',kick?'Hasil klarifikasi':captions[k]);el(a,'div',x)}});
 }
 if(!count)el(view,'p','Belum ada catatan yang sesuai. Pilih tugas dan isi hasil pertemuan.');
 return true;
}
function menu(j){
 const [title,...names]=groups[j];
 [...nav.children].forEach((b,i)=>{b.className=i===j?'primary':'';b.setAttribute('aria-pressed',String(i===j))});
 $('grid').querySelector('h2').textContent=title;
 tab.replaceChildren();for(const n of names)if(data.tables[n]||['Drive','Aide Memoire','Hasil per tugas','Catatan saya','Delapan mandat','Usulan rating','Bahan laporan'].includes(n))tab.add(new Option(n,n));
 $('search').value='';show();
}
function values(){
 const v=inputs.map(e=>e.type==='checkbox'?e.checked:e.value);
 if(extra.length)v[4]=before[4];
 if(extra.length){
 const [a,b,c,d]=extra.map(e=>e.value);
 [a,b,c,d].forEach((x,i)=>{if(x)v[1]+='\n\n['+captions[[2,3,5,6][i]]+']\n'+x});
 }
 return v;
}
function edited(){
 dirty=true;status.textContent='Belum tersimpan';clearTimeout(timer);timer=setTimeout(save,1800)
}
function select(){
 if(busy||dirty){day.value=task;status.textContent='Simpan catatan sebelum berpindah.';return}
 task=Number(day.value);const kick=!data.tasks.includes(task);
 extra=[];
 renderGuide();$('media').hidden=kick;$('fields').replaceChildren();inputs=[];
 for(let i=kick?1:0;i<=(kick?1:5);i++){
 const label=el($('fields'),'label',kick?rows[task+i-1][0]+' / Verification · status, reference, PIC, deadline':['Selesai / Completed ','1. Hasil verifikasi / Verification results','2. Bukti / Evidence · ID, link','Tautan foto / Photo links','','5. Rekomendasi / Recommendations · PIC, deadline'][i]);
 const e=el(label,i?'textarea':'input');
 if(i)e.value=rows[task+i-1][1]??'';else{e.type='checkbox';e.checked=rows[task-1][0]===true}
 if(!kick&&i===1){e.value=splitNote(e.value)[0];e.placeholder='Apa yang dikonfirmasi? / What was confirmed?'}
 if(!kick&&i===4)label.remove();
 if(!kick&&i===2){
 const parts=splitNote(cell(task+1));
 const add=(p,title,k,hint)=>{const l=el(p,'label',title),a=el(l,'textarea');a.value=parts[k];a.placeholder=hint;a.oninput=edited;extra.push(a)};
 add($('fields'),'3. Kesenjangan / Gaps',1,'Selisih atau bukti tertunda / Differences or missing evidence');
 add($('fields'),'4. Kesimpulan / Conclusion',2,'Penilaian dan dasar / Assessment and rationale');
 }
 if(!kick&&i===5){
 const box=el($('fields'),'details');el(box,'summary','Rating M&E / Proposed M&E ratings');
 const parts=splitNote(cell(task+1));
 for(const j of [3,4]){const l=el(box,'label',captions[j+2]),a=el(l,'textarea');a.value=parts[j];a.oninput=edited;extra.push(a);if(a.value)box.open=true}
 }
 e.oninput=edited;inputs.push(e);if(i===3)for(const url of e.value.split('\n'))link($('fields'),'Lihat foto',url);
 }
 if(!kick){const photoLabel=inputs[3].parentElement;$('fields').append(photoLabel)}
 before=kick?[cell(task+1)]:[rows[task-1][0],...[1,2,3,4,5].map(n=>rows[task+n-1][1]??'')];status.textContent=data.queued?.includes(task)?'Menunggu sinkronisasi':'';
}
function count(){$('notice').textContent=(data.fallback?'Mode ekspor Drive. Catatan baru disimpan sementara di Lanskap. '+data.fallback+' gagal. ':'')+(data.queued?.length?'Belum masuk Sheets · '+data.queued.map(i=>data.tasks.includes(i)?rows[i-1][1].split('•')[0]:rows[i-1][0]).join(', ')+'. Buka tugas dan simpan lagi saat Sheets tersedia. ':'')+data.tasks.filter(i=>rows[i-1][0]===true).length+' / '+data.tasks.length+' tugas selesai · Gunakan bukti yang tersedia sebelum meminta klarifikasi.'}
async function save(){
 if(busy||(!dirty&&!data.queued?.includes(task)))return;
 clearTimeout(timer);busy=true;const v=values();status.textContent='Menyimpan…';
 try{
 const result=await api({title:rows[task-1][1],before,values:v});
 v.forEach((value,i)=>{if(typeof value==='boolean')rows[task-1][0]=value;else rows[task+i-(v.length===1?0:1)][1]=value});
 data.queued=(data.queued||[]).filter(i=>i!==task);
 if(result.pending)data.queued.push(task);
 before=v;dirty=JSON.stringify(values())!==JSON.stringify(v);count();show();status.textContent=dirty?'Perubahan baru…':result.pending?'Tersimpan internal · belum masuk Sheets':'Tersimpan di Drive';if(dirty)edited();
 }catch(e){status.textContent=e.message+' Catatan masih di layar.'}finally{busy=false}
}
$('save').onclick=save;day.onchange=select;tab.onchange=()=>{$('search').value='';show()};$('search').oninput=show;
$('gps')?.remove();
$('photo').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 if(busy){status.textContent='Tunggu penyimpanan, lalu pilih foto kembali.';e.target.value='';return}
 busy=true;status.textContent='Mengunggah foto…';
 try{
 const img=await createImageBitmap(f),c=document.createElement('canvas'),k=Math.min(1,1800/Math.max(img.width,img.height));
 c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();
 const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85));if(!blob)throw Error('Format foto tidak didukung.');
 const {id}=await api(blob),url='https://drive.google.com/file/d/'+id+'/view';
 if(!inputs[3].value.includes(url))inputs[3].value+=(inputs[3].value?'\n':'')+url;
 edited()
 }catch(err){status.textContent='Foto belum tertaut. '+err.message}finally{busy=false;e.target.value=''}
};
addEventListener('online',save);
addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
addEventListener('storage',e=>{if(e.key==='ygEditorSessionV1'&&!e.newValue)location.reload()});
(async()=>{
 data=await api();
 const survey=data.tables['Endline desa'];
 if(survey?.[21]?.[1]==='KK 2023'){
 data.tables['Baseline Riau']=survey.slice(21);
 data.tables['Endline desa']=survey.slice(0,20);
 }
 $('save').textContent=data.fallback?'Simpan sementara':'Simpan ke Drive';rows=data.tables['Checklist Mulyadi'];
 const sheet='https://docs.google.com/spreadsheets/d/'+data.sheet,doc='https://docs.google.com/document/d/'+data.doc;
 for(const [name,url] of [['Drive kerja','https://drive.google.com/drive/folders/'+data.root],['Matriks',sheet+'/edit'],['Aide Memoire',doc+'/edit'],['Excel',sheet+'/export?format=xlsx'],['Word',doc+'/export?format=docx']])link($('links'),name,url);
 groups.forEach(([name],j)=>{el(nav,'button',(j+1)+' · '+name).onclick=()=>menu(j)});
 for(const i of [...data.tasks,21,23,25,27,29,31])day.add(new Option(data.tasks.includes(i)?rows[i-1][1].split('\n')[0]:'Kick-off · '+rows[i-1][0],i));
 $('task').style.whiteSpace='pre-wrap';day.value=data.tasks.find(i=>!rows[i-1][0])||8;select();menu(0);count();$('workspace').hidden=false;
 setTimeout(()=>location.replace('staff-login.html?return=ter-2027.html'),Math.max(0,Math.min(2147483647,data.expires-Date.now())));
})().catch(e=>{$('notice').textContent=e.message;$('login').hidden=false});
})();
