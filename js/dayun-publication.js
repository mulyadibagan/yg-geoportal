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
  const actions={create:'Dibuat',edit:'Diubah',submit:'Diajukan',revise:'Dikembalikan ke draf',approve:'Persetujuan dicatat',publish:'Dipublikasikan',withdraw:'Ditarik'};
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
      if(!r.ok)throw Error(({422:'Lampiran tidak valid atau rekap belum tersedia. Periksa GeoJSON dan foto.',413:'Ukuran terlalu besar.',409:'Versi berubah. Muat ulang sebelum melanjutkan.',400:'Periksa tanggal dan kelengkapan kolom.',403:'Khusus Direktur.',401:'Silakan login ulang.'})[r.status]||'Layanan laporan belum tersedia.');
      const d=await r.json();
      if(current()!==token)return;
      reports=d.rows;marks();
      show(d.rows.filter(x=>x.state==='published'));
      list.replaceChildren(...d.rows.map(x=>render(x,d.director)));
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