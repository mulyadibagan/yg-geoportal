(function(){'use strict';
const $=id=>document.getElementById(id),G='dayun-rimba-sejahtera',BASE='https://staff.yayasangambut.org/api/kups',KEY='ygEditorSessionV1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>'Rp'+Number(n||0).toLocaleString('id-ID'),num=n=>Number(n||0).toLocaleString('id-ID');
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
let session=null,report=null,harvest=[],busy=false,serial=0,paying=null;
function auth(){for(const storage of [localStorage,sessionStorage]){try{const s=JSON.parse(storage.getItem(KEY)||'null');if(s?.token?.startsWith('yg-google-')&&Number(s.expiresAt)>Date.now())return s;}catch{}}return null;}
function lock(message='Masuk sebagai pengurus KUPS untuk melihat penjualan dan pembayaran.'){++serial;session=null;report=null;$('hs-private').hidden=true;$('hs-gate').hidden=false;$('hs-gate-status').textContent=message;for(const id of ['hs-kpis','hs-rows','hs-stock','hs-payments','hs-legacy'])$(id).replaceChildren();$('hs-sale-form').reset();$('hs-payment-form').reset();clearProof();$('hs-proof').close();}
function status(message){$('hs-status').textContent=message;}
async function api(path,body,binary=false){const current=auth();if(!current||current.token!==session?.token){lock('Sesi berakhir. Masuk kembali.');throw Error('Sesi berakhir.');}const response=await fetch(BASE+path+(path.includes('?')?'&':'?')+'group='+G,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(25000)});if(binary&&response.ok)return response.blob();const data=await response.json();if(response.status===401)lock('Sesi berakhir. Masuk kembali.');if(!response.ok)throw Error(data.error||'Permintaan gagal.');return data;}
async function idFor(ref){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(G+':'+ref))),h=Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
const ref=(prefix,value)=>{const v=String(value).trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9._/-]{2,79}$/.test(v))throw Error('Nomor nota/bukti minimal 3 karakter; gunakan huruf, angka, titik, garis miring atau tanda hubung.');return prefix+v;};
const active=d=>!d.deleted_at;
const sales=()=>report.documents.filter(d=>active(d)&&d.kind==='income'&&d.category==='Penjualan nanas');
const nota=d=>d.source_ref?.startsWith('DAYUN-SALE:')?d.source_ref.slice(11):(d.source_ref||d.id.slice(0,8));
const batchLabel=d=>d.activity?.startsWith('DAYUN-HARVEST:')?d.activity.slice(14):(d.product||'Nota lama · panen belum ditautkan');
const evidenceButton=id=>id?'<button type="button" data-evidence="'+esc(id)+'">Bukti / kuitansi</button>':'Belum ada bukti';
function selected(d){return (!$('hp-from').value||d.date>=$('hp-from').value)&&(!$('hp-to').value||d.date<=$('hp-to').value)&&(!$('hp-plot').value||d.object_id===$('hp-plot').value)&&(!$('hp-block').value||String(d.object_id||'').startsWith('DAYUN-GT-'+$('hp-block').value+'-'));}
function payments(d){return report.rows.filter(t=>active(t)&&t.document_id===d.id);}
function remaining(d){return d.total_amount-payments(d).reduce((n,t)=>n+t.amount,0);}
function table(headers,rows){return '<table><thead><tr>'+headers.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">Belum ada catatan sesuai filter.</td></tr>')+'</tbody></table>';}
function batches(){const current=$('hs-batch').value,options=[...new Set(harvest.filter(h=>h.exact).map(h=>h.date))].sort().reverse();$('hs-batch').innerHTML='<option value="">Pilih tanggal panen</option>'+options.map(d=>'<option>'+esc(d)+'</option>').join('');if(options.includes(current))$('hs-batch').value=current;plots();}
function plots(){const old=$('hs-plot').value,dates=harvest.filter(h=>h.exact&&h.date===$('hs-batch').value);$('hs-plot').innerHTML='<option value="">Gabungan gawangan pada tanggal ini</option>'+dates.map(h=>'<option value="'+esc(h.objectId)+'">'+esc(h.short)+'</option>').join('');if(dates.some(d=>d.objectId===old))$('hs-plot').value=old;}
let proofUrl=null,proofSerial=0;
function clearProof(){++proofSerial;$('hs-proof-content').replaceChildren();if(proofUrl)URL.revokeObjectURL(proofUrl);proofUrl=null;}
async function showProof(id){clearProof();const seq=proofSerial;$('hs-proof-status').textContent='Memuat bukti dari KUPS…';$('hs-proof').showModal();try{const blob=await api('/evidence/'+id,undefined,true);if(seq!==proofSerial)return;const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer()),text=new TextDecoder().decode(bytes),type=text.startsWith('%PDF-')?'application/pdf':bytes[0]===255&&bytes[1]===216?'image/jpeg':bytes[0]===137&&text.slice(1,4)==='PNG'?'image/png':text.startsWith('RIFF')&&text.slice(8,12)==='WEBP'?'image/webp':'';if(!type)throw Error('Format bukti tidak dapat ditampilkan.');proofUrl=URL.createObjectURL(new Blob([blob],{type}));const el=document.createElement(type==='application/pdf'?'iframe':'img');el.src=proofUrl;el.setAttribute(type==='application/pdf'?'title':'alt','Bukti transaksi KUPS');el.style.cssText='display:block;max-width:100%;width:100%;height:65vh;object-fit:contain;border:0';$('hs-proof-content').replaceChildren(el);$('hs-proof-status').textContent='Bukti asli dari transaksi KUPS; tidak disalin menjadi transaksi baru.';}catch(e){$('hs-proof-status').textContent=e.message;}}
$('hs-proof-close').onclick=()=>$('hs-proof').close();$('hs-proof').addEventListener('close',clearProof);
function render(){if(!report)return;const documents=sales().filter(selected),sold=documents.reduce((n,d)=>n+(Number(d.quantity)||0),0),value=documents.reduce((n,d)=>n+d.total_amount,0),paid=documents.reduce((n,d)=>n+payments(d).reduce((a,t)=>a+t.amount,0),0);
 $('hs-kpis').innerHTML=[['Buah pada nota terinci',num(sold)+' buah'],['Nilai nota tercatat',fmt(value)],['Pembayaran diterima',fmt(paid)],['Sisa piutang',fmt(value-paid)]].map(([a,b])=>'<div>'+esc(a)+'<strong>'+esc(b)+'</strong></div>').join('');
 $('hs-rows').innerHTML=table(['Tanggal / nota','Panen / mutu','Pembeli / asal','Buah','Harga','Nilai','Diterima','Piutang',''],documents.map(d=>[esc(d.date)+'<br>'+esc(nota(d)),esc(batchLabel(d)),esc(d.counterparty)+'<br>'+esc(d.object_id||'Gabungan gawangan'),d.quantity==null?'Belum dirinci':num(d.quantity),d.unit_price==null?'—':fmt(d.unit_price),fmt(d.total_amount),fmt(d.total_amount-remaining(d)),fmt(remaining(d)),remaining(d)>0&&['admin','treasurer'].includes(report.access)?'<button type="button" data-pay="'+esc(d.id)+'">Terima pembayaran</button>':'Lunas / baca saja']));
 $('hs-rows').querySelectorAll('[data-pay]').forEach(b=>b.onclick=()=>openPayment(b.dataset.pay));
 const ids=new Set(documents.map(d=>d.id)),tx=report.rows.filter(t=>active(t)&&ids.has(t.document_id));
 $('hs-payments').innerHTML=table(['Tanggal pembayaran','Nomor bukti','Uang diterima','Akun','Bukti / kuitansi'],tx.map(t=>[esc(t.date),esc(t.source_ref),fmt(t.amount),t.account==='bank'?'Rekening kelompok':t.account==='cash'?'Kas tunai':'Belum dipetakan',evidenceButton(t.evidence_id)]));
 const legacy=report.rows.filter(t=>active(t)&&t.kind==='income'&&t.category==='Penjualan nanas'&&!sales().some(d=>d.id===t.document_id)&&selected(t));
 $('hs-legacy').innerHTML=table(['Tanggal','Penjualan lama / belum ditautkan','Pihak','Diterima','Bukti / kuitansi'],legacy.map(t=>[esc(t.date),esc(t.description),esc(t.counterparty),fmt(t.amount),evidenceButton(t.evidence_id)]));
 const dates=[...new Set(harvest.filter(h=>h.exact).map(h=>h.date))].sort().reverse();
 $('hs-stock').innerHTML=table(['Tanggal panen','Bagus','Rijek','Konsumsi / terjual historis','Terjual lewat rekap baru','Sisa terhitung'],dates.map(date=>{const h=harvest.filter(h=>h.exact&&h.date===date),good=h.reduce((n,r)=>n+r.good,0),reject=h.some(r=>r.reject===null)?null:h.reduce((n,r)=>n+r.reject,0),historical=date==='2026-10-27'?211:0,newSold=sales().filter(d=>String(d.activity||'').startsWith('DAYUN-HARVEST:'+date+':')).reduce((n,d)=>n+(Number(d.quantity)||0),0);return [esc(date),num(good),reject===null?'Belum lengkap':num(reject),historical?'209 terjual + 2 konsumsi':'Belum dicatat',num(newSold),reject===null?'Belum lengkap':num(good+reject-historical-newSold)+' buah'];}));
 document.querySelectorAll('#hs-section [data-evidence]').forEach(b=>b.onclick=()=>showProof(b.dataset.evidence));
 $('hs-sale-form').hidden=!['admin','treasurer'].includes(report.access);$('hs-export').disabled=false;
}
async function refresh(){const seq=++serial;status('Memuat pembukuan KUPS…');try{const groups=await api('/groups');if(seq!==serial)return;const group=groups.groups.find(g=>g.id===G);if(!group)throw Error('Akun belum memiliki akses KUPS Dayun.');const next=await api('/report');if(seq!==serial)return;report={...next,access:group.access};$('hs-gate').hidden=true;$('hs-private').hidden=false;render();status('Pembukuan terbaru dimuat dari server.');}catch(e){if(seq===serial)lock(e.message);}}
async function start(){session=auth();if(!session){lock();return;}await refresh();}
async function submit(form,fn){if(busy)return;busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{await fn();await refresh();}catch(e){status(e.message+' Jika koneksi terputus, gunakan nomor nota/bukti yang sama untuk mencoba kembali.');}finally{busy=false;buttons.forEach(b=>b.disabled=false);}}
function saleTotal(){const f=$('hs-sale-form');$('hs-total').textContent=fmt(Number(f.quantity.value)*Number(f.price.value));}
function openPayment(id){paying=sales().find(d=>d.id===id);if(!paying)return;const f=$('hs-payment-form');f.reset();f.date.value=today();f.amount.max=remaining(paying);f.amount.value=remaining(paying);$('hs-payment-title').textContent='Terima pembayaran · '+paying.counterparty+' · '+nota(paying);$('hs-payment').hidden=false;f.date.focus();}
window.addEventListener('dayun-harvest-ready',e=>{harvest=e.detail.rows;showMonthly();batches();render();});
document.addEventListener('change',e=>{if(e.target.closest('.hp-filters'))render();});
document.addEventListener('click',e=>{if(e.target.closest('[data-range],#hp-reset,[data-month]'))setTimeout(render,0);});
$('hs-batch').onchange=plots;$('hs-sale-form').addEventListener('input',saleTotal);
$('hs-sale-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;submit(f,async()=>{const source=ref('DAYUN-SALE:',f.reference.value),date=f.date.value,batch=f.batch.value,grade=f.grade.value,quantity=Number(f.quantity.value),price=Number(f.price.value),object_id=f.plot.value;if(!batch||batch>date)throw Error('Tanggal jual harus sama atau setelah tanggal panen.');if(!Number.isSafeInteger(quantity)||quantity<=0||!Number.isSafeInteger(price)||price<=0)throw Error('Isi jumlah buah dan harga rupiah bulat yang positif.');if(sales().some(d=>d.source_ref===source))throw Error('Nota ini sudah tercatat. Gunakan tombol Terima pembayaran pada penjualan tersebut.');if(batch==='2026-10-27'&&grade==='bagus')throw Error('211 buah bagus panen 27 Oktober sudah tercatat historis: 209 dijual dan 2 dikonsumsi. Jangan catat ulang.');const id=await idFor(source);await api('/documents',{request_id:id,date,kind:'income',category:'Penjualan nanas',description:'Penjualan nanas '+grade+' panen '+batch+' · nota '+f.reference.value.trim(),total_amount:quantity*price,amount:0,counterparty:f.buyer.value.trim(),quantity,unit:'buah',unit_price:price,product:'Nanas '+grade,activity:'DAYUN-HARVEST:'+batch+':'+grade,object_id,source_ref:source});f.reset();f.date.value=today();batches();saleTotal();});};
$('hs-payment-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;submit(f,async()=>{if(!paying)throw Error('Pilih penjualan terlebih dahulu.');const source=ref('DAYUN-PAY:',f.reference.value);await api('/documents/'+paying.id+'/payment',{request_id:await idFor(source),date:f.date.value,amount:Number(f.amount.value),account:f.account.value,source_ref:source,evidence_id:''});$('hs-payment').hidden=true;paying=null;});};
$('hs-payment-close').onclick=()=>{$('hs-payment').hidden=true;paying=null;};$('hs-refresh').onclick=()=>{if(!busy)start();};
$('hs-login').onclick=()=>sessionStorage.setItem('ygKupsReturn','dayun-panen.html');
$('hs-export').onclick=()=>{const rows=[['Tanggal jual','Nota','Panen / mutu','Pembeli','Gawangan','Buah','Harga satuan','Nilai','Diterima','Piutang'],...sales().filter(selected).map(d=>[d.date,d.source_ref,d.activity,d.counterparty,d.object_id,d.quantity,d.unit_price,d.total_amount,d.total_amount-remaining(d),remaining(d)])],csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+@-]/,"'")+'"').join(';')).join('\r\n'),a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='penjualan-nanas-kups.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('storage',e=>{if(e.key===KEY)start();});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&!auth())lock();});

/* Internal monthly harvest reconciliation. Never add monthly figures to sale batches. */
function monthlyHarvest(records, reports){
 const ledger=new Map(), disputed=new Set();
 for(const r of records){
  const k=r.date.slice(0,7);
  if(!r.exact||k<'2026-10')continue;
  const v=ledger.get(k)||[0,0,0,'Register'];
  v[0]+=r.good+(r.reject||0);v[1]+=r.good;v[2]+=r.reject||0;
  if(r.reject===null)v[3]='Afkir belum lengkap';
  ledger.set(k,v);
 }
 const summaries=new Map();
 for(const doc of reports){
  const match=/\[CBA-PANEN (\d{4}-(?:0[1-9]|1[0-2])) bruto=(\d+) baik=(\d+) afkir=(\d+) terjual=(?:\d+|\?)(?: sementara=(\d+))?\]/.exec(doc.notes||'');
  if(!match||doc.state==='withdrawn'||match[1]<'2026-10')continue;
  const [,k,a,b,c,d]=match,values=[+a,+b,+c,d?'Selisih rincian '+Number(d)+' buah':k==='2026-11'?'Afkir 3 dan 12 Nov belum lengkap':'Rekap internal'];
  if(+a!==+b + +c||!Number.isSafeInteger(+a)){disputed.add(k);continue}
  const prev=summaries.get(k)||ledger.get(k);
  if(prev&&values.slice(0,3).some((x,i)=>x!==prev[i]))disputed.add(k);
  summaries.set(k,values);
 }
 if(!summaries.size)return [];
 for(const [k,v] of summaries)if(!ledger.has(k))ledger.set(k,v);
 for(const k of disputed)ledger.set(k,[null,null,null,'Perlu verifikasi']);
 return [...ledger].sort(([a],[b])=>a.localeCompare(b));
}
let monthlyRequest=0;
function clearMonthly(){
 ++monthlyRequest;
 $('internal-monthly-harvest')?.remove();
}
async function showMonthly(){
 clearMonthly();
 const user=auth(),request=monthlyRequest;
 if(!user||!harvest.length||document.hidden)return;
 try{
 const res=await fetch('https://webgis-api.yayasangambut.org/api/staff/dayun-publication',{cache:'no-store',headers:{Authorization:'Bearer '+user.token}});
 if(!res.ok)return;
 const data=monthlyHarvest(harvest,(await res.json()).rows);
 if(!data.length||request!==monthlyRequest||auth()?.token!==user.token||document.hidden)return;
 const box=document.createElement('section');box.id='internal-monthly-harvest';box.className='hp-card';box.style.overflowX='auto';
 function add(parent,tag,value){const e=document.createElement(tag);e.textContent=value;parent.append(e);return e}
 add(box,'h2','Panen nanas · rekap internal APRIL Dayun');
 add(box,'p','Rekap seluruh kebun sejak Oktober 2026. Angka sementara mengikuti catatan lapangan. Filter dan unduhan di bawah hanya mencakup register per gawangan.');
 const table=add(box,'table','');table.style.width='100%';
 const head=add(table,'tr','');
 for(const h of ['Periode','Dipetik','Lolos sortasi','Afkir tercatat','Sumber / status'])add(head,'th',h);
 const sum=[0,0,0];
 function row(label,v){
 const tr=add(table,'tr','');add(tr,'th',label);
 for(const x of v.slice(0,3)){const td=add(tr,'td',x===null?'—':x.toLocaleString('id-ID'));td.style.textAlign='right'}
 add(tr,'td',v[3]);
 }
 for(const [k,v] of data){
 row((k==='2026-12'&&v[3].startsWith('Selisih')?'2–21 ':'')+new Date(k+'-01T12:00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'}),v);
 for(let i=0;i<3;i++)sum[i]+=v[i];
 }
 if(sum[0]&&data.every(([,v])=>v[0]!==null))row('Total',[...sum,(100*sum[1]/sum[0]).toLocaleString('id-ID',{maximumFractionDigits:1})+'% lolos sortasi']);
 const link=add(box,'a','Rincian periode dan sumber data →');link.href='dayun.html#dayun-internal';
 $('hp-view').closest('section').before(box);
 }catch{if(request===monthlyRequest)clearMonthly()}
}
window.addEventListener('storage',showMonthly);
window.addEventListener('pagehide',clearMonthly);
window.addEventListener('pageshow',showMonthly);
document.addEventListener('visibilitychange',showMonthly);
setInterval(()=>{if($('internal-monthly-harvest')&&(!auth()||auth().token!==session?.token))clearMonthly()},2000);

$('hs-sale-form').date.value=today();start();
})();
