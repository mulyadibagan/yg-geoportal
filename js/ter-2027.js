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
 if(name==='Aide Memoire'){view.textContent=data.memo.split(/\r?\n/).filter(match).join('\n');return}
 if(name==='Drive'){for(const f of data.files)if(match(f.name)){link(view,f.name,f.webViewLink);el(view,'br')}return}
 const [header,...all]=data.tables[name];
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
const values=()=>inputs.map(e=>e.type==='checkbox'?e.checked:e.value);
function edited(){
 dirty=true;status.textContent='Belum tersimpan';clearTimeout(timer);timer=setTimeout(save,1800)
}
function select(){
 if(busy||dirty){day.value=task;status.textContent='Simpan catatan sebelum berpindah.';return}
 task=Number(day.value);const kick=!data.tasks.includes(task);
 $('task').textContent=rows[task-1][1];$('media').hidden=kick;$('fields').replaceChildren();inputs=[];
 for(let i=kick?1:0;i<=(kick?1:5);i++){
 const label=el($('fields'),'label',i?rows[task+i-1][0]:'Selesai ');
 const e=el(label,i?'textarea':'input');
 if(i)e.value=rows[task+i-1][1]??'';else{e.type='checkbox';e.checked=rows[task-1][0]===true}
 e.oninput=edited;inputs.push(e);if(i===3)for(const url of e.value.split('\n'))link($('fields'),'Lihat foto',url);
 }
 before=values();status.textContent=data.queued?.includes(task)?'Menunggu sinkronisasi':'';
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
 before=v;dirty=JSON.stringify(values())!==JSON.stringify(v);count();status.textContent=dirty?'Perubahan baru…':result.pending?'Tersimpan internal · belum masuk Sheets':'Tersimpan di Drive';if(dirty)edited();
 }catch(e){status.textContent=e.message+' Catatan masih di layar.'}finally{busy=false}
}
$('save').onclick=save;day.onchange=select;tab.onchange=()=>{$('search').value='';show()};$('search').oninput=show;
$('gps').onclick=()=>{
 const id=task;
 if(!navigator.geolocation){status.textContent='Isi GPS manual.';return}
 navigator.geolocation.getCurrentPosition(({coords:c})=>{
 if(id!==task)return;
 const e=inputs[4];e.value+=(e.value?'\n':'')+c.latitude.toFixed(6)+', '+c.longitude.toFixed(6)+' ±'+Math.round(c.accuracy)+' m';edited()
 },()=>status.textContent='GPS tidak tersedia. Isi manual.',{enableHighAccuracy:true,timeout:20000})
};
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
 for(const name of [...new Set(['Kesenjangan TER','Misi','Profil desa','Endline desa','Stasiun TMA','Aide Memoire','Sumber','Drive',...Object.keys(data.tables)])])tab.add(new Option(name,name));
 for(const i of [...data.tasks,21,23,25,27,29,31])day.add(new Option(data.tasks.includes(i)?rows[i-1][1].split('\n')[0]:'Kick-off · '+rows[i-1][0],i));
 day.value=data.tasks.find(i=>!rows[i-1][0])||8;select();show();count();$('workspace').hidden=false;
 setTimeout(()=>location.replace('staff-login.html?return=ter-2027.html'),Math.max(0,Math.min(2147483647,data.expires-Date.now())));
})().catch(e=>{$('notice').textContent=e.message;$('login').hidden=false});
})();
