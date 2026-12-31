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
 if(worklist(name,match)||reports(name,match)||separate(name,match)||draw(name,match))return;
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
 ['Agenda dan target harian','Prioritas harian / Daily priorities','Hasil per tugas','Misi','Panduan misi'],
 ['Temuan pertemuan dan kunjungan','Catatan saya','Catatan lapangan','Rujukan Kuesioner','Dayun','Tanjung','Muara Merang'],
 ['Penilaian B.1–B.8','Delapan mandat','Kajian / Desk review','13 desa / Villages','Kesenjangan TER','Profil desa'],
 ['Matriks capaian dan rating','Usulan rating','Matriks','Endline desa','Baseline Riau'],
 ['Bukti dan dokumen','Permintaan bukti / Evidence requests','Sumber','Drive','Rujukan desa','Stasiun TMA'],
 ['Aide Memoire dan TER','Draf otomatis / Live draft','Laporan ringkas / Brief report','Bahan laporan','Evaluasi akhir / Final evaluation','Aide Memoire']];
const nav=document.createElement('nav');
nav.id='sections';$('grid').before(nav);
el(document.head,'style','#sections{display:grid;grid-template-columns:repeat(3,1fr)}#sections button{text-align:left;font-weight:600}#view button{margin:4px 0;width:100%;text-align:left}#view article{padding:8px 0;border-bottom:1px solid #ccc}#links{font-size:15px;gap:16px}#task{border-left:3px solid #222}#fields textarea{min-height:74px}@media(max-width:940px){#sections{grid-template-columns:1fr 1fr}#sections button{font-size:15px}#view{max-height:30vh}}');
const captions=['Temuan','Bukti','Kesenjangan','Kesimpulan','Rekomendasi','Rating desain M&E','Rating pelaksanaan M&E','Foto','Status'];
const cell=i=>String(rows[i-1]?.[1]??'');
let lang='ID';
const stages=['Belum diverifikasi / Not verified','Terkonfirmasi / Confirmed','Sebagian terkonfirmasi / Partly confirmed','Tidak terkonfirmasi / Not confirmed','Menunggu bukti / Awaiting evidence'];
const phaseTitles=['Status verifikasi / Verification status','Kesimpulan akhir / Final conclusion','Rekomendasi akhir / Final action, owner and deadline','Rating akhir dan dasar / Final rating and rationale'];
let phaseInputs=[];
const levels=['HS','S','MS','MU','U','HU'];
const severity=['Tanpa kelemahan / No shortcomings','Kecil / Minor','Sedang / Moderate','Cukup besar / Significant','Besar / Major','Sangat besar / Severe'];
const axes=['Desain M&E / M&E design','Pelaksanaan M&E / M&E implementation'];
phaseTitles.push(...axes,'Kuesioner / Questionnaire');
const choices=[['Belum diperiksa','Not reviewed'],['Bukti dokumen cukup','Document sufficient'],['Dikonfirmasi saat misi','Confirmed on mission'],['Sebagian sesuai','Partly supported'],['Berbeda','Contradicted'],['Menunggu bukti','Awaiting evidence'],['Tidak berlaku','Not applicable']];
function questions(i,en){
 const answers=cell(i).split('\nJawaban awal / Preliminary answers\n')[1]?.split('\n')||[];
 return (line(i,1,en).match(/[^?]+\?/g)||[]).map((q,j)=>[q.trim(),answers[j]?.replace(/^\d+\. /,'').split(' / ')[+en]||'']);
}
function answers(i,raw,en){
 if(!raw)return '';
 try{return questions(i,en).map(([q,a],j)=>{
 const [k,n]=JSON.parse(raw)[j]||[0,''];
 return k||n?q+' — '+choices[k][+en]+' · '+a+(n?' → '+n:''):'';
 }).filter(Boolean).join('\n')}catch{return raw}
}
const routes={"8":"RR","14":"DD","21":"D","23":"D","25":"D","27":"D","29":"M","31":"D","34":"DD","40":"DD","47":"DMD","53":"FDD","60":"DD","66":"RD","73":"DD","79":"MD","86":"DDD","92":"FM","99":"FDD","105":"FDD","112":"DD","118":"RR","125":"MD","131":"DDR","138":"MR","144":"M"};
const types={M:['Rapat','Meeting'],F:['Observasi','Observe'],D:['Cek dokumen','Check records'],R:['Telaah internal','Team review'],C:['Sudah ditangani','Reviewed']};
function items(i,en){
 const raw=record(i).p[7];let list=[];try{list=JSON.parse(raw||'[]')}catch{}
 return questions(i,en).map(([q,a],j)=>{
 const [k,n]=list[j]||[0,''],t=[1,2,6].includes(k)?'C':routes[i]?.[j]||'D';
 return {i,j,t,q,a,k,n}
 })
}
function worklist(name,match){
 if(name!=='Prioritas harian / Daily priorities')return false;
 const en=lang==='EN',all=ids().flatMap(i=>items(i,en)),total=t=>all.filter(x=>x.t===t).length;
 el(view,'strong',['M','F','D','R','C'].map(t=>types[t][+en]+' '+total(t)).join(' · '));
 el(view,'p',en?'Check existing evidence first. Ask only about remaining gaps. Use K1–K6 once for the opening summary.':'Periksa arsip dahulu. Tanyakan hanya yang belum terjawab. Gunakan K1–K6 untuk rangkuman pembukaan tanpa menanyakan ulang.');
 for(const date of new Set(all.map(x=>record(x.i).k?'11':record(x.i).h.split('-')[0]))){
 const group=all.filter(x=>(record(x.i).k?'11':record(x.i).h.split('-')[0])===date&&match([x.q,x.a,record(x.i).h,guide(x.i)?.header,x.n].join(' ')));
 if(!group.length)continue;
 const d=el(view,'details');d.open=group.some(x=>x.i===task);
 el(d,'summary',date+' Jan · '+group.filter(x=>x.t!=='C').length+(en?' open':' tersisa'));
 for(const t of ['M','F','D','R','C']){
 const batch=group.filter(x=>x.t===t);if(!batch.length)continue;
 const p=t==='C'?el(d,'details'):d;
 el(p,t==='C'?'summary':'strong',types[t][+en]+' ('+batch.length+')');
 for(const x of batch){
 const title=record(x.i).h.split(/•|·/)[0].trim();
 el(p,'button',title+'.'+(x.j+1)+' · '+x.q).onclick=()=>{openTask(x.i);if(task===x.i){const b=$('questions').querySelectorAll('[data-item]')[x.j];if(b.tagName==='DETAILS')b.open=true;b.scrollIntoView({block:'center'})}};
 if(t==='C')el(p,'small',x.n||choices[x.k][+en]);
 }
 }
 }
 return true
}
function questionnaire(label,r){
 const box=document.createElement('section');box.id='questions';label.before(box);
 el(box,'h3','Kuesioner / Questionnaire');
 el(box,'small','Pilih per butir. Gunakan dokumen yang cukup tanpa wawancara ulang. Isi status keseluruhan di bawah. / Review each item, then set overall status below.');
 let saved=[];try{saved=JSON.parse(r[7]||'[]')}catch{el(box,'p','Periksa format data / Check data format');phaseInputs[6]={value:r[7]};return}
 const packed=phaseInputs[6]={value:r[7]||''};
 const update=()=>{const a=fields.map(([s,n])=>[s.selectedIndex,n.value]);packed.value=a.some(([k,n])=>k||n)?JSON.stringify(a):'';edited()};
 const fields=questions(task,false).map(([q,a],j)=>{
 const finished=[1,2,6].includes(saved[j]?.[0]),b=el(box,finished?'details':'div');b.dataset.item=j;
 if(finished)el(b,'summary',(j+1)+'. '+choices[saved[j][0]].join(' / '));
 const l=el(b,'label'),title=el(l,'strong'),start=el(l,'p'),s=el(l,'select'),n=el(b,'input');
 const translate=()=>{const en=lang==='EN',[question,answer]=questions(task,en)[j];title.textContent=(j+1)+'. '+types[routes[task]?.[j]||'D'][+en]+' · '+question;start.textContent=(en?'Desk review · ':'Jawaban awal · ')+answer;
 const current=s.options.length?s.selectedIndex:saved[j]?.[0]||0;s.replaceChildren();choices.forEach((pair,k)=>s.add(new Option(pair[+en],String(k))));s.selectedIndex=current;
 n.placeholder=en?'Value, correction or evidence ID':'Angka, koreksi atau nomor bukti';n.setAttribute('aria-label',n.placeholder+' '+(j+1))};
 b.translateQuestion=translate;translate();s.onchange=update;n.type='text';n.value=saved[j]?.[1]||'';n.maxLength=600;n.oninput=update;
 for(const c of [s,n])c.style.cssText='display:block;width:100%;min-height:44px;margin-bottom:10px;font-size:16px';
 return [s,n]});
}

const brief='Laporan ringkas / Brief report',requests='Permintaan bukti / Evidence requests',memo='Draf otomatis / Live draft';
const ids=()=>[...new Set([...data.tasks,21,23,25,27,29,31])].sort((a,b)=>a-b);
function record(i){
 const k=!data.tasks.includes(i),p=unpack(cell(i+(k?1:5))),v=k?[]:note(i),h=k?rows[i-1][0]:cell(i).split('\n')[0];
 const codes=k?['B.1','B.3']:h.match(/B\.[1-8]/g)||[];
 const state=stages.indexOf(p[1]),result=(k?p[0]:v[0]).trim(),proof=k?'':v[1].trim(),why=k?'':v[3].trim();
 return {i,h,p,v,codes,state,result,proof,why,k,ready:state>=1&&state<=3&&result&&proof&&why};
}
function impact(f,r,kick){
 const box=el(f,'fieldset');box.style.minWidth='0';f.insertBefore(box,f.querySelector('details:last-child'));
 el(box,'legend','Dampak penilaian / Assessment impact');
 el(box,'p',record(task).codes.join(' · ')+' → Matriks & Aide Memoire');
 if(kick){f.oninput=null;return}
 el(box,'small','Opsional. Pilih hanya bila relevan. Isi hasil, bukti dan alasan di Kesimpulan. / Optional. Select only if relevant. Record findings, evidence and reasoning in Conclusion.');
 const selectors=axes.map((x,j)=>{
 const s=el(el(box,'label',x),'select');s.style.width='100%';s.add(new Option('Tidak dinilai / Not assessed',''));
 levels.forEach((l,n)=>s.add(new Option(severity[n],l)));s.value=r[5+j]||'';phaseInputs.push(s);return s});
 const preview=el(box,'p');
 const update=()=>{preview.textContent=selectors.map((s,j)=>s.value?axes[j]+' → '+([1,2,3].includes(phaseInputs[0].selectedIndex)&&[inputs[1],inputs[2],extra[1]].every(x=>x.value.trim())?s.value:'Lengkapi verifikasi / Incomplete'):'').filter(Boolean).join('\n')};
 selectors.forEach(s=>s.onchange=()=>{update();edited()});f.oninput=update;update();
}
const line=(i,n,en)=>cell(i).split(en?'\nEN\n':'\nID\n')[1]?.split('\nEN\n')[0].split('\n')[n]?.replace(/^.*? — /,'')||'';
function ratings(parent,all,en){
 const t=(a,b)=>en?b:a;
 el(parent,'small',t('Usulan kerja memakai kelemahan terberat yang didukung bukti per aspek. Bukan rata-rata atau rating resmi. Tinjau materialitas bersama ketua tim.','Working proposal uses the most severe evidenced shortcoming per dimension. Review materiality with the team leader. No averaging or official decision.'));
 axes.forEach((axis,j)=>{
 const selected=all.filter(x=>!x.k&&levels.includes(x.p[j+5])),valid=selected.filter(x=>x.ready);
 const worst=Math.max(-1,...valid.map(x=>levels.indexOf(x.p[j+5])));
 el(parent,'h3',axis+' · '+(levels[worst]||t('Belum cukup bukti','Insufficient evidence')));
 if(worst>=0)el(parent,'p',t('Dasar usulan — ','Basis — ')+severity[worst]+' · '+valid.filter(x=>x.p[j+5]===levels[worst]).map(x=>x.h.split('•')[0]).join(', '));
 for(const x of selected)el(parent,'article',x.h+' · '+(x.ready?x.p[j+5]:t('Tertunda, periksa status, hasil, bukti dan kesimpulan','Pending status, finding, evidence and rationale'))+'\n'+[x.why,x.proof].filter(Boolean).join(' · '));
 });
}
function reports(name,match){
 const all=ids().map(record),isBrief=name===brief;
 if(name==='Usulan rating'){ratings(view,all,lang==='EN');return false}
 if(![brief,requests,memo].includes(name))return false;
 const filtered=all.filter(x=>match([x.h,cell(x.i),x.result,x.why,x.proof,x.p[0]].join(' ')));
 if(name===requests){
 el(view,'p','Cek arsip dahulu. Minta hanya bagian yang kurang melalui pihak pada agenda. / Check files first. Request only outstanding items from the scheduled counterpart.');
 for(const x of filtered){
 let closed=true;if(x.p[7]){try{closed=JSON.parse(x.p[7]).every(([k])=>[1,2,6].includes(k))}catch{closed=false}}
 const pending=items(x.i,lang==='EN').filter(a=>a.t!=='C'&&a.t!=='R');if(!pending.length||(!x.p[7]&&closed&&x.state===1&&x.result&&(x.k||x.proof)))continue;
 const d=el(view,'details');el(d,'summary',x.h+' · '+(x.k?'PMO':guide(x.i)?.header.split('\n')[1]||''));
 for(const a of pending)el(d,'article',a.q+'\n'+a.a);
 reference(d,line(x.i,6,false));el(d,'button','Periksa / Review').onclick=()=>openTask(x.i)}
 return true}
 if($('search').value.trim())el(view,'strong','Filter aktif. Rating tetap seluruh misi. / Filtered text. Ratings cover the full mission.');
 const copy=el(view,'button','Salin dua bahasa / Copy both languages'),body=el(view,'section');
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(body.innerText);copy.textContent='Tersalin / Copied'}catch{const a=el(view,'textarea');a.value=body.innerText;a.select()}};
 for(const en of [false,true]){
 const t=(a,b)=>en?b:a;
 el(body,'h2',isBrief?t('TER IMPLI · Ringkasan pramisi','TER IMPLI · Pre-mission brief'):t('Aide Memoire · Draf untuk telaah','Aide Memoire · Draft for review'));
 el(body,'p',t('Kajian dokumen B.1–B.8. Periksa cakupan dan satuan sebelum membandingkan capaian.','Desk review B.1–B.8. Check coverage and units before comparing results.'));
 mandates.forEach((m,j)=>{
 const code='B.'+(j+1),i=data.tasks.find(i=>guide(i)?.lines[7]?.startsWith(code+' — '));
 if(!i||!match(code+' '+m+' '+cell(i))&&!filtered.some(x=>x.codes.includes(code)))return;
 el(body,'h3',code+' · '+t(m,['M&E system and results framework','Performance','Stakeholders','Knowledge','MIS','Implementation','Handover','Reporting'][j]));
 el(body,'p',line(i,7,en));el(body,'small',line(i,8,en));
 if(isBrief)el(body,'article',t('Perlu diperiksa — ','Check — ')+line(i,2,en));
 });
 if(isBrief){
 el(body,'h3',t('Prioritas pembukaan · PMO','Opening meeting · PMO'));
 for(const x of filtered.filter(x=>x.k)){el(body,'p',x.h.split(' · ')[0]+' · '+line(x.i,2,en));el(body,'small',line(x.i,6,en))}
 continue;
 }
 el(body,'h3',t('Hasil verifikasi misi','Mission findings'));
 const saved=filtered.filter(x=>items(x.i,en).some(a=>a.k>1||(!a.k&&a.n))||x.result||x.state>0||x.proof||x.why||x.p[0]||x.v[2]);
 if(!saved.length)el(body,'p',t('Chưa có kết quả xác minh.','No mission findings recorded.'));
 for(const x of saved){
 const s=(stages[x.state]||stages[0]).split(' / ')[+en];
 el(body,'h3',x.h+' · '+(x.k?x.codes.join(', ')+' · ':'')+s);
 el(body,'p',t('Nội dung kiểm tra — ','Review question — ')+line(x.i,1,en));
 el(body,'p',t('Catatan asli — ','Original record — ')+(x.result||t('Menunggu data','Pending')));
 if(x.p[7])el(body,'p',answers(x.i,x.p[7],en));
 if(!x.k)for(const [a,b,v] of [['Bằng chứng','Evidence',x.proof],['Khoảng trống','Gap',x.v[2]],['Nhận định','Assessment',x.why],['Hành động','Action',x.p[0]]])if(v)el(body,'p',t(a,b)+' — '+v);
 if(!x.k&&!x.p[0])el(body,'p',t('Rekomendasi awal — ','Preliminary recommendation — ')+line(x.i,5,en));
 if(x.state!==1||!x.result||(!x.k&&!x.proof))el(body,'p',t('Perlu diperiksa kembali. ','Further checks required. ')+line(x.i,2,en));
 el(body,'small',line(x.i,6,en))}
 el(body,'h3',t('Usulan seluruh misi','Mission-wide proposals'));ratings(body,all,en);
 }
 return true;
}

function unpack(text){
 const result=[text,'','','',''];
 const marker='\n\n[TER · ';
 const start=text.indexOf(marker);
 if(start<0)return result;
 const chunks=text.slice(start).split(marker).slice(1);
 for(const part of chunks){
 const j=phaseTitles.findIndex(k=>part.startsWith(k+']\n'));
 if(j<0)return [text,'','','',''];
 result[j+1]=part.slice(phaseTitles[j].length+2);
 }
 result[0]=text.slice(0,start);return result;
}
function missionUI(kick){
 const f=$('fields'),r=unpack(cell(task+(kick?1:5)));
 inputs[kick?0:5].value=r[0];
 const header=document.createElement('h2');header.textContent='2 · Verifikasi misi / Mission verification';f.prepend(header);
 const l=document.createElement('label');l.textContent=phaseTitles[0];header.after(l);
 const state=el(l,'select');state.style.width='100%';
 stages.forEach((x,k)=>state.add(new Option(x,k?x:'')));
 state.value=r[1];state.onchange=edited;phaseInputs=[state];
 const box=el(f,'details');el(box,'summary','3 · Evaluasi akhir / Final evaluation');
 el(box,'small','Isi setelah menilai bukti misi dan tanggapan tim. / Complete after reviewing mission evidence and team feedback.');
 for(let i=1;i<4;i++){const field=el(el(box,'label',phaseTitles[i]),'textarea');field.value=r[i+1];field.oninput=edited;phaseInputs.push(field)}
 if(r.slice(2,5).some(Boolean))box.open=true;
 impact(f,r,kick);questionnaire(l,r);
}
function reference(p,s){
 el(p,'div',s);
 const sources=data.tables.Sumber||[];
 for(const code of new Set(s.match(/A\d{3}\b|P4–5|\bL(?= PDF)/g)||[])){
 const row=sources.find(r=>r[0]===code);
 if(!row?.[2])continue;
 const page=s.split(code)[1]?.match(/^ PDF (\d+)/)?.[1];
 link(p,code+' ↗',row[2].split('#')[0]+(page?'#page='+page:''));el(p,'span','   ');
 }
 const tabs={'Endline desa':6301,'Kesenjangan TER':6302,'Matriks':0,'Stasiun TMA':31};
 for(const [title,gid] of Object.entries(tabs))if(s.includes(title)){
 const range=s.split(title)[1].trim().match(/^[A-Z]+\d+:[A-Z]+\d+/)?.[0];
 link(p,title+' ↗','https://docs.google.com/spreadsheets/d/'+data.sheet+'/edit#gid='+gid+(range?'&range='+range:''));el(p,'span','   ');
 }
}
function desk(p,i,compact=false){
 const g=guide(i);if(!g)return;
 for(const k of [0,4,5,6]){
 const line=g.lines[k];if(!line)continue;
 const pos=line.indexOf(' — ');el(p,'strong',line.slice(0,pos));
 const a=el(p,'article');if(k===6)reference(a,line.slice(pos+3));else a.textContent=line.slice(pos+3);
 }
 if(!compact)el(p,'small',lang==='EN'?'PDF page numbers count from the cover. Spreadsheet references use tab names and cells. Survey figures are aggregates.':'Nomor halaman PDF dihitung sejak sampul. Spreadsheet dirujuk menurut tab dan sel. Hasil survei disajikan secara agregat.');
}
function separate(name,match){
 if(name==='13 desa / Villages'){
 const rows=data.tables['Endline desa']||[];
 for(const [j,r] of rows.slice(1,14).entries()){
 if(!match(r.join(' ')))continue;
 const d=el(view,'details');el(d,'summary',r[0]);
 const labels=lang==='EN'?['Respondents','Direct recipients','Still active','Stopped, still using results','No longer using results','Reported improved buyer or price','Support required','Used materials','Unaware of complaint channels']:['Responden','Penerima langsung','Masih aktif','Berhenti, hasil dipakai','Tidak memakai hasil','Pembeli atau harga membaik','Masih butuh pendampingan','Menggunakan materi','Tidak tahu kanal pengaduan'];
 [[5],[6],[11,6],[12,6],[13,6],[14,15],[16,17],[18,6],[19,5]].forEach(([k,b],t)=>el(d,'div',labels[t]+' · '+(r[k]??'–')+(b?'/'+(r[b]??'–'):'')));
 el(d,'small',lang==='EN'?'Descriptive counts only. Items use different response bases.':'Angka deskriptif. Jumlah jawaban berbeda antarbutir.');
 reference(d,'Endline desa F'+(j+2)+':T'+(j+2));
 }
 return true;
 }
 if(!['Kajian / Desk review','Evaluasi akhir / Final evaluation'].includes(name))return false;
 const review=name.startsWith('Kajian');let total=0;
 for(const i of [...data.tasks,21,23,25,27,29,31]){
 const g=guide(i),parts=unpack(cell(i+(data.tasks.includes(i)?5:1)));
 if(!g||!match([cell(i),...parts].join(' '))||(!review&&!parts.slice(2,5).some(Boolean)))continue;
 const d=el(view,'details');el(d,'summary',g.header);total++;
 if(review)desk(d,i,true);else parts.slice(1,5).forEach((x,k)=>{if(x){el(d,'strong',phaseTitles[k]);el(d,'article',x)}});
 el(d,'button','Buka tugas / Open task').onclick=()=>openTask(i);
 }
 if(!total)el(view,'p','Belum ada hasil yang sesuai / No matching results yet.');
 return true;
}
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
 b.onclick=()=>{lang=key;renderGuide();for(const b of $('questions')?.children||[])b.translateQuestion?.();show()};
 }
 el(box,'h2',g.header);
 el(box,'h2','1 · Kajian dokumen / Desk review');desk(box,task);
 el(box,'h2',lang==='ID'?'Panduan verifikasi':'Verification guide');
 for(const line of g.lines.slice(1,4)){
 if(line===g.lines[1]){const open=items(task,lang==='EN').filter(x=>x.t!=='C');el(box,'strong',lang==='EN'?'Open items':'Masih perlu diperiksa');el(box,'article',open.map(x=>x.q).join('\n')||'—');continue}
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
 if(name==='Delapan mandat'){el(view,'p','B.1 · Apakah angka yang dilaporkan dapat ditelusuri ke data asal? / Can reported results be traced to source data?');
 mandates.forEach((m,j)=>{
 const code='B.'+(j+1),ids=[...data.tasks,21,23,25,27,29,31].filter(i=>record(i).codes.includes(code));
 if(!match([code,m,...ids.map(i=>record(i).result+' '+record(i).proof+' '+record(i).why)].join(' ')))return;
 const d=el(view,'details');el(d,'summary',code+' · '+(lang==='EN'?['M&E design','Performance','Stakeholders','Knowledge','MIS','Implementation','Handover','Evaluation reporting'][j]:m));
 const review=data.tasks.map(i=>guide(i)?.lines).find(l=>l?.[7]?.startsWith(code+' — '));if(review){el(d,'strong',lang==='EN'?'Desk review':'Kajian dokumen');el(d,'article',review[7].split(' — ')[1]);reference(d,review[8].split(' — ')[1]);}
 for(const i of ids){el(d,'button',cell(i).split('\n')[0]+' · '+goal(i)).onclick=()=>openTask(i);el(d,'article',guide(i)?.lines[4]||'');const x=record(i);el(d,'small',x.p[1]||stages[0]);el(d,'article',[answers(i,x.p[7],lang==='EN'),x.result,x.proof,x.v[2],x.why,x.k?'':x.p[0],...axes.map((a,j)=>x.ready&&x.p[j+5]?a+' · '+x.p[j+5]:'')].filter(Boolean).join('\n'))}
 });return true;
 }
 let count=0;
 for(const i of [...data.tasks,21,23,25,27,29,31]){
 const kick=!data.tasks.includes(i),title=kick?'Kick-off · '+rows[i-1][0]:cell(i).split('\n')[0];
 const parts=unpack(cell(i+(kick?1:5)));const v=kick?[parts[0]]:note(i);if(!kick)v[4]=parts[0];if(parts[7])v[0]=[v[0],answers(i,parts[7],lang==='EN')].filter(Boolean).join('\n');
 if(rating&&(kick||(!v[5]&&!v[6]&&!title.includes('19-2')&&!title.includes('19-1'))))continue;
 if(!agenda&&!rating&&!parts[1]&&!(kick?v:v.slice(0,-1)).some(Boolean))continue;
 if(!match([cell(i),goal(i),...v].join(' ')))continue;
 count++;const a=el(view,'article');
 el(a,'button',title+(kick?'':rows[i-1][0]?' · Selesai':'')).onclick=()=>openTask(i);
 if(rating&&/^19-[12]/.test(title))el(a,'article',guide(i)?.lines[4]||'');
 if(agenda){if(!kick)el(a,'small',guide(i)?.header.split('\n')[1]||'');el(a,'div',goal(i))}
 else {if(parts[1])el(a,'strong',parts[1]);v.forEach((x,k)=>{if(x){el(a,'small',kick?'Hasil klarifikasi':captions[k]);el(a,'div',x)}})}
 }
 if(!count)el(view,'p','Belum ada catatan yang sesuai. Pilih tugas dan isi hasil pertemuan.');
 return true;
}
function menu(j){
 const [title,...names]=groups[j];
 [...nav.children].forEach((b,i)=>{b.className=i===j?'primary':'';b.setAttribute('aria-pressed',String(i===j))});
 $('grid').querySelector('h2').textContent=title;
 tab.replaceChildren();for(const n of names)if(n==='Prioritas harian / Daily priorities'||[brief,requests,memo].includes(n)||data.tables[n]||['Kajian / Desk review','13 desa / Villages','Evaluasi akhir / Final evaluation','Drive','Aide Memoire','Hasil per tugas','Catatan saya','Delapan mandat','Usulan rating','Bahan laporan'].includes(n))tab.add(new Option(n,n));
 $('search').value='';show();
}
function values(){
 const v=inputs.map(e=>e.type==='checkbox'?e.checked:e.value);
 if(extra.length)v[4]=before[4];
 if(extra.length){
 const [a,b,c,d]=extra.map(e=>e.value);
 [a,b,c,d].forEach((x,i)=>{if(x)v[1]+='\n\n['+captions[[2,3,5,6][i]]+']\n'+x});
 }
 phaseInputs.forEach((e,k)=>{if(e.value)v[v.length-1]+='\n\n[TER · '+phaseTitles[k]+']\n'+e.value});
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
 const label=el($('fields'),'label',kick?rows[task+i-1][0]+' / Verification · status, reference, PIC, deadline':['Tugas misi selesai / Mission task completed ','1. Hasil verifikasi / Verification results','2. Bukti / Evidence · ID, link','Tautan foto / Photo links','','5. Rekomendasi / Recommendations · PIC, deadline'][i]);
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
 const box=el($('fields'),'details');el(box,'summary','Usulan saat misi / Proposed M&E ratings');
 const parts=splitNote(cell(task+1));
 for(const j of [3,4]){const l=el(box,'label',captions[j+2]),a=el(l,'textarea');a.value=parts[j];a.oninput=edited;extra.push(a);if(a.value)box.open=true}
 }
 e.oninput=edited;inputs.push(e);if(i===3)for(const url of e.value.split('\n'))link($('fields'),'Lihat foto',url);
 }
 if(!kick){const photoLabel=inputs[3].parentElement;$('fields').append(photoLabel)}
 missionUI(kick);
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
 $('task').style.whiteSpace='pre-wrap';day.value=ids().find(i=>items(i,false).some(x=>x.t!=='C'&&x.t!=='R')&&(record(i).k||!rows[i-1][0]))||8;select();menu(0);count();$('workspace').hidden=false;
 setTimeout(()=>location.replace('staff-login.html?return=ter-2027.html'),Math.max(0,Math.min(2147483647,data.expires-Date.now())));
})().catch(e=>{$('notice').textContent=e.message;$('login').hidden=false});
})();
