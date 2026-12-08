(function(){
  'use strict';
  var all=(window.YG_ARAMCO_PHOTO_TIMELINE||[]).slice();
  var requestedObjectId=new URLSearchParams(window.location.search).get('objectId');
  var $=function(id){return document.getElementById(id)};
  var vf=$('village-filter'),pf=$('phase-filter'),yf=$('year-filter'),list=$('series-list'),empty=$('empty-state');
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function date(v){return new Date(v+'T00:00:00')}
  function fmt(v){return date(v).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})}
  function image(id,size){return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w'+(size||900)}
  window.YGAramcoPhotoRetry=function(img){var step=Number(img.getAttribute('data-retry')||0),id=img.getAttribute('data-drive-id');if(!id||step>1){img.classList.add('photo-load-failed');return}img.setAttribute('data-retry',String(step+1));img.src=image(id,step===0?700:420)+'&retry='+(step+1)}
  function photoSource(x,size){return x.imageUrl||image(x.fileId,size)}
  function photoDate(x){return x.dateLabel||fmt(x.date)}
  function originalSource(x){return x.originalUrl||x.imageUrl||original(x.fileId)}
  function original(id){return 'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/view'}
  function uniq(values){return Array.from(new Set(values)).sort()}
  function options(el,values){values.forEach(function(v){var o=document.createElement('option');o.value=v;o.textContent=v;el.appendChild(o)})}
  function objectId(x){return String(x.objectId||'').trim().toUpperCase()}
  function clusterKey(x){var id=objectId(x);return id?'object:'+id:'legacy:'+x.village+'|'+x.series}
  function filtered(){return all.filter(function(x){return(!requestedObjectId||objectId(x)===requestedObjectId.trim().toUpperCase())&&(vf.value==='all'||x.village===vf.value)&&(pf.value==='all'||x.phase===pf.value)&&(yf.value==='all'||String(date(x.date).getFullYear())===yf.value)})}
  function groups(items){var out={};items.forEach(function(x){var key=clusterKey(x);(out[key]||(out[key]=[])).push(x)});Object.keys(out).forEach(function(k){out[k].sort(function(a,b){return date(a.date)-date(b.date)})});return out}
  var completeGroups=groups(all);
  function photoCard(x,label,side){return '<article class="compare-card '+side+'">'+(label?'<div class="compare-label">'+label+'</div>':'')+'<button type="button" class="photo-open" data-photo="'+esc(x.id)+'"><img src="'+esc(photoSource(x,900))+'" data-drive-id="'+esc(x.fileId)+'" data-retry="0" onerror="window.YGAramcoPhotoRetry(this)" alt="'+esc(x.caption)+'" loading="lazy" decoding="async"><span class="photo-fallback">Buka foto sumber</span></button><div class="compare-meta"><strong>'+esc(photoDate(x))+'</strong><span>'+esc(x.stage)+' · '+esc(x.phase)+'</span><p>'+esc(x.caption)+'</p></div></article>'}
  function photoInterval(first,last){
    if(first.id===last.id)return '';
    var start=new Date(first.date+'T00:00:00Z');
    var end=new Date(last.date+'T00:00:00Z');
    if(!Number.isFinite(+start)||!Number.isFinite(+end))return '';
    var endYear=end.getUTCFullYear(),endMonth=end.getUTCMonth();
    var months=(endYear-start.getUTCFullYear())*12+endMonth-start.getUTCMonth();
    var lastDay=new Date(Date.UTC(endYear,endMonth+1,0)).getUTCDate();
    if(end.getUTCDate()<Math.min(start.getUTCDate(),lastDay))months--;
    var days=Math.round((end-start)/86400000);
    var parts=[];
    if(months>=12)parts.push(Math.floor(months/12)+' tahun');
    if(months%12)parts.push(months%12+' bulan');
    if(!parts.length)parts.push(days?days+' hari':'Hari yang sama');
    var estimate=days>0&&(first.dateLabel||last.dateLabel)?'Sekitar ':'';
    return 'Jarak waktu antar foto · '+estimate+parts.join(' ');
  }
  function seriesHTML(key,items,index){var first=items[0],last=items[items.length-1],id=objectId(first),identified=!!id&&items.every(function(x){return x.verified&&objectId(x)===id}),title=id||first.series,subtitle=id?'<p class="series-name">'+esc(first.series)+'</p>':'';return '<article class="series-card" data-series="'+index+'" data-object-id="'+esc(id)+'"><header><div><span>'+esc(first.village)+' · '+esc(first.phase)+'</span><h2 class="'+(id?'object-id':'')+'">'+esc(title)+'</h2>'+subtitle+'</div><div class="series-actions"><span class="verify-pill '+(identified?'verified':'pending')+'">'+(identified?'Object ID teridentifikasi':items.every(function(x){return x.curated})?'Seri foto terkurasi':'Perlu Object ID')+'</span><button type="button" class="gallery-trigger" data-gallery-key="'+esc(key)+'">Lihat semua foto ('+completeGroups[key].length+')</button></div></header><p class="compare-interval" data-interval aria-live="polite">'+esc(photoInterval(first,last))+'</p><div class="compare-grid" data-compare>'+photoCard(first,'DOKUMENTASI TERAWAL','before')+photoCard(last,'KONDISI TERBARU','after')+'</div><div class="timeline-track" role="list" aria-label="Pilih dua foto untuk dibandingkan">'+items.map(function(x,i){return '<button type="button" role="listitem" class="timeline-item '+(i===0||i===items.length-1?'selected':'')+'" data-series-index="'+index+'" data-item-id="'+esc(x.id)+'"><span class="timeline-dot"></span><strong>'+esc(photoDate(x))+'</strong><small>'+esc(x.stage)+'</small></button>'}).join('')+'</div><footer><span>'+items.length+' foto dalam klaster</span><span>'+(id?'Kunci: '+esc(id):'Klaster sementara: '+esc(first.village)+' · '+esc(first.series))+'</span></footer></article>'}
  function summary(items,g){var years=items.map(function(x){return date(x.date).getFullYear()});$('summary-villages').textContent=uniq(items.map(function(x){return x.village})).length;$('summary-series').textContent=Object.keys(g).length;$('summary-photos').textContent=items.length;$('summary-range').textContent=years.length?Math.min.apply(null,years)+'–'+Math.max.apply(null,years):'—';$('photo-count').textContent=items.length+' foto ditampilkan'}
  function render(){var items=filtered(),g=groups(items),keys=Object.keys(g);list.innerHTML=keys.map(function(k,i){return seriesHTML(k,g[k],i)}).join('');empty.hidden=!!keys.length;summary(items,g);list._groups=keys.map(function(k){return g[k]})}
  function replaceCompare(card,items){var selected=Array.from(card.querySelectorAll('.timeline-item.selected'));if(selected.length!==2)return;var ids=selected.map(function(x){return x.getAttribute('data-item-id')});var pair=ids.map(function(id){return items.find(function(x){return x.id===id})}).sort(function(a,b){return date(a.date)-date(b.date)});card.querySelector('[data-interval]').textContent=photoInterval(pair[0],pair[1]);card.querySelector('[data-compare]').innerHTML=photoCard(pair[0],'DIBANDINGKAN','before')+photoCard(pair[1],'DIBANDINGKAN','after')}
  var gallery=$('series-gallery');
  var galleryPhotos=$('series-gallery-photos');
  function openGallery(key){
    var items=completeGroups[key];
    $('series-gallery-title').textContent=items[0].series;
    $('series-gallery-location').textContent=items[0].village+' · '+items.length+' foto';
    galleryPhotos.innerHTML=items.map(function(item){return photoCard(item,'','gallery-photo')}).join('');
    galleryPhotos.scrollTop=0;
    gallery.showModal();
  }
  galleryPhotos.addEventListener('click',function(e){
    var photo=e.target.closest('[data-photo]');
    if(photo)openPhoto(photo.getAttribute('data-photo'));
  });
  function findPhoto(id){return all.find(function(x){return x.id===id})}
  function openPhoto(id){var x=findPhoto(id),oid;if(!x)return;oid=objectId(x);var d=$('photo-lightbox'),img=d.querySelector('img');img.src=photoSource(x,2000);img.onerror=function(){window.open(originalSource(x),'_blank','noopener')};d.querySelector('div').innerHTML='<strong>'+esc(oid||x.village+' · '+x.series)+'</strong><span>'+esc(photoDate(x))+' · '+esc(x.caption)+'</span><a href="'+originalSource(x)+'" target="_blank" rel="noopener">Buka foto asli ↗</a>';d.showModal()}
  options(vf,uniq(all.map(function(x){return x.village}).concat(['Tanjung Kuras'])));options(pf,uniq(all.map(function(x){return x.phase})));options(yf,uniq(all.map(function(x){return String(date(x.date).getFullYear())})));[vf,pf,yf].forEach(function(el){el.addEventListener('change',render)});$('reset-filter').addEventListener('click',function(){vf.value=pf.value=yf.value='all';render()});list.addEventListener('click',function(e){var galleryButton=e.target.closest('[data-gallery-key]');if(galleryButton){openGallery(galleryButton.dataset.galleryKey);return}var open=e.target.closest('[data-photo]');if(open){openPhoto(open.getAttribute('data-photo'));return}var item=e.target.closest('.timeline-item');if(!item)return;var card=item.closest('.series-card'),selected=Array.from(card.querySelectorAll('.timeline-item.selected'));if(item.classList.contains('selected')){if(selected.length>1)item.classList.remove('selected')}else{if(selected.length>=2)selected[0].classList.remove('selected');item.classList.add('selected')}replaceCompare(card,list._groups[Number(item.getAttribute('data-series-index'))])});$('photo-lightbox').querySelector('button').addEventListener('click',function(){$('photo-lightbox').close()});render();
})();

