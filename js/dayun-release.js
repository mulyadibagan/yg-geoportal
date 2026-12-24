(()=>{
 const base='https://webgis-api.yayasangambut.org/api/';
 const token=()=>window.YG_AUTH?.readStoredSession()?.token;
 const el=(tag,t='')=>{const n=document.createElement(tag);n.textContent=t;return n};
 const labels={nanas:'Nanas (batang)',mpts:'MPTS (pohon)',horti:'Hortikultura (tanaman)',panen:'Panen nanas (buah)',luas:'Luas (ha)',gawangan:'Gawangan'};
 const css=el('style','.dy-release{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}.dy-release>*{flex:1 1 145px;min-width:0;padding:10px;border-radius:10px;background:#eff7f2;color:#164b39}.dy-release input{display:block;max-width:100%;width:100%;box-sizing:border-box;padding:7px}.dy-release b{display:block;font-size:20px}.dy-release img{width:100%;height:auto;object-fit:contain;max-height:330px}.dy-bulletin{margin:14px auto;padding:14px;background:white;color:#153932;border:1px solid #ccdcd3;border-radius:14px;max-width:1100px;overflow-wrap:anywhere}.dy-bulletin summary{cursor:pointer;font-weight:700}');
 document.head.append(css);
 async function read(row,part='',priv=false){
   if(!row.bundle)return {photos:[],geo:null};
   const t=priv&&token();
   const r=await fetch(base+(priv?'staff/':'')+'dayun-publication?bundle='+encodeURIComponent(row.bundle)+'&part='+part,{cache:'no-store',headers:t?{Authorization:'Bearer '+t}:{}});
   if(!r.ok||priv&&(!t||token()!==t))throw Error('Lampiran tidak tersedia. Muat ulang halaman.');
   return r.json();
 }
 function stats(row,card){
   const grid=el('div');grid.className='dy-release';
   for(const [k,v] of Object.entries(row.metrics||{})){
     const item=el('div',labels[k]);item.append(el('b',v.toLocaleString('id-ID',{maximumFractionDigits:6})));grid.append(item);
   }
   if(grid.childElementCount)card.append(grid);
 }
 function plot(card,geo){
   if(!geo||!window.L)return;
   const n=el('div');n.style.cssText='height:260px;position:relative;isolation:isolate';card.append(n);
   const map=L.map(n,{scrollWheelZoom:false,attributionControl:false});
   const layer=L.geoJSON(geo,{style:{color:'#047857',fillOpacity:.35}}).addTo(map);
   const fit=()=>{if(n.clientWidth&&layer.getBounds().isValid())map.invalidateSize().fitBounds(layer.getBounds(),{padding:[12,12],maxZoom:19})};
   new ResizeObserver(fit).observe(n);fit();
 }
 function preview(row,card,priv){
   stats(row,card);
   if(!row.photoCount&&!row.polygons&&!row.capture)return;
   const box=el('details'),title=el('summary',[row.photoCount&&row.photoCount+' foto',row.polygons&&row.polygons+' polygon',row.capture&&'Rekap tanaman dan peta'].filter(Boolean).join(' · '));
   box.append(title);card.append(box);
   box.ontoggle=async()=>{
     if(!box.open||box.childElementCount>1)return;
     const msg=el('p','Memuat…');box.append(msg);
     try{
       const media=await read(row,'',priv);
       const gallery=el('div');gallery.className='dy-release';
       for(const src of media.photos){const img=el('img');img.src=src;img.alt=row.title;gallery.append(img)}
       box.append(gallery);plot(box,media.geo);
       if(media.geo&&!window.L)box.append(el('p','Lihat polygon pada peta APRIL Dayun.'));
       if(row.capture)for(const i of ['0','1']){
         const data=await read(row,i,priv);
         const detail=el('details');detail.append(el('summary',(i==='0'?'Rekap':'Peta')+' · '+data.checkedAt+' · data lengkap'));
         const pre=el('pre',JSON.stringify(data,null,2));pre.style.cssText='max-height:280px;overflow:auto';detail.append(pre);box.append(detail);
         if(i==='1')plot(box,data);
       }
       msg.remove();
     }catch(e){msg.textContent=e.message}
   };
 }
 async function photo(file){
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20000000)throw Error('Gunakan JPG, PNG atau WebP hingga 20 MB.');
   const img=await createImageBitmap(file),canvas=el('canvas'),scale=Math.min(1,1440/Math.max(img.width,img.height));
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
   return canvas.toDataURL('image/jpeg',.8);
 }
 function editor(f,row){
   f.append(el('strong','Capaian per tanggal laporan · kosongkan yang tidak diperbarui'));
   const grid=el('div');grid.className='dy-release';f.append(grid);
   function input(label,type){
     const l=el('label',label),i=el('input');i.type=type;l.append(i);grid.append(l);return i;
   }
   const fields={};
   for(const [k,label] of Object.entries(labels)){
     const i=fields[k]=input(label,'number');i.min=0;i.step=k==='luas'?'any':1;i.value=row.metrics?.[k]??'';
   }
   const photos=input('Ganti foto · maksimal 6','file');photos.accept='image/jpeg,image/png,image/webp';photos.multiple=true;
   const geo=input('Ganti polygon · GeoJSON WGS84','file');geo.accept='.geojson,.json';
   const clearPhotos=input('Hapus foto lama','checkbox'),clearGeo=input('Hapus polygon lama','checkbox');
   const capture=input('Sertakan rekap dan peta tanaman terkini dari server','checkbox');
   const remove=row.capture&&input('Lepas rekap dan peta tersimpan','checkbox');
   f.append(el('p','Foto dikompresi tanpa metadata. Atribut GeoJSON tidak disertakan. Periksa seluruh lampiran dan data sebelum mengajukan.'));
   return async()=>{
     if(photos.files.length>6||geo.files[0]?.size>1500000)throw Error('Maksimal 6 foto dan 1,5 MB GeoJSON.');
     const old=await read(row,'',true),images=[];
     for(const file of photos.files)images.push(await photo(file));
     const metrics={};
     for(const [k,i] of Object.entries(fields))if(i.value!=='')metrics[k]=Number(i.value);
     return {metrics,photos:images.length?images:clearPhotos.checked?[]:old.photos,geo:geo.files.length?JSON.parse(await geo.files[0].text()):clearGeo.checked?null:old.geo,capture:capture.checked?true:remove?.checked?false:'keep'};
   };
 }
 let mapContext,items=[];
 function layers(){
   if(!mapContext)return;
   const {map,control}=mapContext;
   for(const row of items.filter(x=>x.polygons))read(row).then(({geo})=>{
     const layer=L.geoJSON(geo,{style:{color:'#b45309',weight:3}}).addTo(map);
     layer.bindPopup(el('span',row.title+' · '+row.date));control.addOverlay(layer,'APRIL Dayun · '+row.date);
   }).catch(()=>{});
 }
 window.DayunRelease={editor,preview,mount(map,control){mapContext={map,control};layers()}};
 if(document.getElementById('perkembangan-lapangan'))return;
 if(token()){
   const link=el('a','Laporan internal APRIL Dayun →');link.href='dayun.html#dayun-internal';link.className='dy-bulletin';link.style.display='block';
   document.querySelector('main')?.before(link);
 }
 fetch(base+'dayun-publication',{cache:'no-store'}).then(r=>r.json()).then(d=>{
   items=d.items;layers();
   if(!items.length)return;
   const box=el('details');box.className='dy-bulletin';
   box.append(el('summary','APRIL Dayun · pembaruan yang dipublikasikan ('+items.length+')'));
   for(const row of items){
     const a=el('article');a.append(el('h3',row.date+' · '+row.title),el('p',row.body));preview(row,a,false);box.append(a);
   }
   const link=el('a','Buka laporan APRIL Dayun');link.href='dayun.html#perkembangan-lapangan';box.append(link);
   document.querySelector('main')?.before(box);
 }).catch(()=>{});
})();