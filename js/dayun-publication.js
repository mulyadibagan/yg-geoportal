(()=>{
  const base='https://webgis-api.yayasangambut.org/api/';
  const anchor=document.getElementById('perkembangan-lapangan');
  const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n};
  const section=()=>{const n=el('section');n.className='dy-section';anchor.before(n);return n};
  function preview(row,priv=false){
    const card=el('article');
    card.style.cssText='overflow-wrap:anywhere;border-top:1px solid #d1e3db;padding:14px 0';
    const p=el('p',row.body);p.style.whiteSpace='pre-wrap';
    card.append(el('small',row.date.split('-').reverse().join('/')),el('h3',row.title),p);
    window.DayunRelease.preview(row,card,priv);
    return card;
  }
  let feed;
  function show(items){
    feed?.remove();
    if(!items.length)return;
    feed=section();
    feed.append(el('h2','Kabar lapangan APRIL Dayun'),...items.map(x=>preview(x)));
  }
  const current=()=>window.YG_AUTH?.readStoredSession()?.token;
  const token=current();
  if(!token){
    fetch(base+'dayun-publication',{cache:'no-store'}).then(r=>r.json()).then(d=>show(d.items)).catch(()=>{});
    return;
  }
  const panel=section();
  panel.id='dayun-internal';
  panel.classList.add('notranslate');
  panel.style.overflowWrap='anywhere';
  const status=el('p'), list=el('div');
  status.setAttribute('role','status');
  const btn=(label,fn)=>{
    const b=el('button',label);b.type='button';b.onclick=fn;b.className='dy-btn';
    b.style.cssText='cursor:pointer;margin:4px;white-space:normal';return b;
  };
  const labels={draft:'Draf internal',pending:'Menunggu persetujuan APRIL Group',approved:'Disetujui',published:'Dipublikasikan',withdrawn:'Ditarik'};
  const actions={gold:'Monitoring tersimpan',create:'Dibuat',edit:'Diubah',submit:'Diajukan',revise:'Dikembalikan ke draf',approve:'Persetujuan dicatat',publish:'Dipublikasikan',withdraw:'Ditarik'};
  // Apply activity milestones only inside a verified staff session.
  const grid=document.getElementById('dayun-timeline');
  let reports=[],undo=[];
  function clearMarks(){for(const [cell,copy] of undo)if(cell.isConnected)cell.replaceWith(copy);undo=[]}
  function marks(){
    observer.disconnect();clearMarks();
    if(!grid || current()!==token)return;
    const taken=new Set();
    for(const row of reports){
      if(row.state==='withdrawn')continue;
      const hit=/^\[Kegiatan (\d+\.\d+\.\d+) · (Selesai|Berjalan)\]$/m.exec(row.notes||'');
      if(!hit)continue;
      const key=hit[2]==='Selesai'?'completed':'in_progress';
      const tr=grid.querySelector('[data-dayun-activity="'+hit[1]+'"]')?.closest('tr');
      const month=new Date(row.date+'T00:00:00Z').toLocaleDateString('id-ID',{month:'short',year:'numeric',timeZone:'UTC'});
      const cell=Array.from(tr?.querySelectorAll('td.scheduled')||[]).find(c=>c.firstElementChild?.title.endsWith(month));
      if(!cell || taken.has(cell))continue;
      taken.add(cell);undo.push([cell,cell.cloneNode(true)]);
      const a=el('a',key==='completed'?'✓':'◐');
      a.className='dy-workplan-status-link';a.href='#dayun-internal';
      a.title=hit[2]+' · '+month+' · Internal YG';
      a.setAttribute('aria-label',a.title);
      cell.className='scheduled dy-status-'+key;cell.dataset.progressStatus=key;cell.replaceChildren(a);
    }
    observer.observe(grid,{childList:true});
  }
  const observer=new MutationObserver(marks);
  function closeStaff(){observer.disconnect();clearMarks();reports=[];panel.remove()}
  let busy=false;
  async function sync(data){
    if(busy || current()!==token)return;
    busy=true;status.textContent='Memproses…';
    try{
      const r=await fetch(base+'staff/dayun-publication',{cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        ...(data?{method:'POST',body:JSON.stringify(data)}:{})});
      if(!r.ok)throw Error(({422:'Lampiran tidak valid atau rekap belum tersedia. Periksa GeoJSON dan foto.',413:'Ukuran terlalu besar.',409:'Versi berubah. Muat ulang sebelum melanjutkan.',400:'Periksa tanggal dan kelengkapan kolom.',403:'Tindakan ini memerlukan hak verifikasi.',401:'Silakan login ulang.'})[r.status]||'Layanan laporan belum tersedia.');
      const d=await r.json();
      if(current()!==token)return;
      reports=d.rows;marks();
      show(d.rows.filter(x=>x.state==='published'));
      list.replaceChildren(...d.rows.map(x=>x.title==='Monitoring KUPS Gold'?gold(x,d.director||d.manager):render(x,d.director)));
      status.textContent=data?actions[data.action]+' · '+d.rows.length+' laporan':d.rows.length+' laporan internal dan publik';
    }catch(e){status.textContent=e.message}finally{busy=false}
  }
  function field(form,key,label,val='',type='text',limit=500){
    const l=el('label',label),i=el(type==='long'?'textarea':'input');
    if(type==='long')i.rows=5;else i.type=type;
    i.style.cssText='display:block;width:100%;box-sizing:border-box;font:inherit;padding:9px;margin:5px 0 12px;border:1px solid #abc7bd;border-radius:8px';
    i.name=key;i.value=val;i.maxLength=limit;i.required=key!=='notes';l.append(i);form.append(l);
  }
  function editor(box,x={},approval=false){
    if(panel.querySelector('form')){status.textContent='Selesaikan atau batalkan formulir yang terbuka.';return;}
    const f=el('form');
    if(approval){
      field(f,'approvedOn','Tanggal persetujuan APRIL Group','','date');
      field(f,'reference','Referensi bukti (nomor surat atau subjek dan pengirim email)');
    }else{
      field(f,'date','Tanggal kegiatan',x.date,'date');
      field(f,'title','Judul untuk publik',x.title,'text',160);
      field(f,'body','Naskah untuk publik',x.body,'long',10000);
      field(f,'notes','Catatan internal · tidak ditampilkan ke publik',x.notes,'long',10000);
    }
    const collect=approval?null:window.DayunRelease.editor(f,x);
    const save=el('button',approval?'Catat persetujuan APRIL Group':'Simpan draf internal');save.className='dy-btn';
    f.append(save,btn('Batal',()=>f.remove()));
    f.onsubmit=async e=>{
      e.preventDefault();
      if(approval&&!confirm('Saya telah memeriksa bukti persetujuan APRIL Group untuk naskah, foto, peta dan seluruh data ini. Lanjutkan?'))return;
      save.disabled=true;try{const media=collect?await collect():undefined;await sync({media,...Object.fromEntries(new FormData(f)),id:x.id,version:x.version,action:approval?'approve':x.id?'edit':'create',confirmed:approval});}catch(err){status.textContent=err.message}finally{save.disabled=false;status.scrollIntoView({block:"nearest"})}
    };
    box.prepend(f);f.querySelector('input').focus();
  }
  function gold(row,canReview){
    const box=el('details'),summary=el('summary','Monitoring KUPS Gold'),cards=el('div'),counts=el('p');
    box.id='dayun-gold';box.open=true;
    summary.style.cssText='cursor:pointer;font-size:1.3rem;font-weight:700;padding:16px 0';
    const [source,...lines]=row.notes.trim().split('\n');
    const stages={work:'Tugas Fasdes',review:'Menunggu verifikasi',done:'Terverifikasi',return:'Perlu perbaikan',keep:'Pemantauan'};
    const filter=el('select'),month=el('input');
    month.type='month';month.setAttribute('aria-label','Riwayat bulan');
    filter.setAttribute('aria-label','Filter tugas');
    for(const [k,v] of Object.entries({all:'Semua indikator',...stages,late:'Lewat tenggat'}))filter.add(new Option(v,k));
    box.append(summary,el('small',source),counts,filter,el('span','  Riwayat bulan '),month,cards);
    const matches=[/anggota|hkm/i,/rkps|rkt/i,/anggota/i,/profil/i,/produk/i,/pasar/i,/kemitraan/i,/kunjungan/i,/panen/i,/alat/i,/penjualan/i,/promosi/i,/tugas|gotong/i,/kas\b|penjualan/i,/register|kebun/i];
    function draw(){
      cards.replaceChildren();
      const today=new Date(Date.now()+25200000).toISOString().slice(0,10);
      let verified=0,waiting=0,available=0,open=0;
      for(const line of lines){
        const [num,title,initial,task]=line.split(' | '),point=Number(num);
        const history=(row.gold||[]).filter(h=>h.point===point&&(!month.value||new Date(Date.parse(h.at)+25200000).toISOString().startsWith(month.value)));
        const last=history[0]||{},state=last.state||(initial==='Tersedia'?'keep':'work');
        const late=last.due&&last.due<today&&state!=='done';
        if(initial==='Tersedia')available++;
        if(month.value&&!history.length)continue;
        if(state==='done')verified++;
        if(state==='review')waiting++;
        if(state==='work'||state==='return')open++;
        if(filter.value!=='all'&&filter.value!==state&&!(filter.value==='late'&&late))continue;
        const card=el('details'),head=el('summary',num+'. '+title+' · '+stages[state]+(last.due?' · '+last.due:'')+(late?' · Terlambat':''));
        head.style.cssText='cursor:pointer;font-weight:650;padding:13px 0;color:'+(late?'#96391e':'#135846');
        card.style.cssText='border-top:1px solid #cdded9;padding:5px 0';
        card.append(head,el('small','Status awal · '+initial),el('p',task));
        const link=el('a','Buka sumber WebGIS');
        link.href=({3:'#verifikasi-anggota-dayun-20261127',8:'#bp2sdm-dayun-20261007',9:'dayun-panen.html',11:'dayun-panen.html',13:'#perkembangan-lapangan',14:'dayun-cba.html',15:'dayun-map.html'})[point]||'dayun-dokumen.html';
        card.append(link);
        const refs=reports.filter(r=>r!==row&&matches[point-1]?.test(r.title));
        for(const r of refs)card.append(btn('Lihat · '+r.title,()=>{const target=list.children[reports.indexOf(r)];target.open=true;target.scrollIntoView()}));
        for(const h of history){
          card.append(el('p',new Date(h.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB · '+h.role+' · '+stages[h.state]+' — '+h.note+' '+h.ref+' '+h.gps));
          if(h.file)card.append(btn('Unduh '+h.name,async()=>{
            if(current()!==token)return;
            try{
              const r=await fetch(base+'staff/dayun-publication?goldFile='+h.file,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
              if(!r.ok||current()!==token)throw Error();
              const a=el('a');a.href=URL.createObjectURL(await r.blob());a.download=h.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
            }catch{status.textContent='Bukti tidak dapat diunduh.'}
          }));
        }
        if(!month.value&&(state!=='done'||canReview))card.append(btn('Catat tindak lanjut',()=>{
          if(box.querySelector('form'))return box.querySelector('form').scrollIntoView();
          const f=el('form'),select=el('select'),upload=el('input'),msg=el('p');
          select.setAttribute('aria-label','Status tindak lanjut');
          for(const k of canReview&&state==='review'?['done','return']:['work','review'])select.add(new Option(stages[k],k));
          f.append(select);
          field(f,'note','Catatan pendampingan atau hasil pemeriksaan','','long',1500);
          field(f,'ref','Referensi bukti atau tautan laporan',last.ref,'text',600);
          field(f,'due','Tenggat yang disepakati',last.due,'date');
          field(f,'gps','Lokasi saat ini (opsional)',last.gps);
          for(const k of ['ref','due','gps'])f.elements[k].required=false;
          f.elements.gps.readOnly=true;
          upload.type='file';upload.accept='.pdf,.jpg,.jpeg,.png';
          upload.style.maxWidth='100%';
          upload.onchange=()=>{if(upload.files.length){f.elements.gps.value='';msg.textContent='Untuk foto lapangan, pilih Ambil GPS di lokasi pengambilan.'}};
          const save=el('button','Simpan internal');save.className='dy-btn';
          f.append(btn('Ambil GPS',()=>navigator.geolocation.getCurrentPosition(p=>{f.elements.gps.value=p.coords.latitude+', '+p.coords.longitude+' ±'+Math.round(p.coords.accuracy)+' m';msg.textContent='Lokasi diperoleh.'},()=>msg.textContent='Lokasi tidak tersedia.')) ,el('p','Bukti baru · PDF, JPG atau PNG maksimal 4 MB. Gunakan referensi untuk bukti yang sudah ada.'),upload,msg,save,btn('Batal',()=>f.remove()));
          f.onsubmit=async e=>{
            e.preventDefault();const file=upload.files[0];
            if(file?.size>4000000){msg.textContent='Ukuran melebihi 4 MB.';return}
            if(select.value==='review'&&!file&&!last.file&&!f.elements.ref.value.trim()){msg.textContent='Lengkapi referensi atau lampiran.';return}
            save.disabled=true;
            try{
              const data={action:'gold',id:row.id,version:row.version,point,state:select.value,...Object.fromEntries(new FormData(f))};
              if(file){
                data.name=file.name.replace(/[^\w .()-]/g,'_');
                data.upload=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(file)});
              }
              await sync(data);msg.textContent=status.textContent;
            }finally{save.disabled=false}
          };
          card.append(f);
        }));
        cards.append(card);
      }
      counts.textContent='Awal · '+available+'/'+lines.length+' tersedia. '+(month.value?'Pembaruan bulan terpilih':'Saat ini')+' · '+open+' tugas Fasdes · '+waiting+' menunggu verifikasi · '+verified+' terverifikasi ulang';
      if(!cards.children.length)cards.append(el('p','Tidak ada hasil untuk pilihan ini.'));
    }
    filter.onchange=month.onchange=draw;draw();return box;
  }
  function render(x,director){
    const box=el('details'), line=el('summary',labels[x.state]+' · '+x.date+' · '+x.title);
    line.style.cssText='cursor:pointer;padding:14px 0;font-weight:600';
    box.append(line,el('strong','Pratinjau publik'),preview(x,true),el('p','Catatan internal · '+(x.notes||'—')));
    const add=(action,label,q)=>box.append(btn(label,()=>{if(confirm(q))sync({action,id:x.id,version:x.version})}));
    if(x.state==='draft'){
      box.append(btn('Edit',()=>editor(box,x)));
      add('submit','Tandai sudah diajukan','Naskah sudah dikirim ke APRIL Group secara terpisah?');
    }
    if(['pending','approved'].includes(x.state))add('revise','Revisi','Kembalikan ke draf dan batalkan persetujuan sebelumnya?');
    if(director && x.state==='pending')box.append(btn('Catat persetujuan',()=>editor(box,x,true)));
    if(director && x.state==='approved')add('publish','Post Publik','Tampilkan laporan dan seluruh lampirannya di halaman publik?');
    if(director && x.state==='published')add('withdraw','Tarik publikasi','Tarik laporan ini dari halaman publik?');
    const history=el('details');history.append(el('summary','Riwayat'));
    for(const h of x.history)history.append(el('p',[new Date(h.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB',h.role,actions[h.action],h.approval?.date,h.approval?.reference].filter(Boolean).join(' · ')));
    box.append(history);return box;
  }
  panel.append(el('h2','Laporan internal APRIL Dayun'),el('p','Simpan laporan di sini. Pengajuan ke APRIL Group dilakukan terpisah.'),btn('Tambah laporan',()=>editor(list)),btn('Muat ulang',()=>sync()),status,list);
  const guard=setInterval(()=>{if(current()!==token){closeStaff();clearInterval(guard)}},1000);
  window.addEventListener('pagehide',closeStaff);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  sync();
})();