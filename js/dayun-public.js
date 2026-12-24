(function () {
  'use strict';
  var page = document.body.getAttribute('data-dayun-page');
  var proposalMode = true; // Public information only; no local submission routes.
  function alignWithLiveShell() {
    ['css/style.css?v=20260723-revert-layout','css/language-switcher.css?v=20260721-all-pages1','css/navigation-v2.css?v=20260807-mobile-submenu-links1','css/dayun.css?v=20260917-analysis1','css/user-location-control.css?v=20260920-location1'].forEach(function(href){
      if(!document.querySelector('link[href="'+href+'"]')){var link=document.createElement('link');link.rel='stylesheet';link.href=href;document.head.appendChild(link);}
    });
    var header=document.querySelector('.dy-header');
    if(header){
      header.className='site-header';
      header.innerHTML='<div class="header-inner"><a class="brand" href="index.html"><img src="assets/logo-yayasan-gambut.png" alt="Logo Yayasan Gambut"><span><strong>YG GeoPortal</strong><span>WebGIS Yayasan Gambut</span></span></a><button class="yg-nav-toggle" type="button" aria-label="Buka menu" aria-expanded="false" data-yg-nav-toggle="main-navigation">☰</button><nav class="nav yg-nav-v2" id="main-navigation" aria-label="Navigasi utama" data-yg-navigation><a href="index.html">Beranda</a><a href="webgis.html">Peta Interaktif</a><div class="yg-nav-group"><button class="yg-nav-trigger" type="button" aria-expanded="false">Jelajahi</button><div class="yg-nav-menu"><a href="biodiversity.html">Biodiversitas</a><a href="fire-weather.html">Karhutla &amp; Cuaca</a><a href="coastal-monitoring.html">Pesisir &amp; Mangrove</a><a href="social-forestry-directory.html">Direktori Perhutanan Sosial<small>Profil spasial dan dokumen nonspasial</small></a></div></div><div class="yg-nav-group"><button class="yg-nav-trigger" type="button" aria-expanded="false">Program Dayun</button><div class="yg-nav-menu"><a href="dayun.html">Ringkasan Program<small>KUPS Rimba Sejahtera</small></a><a href="dayun-map.html">Peta Agroforestri<small>Lokasi dan pembagian areal</small></a><a href="dayun.html#arah-program">Tujuan Program<small>Perubahan yang ingin dicapai</small></a><a href="dayun.html#perjalanan-program">Perjalanan Program<small>Rencana kegiatan 12 bulan</small></a><a href="dayun-anggota.html">Anggota KUPS &amp; KWT<small>Kelompok dan riwayat kehadiran · login</small></a><a href="kups-finance.html">Keuangan KUPS<small>Pembukuan privat kelompok · login diperlukan</small></a></div></div><a href="report.html">Laporkan Temuan</a><a href="staff-login.html">Login Staf</a><span class="yg-public-language-switcher" role="group" aria-label="Pilihan bahasa / Language selection"><button type="button" data-lang="id" aria-pressed="true">ID</button><button type="button" data-lang="en" aria-pressed="false">EN</button></span></nav></div>';
    }
    var font=document.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display&display=swap';document.head.appendChild(font);
    var nav=document.createElement('script');nav.src='js/navigation-v2.js?v=20260821-staff-name1';nav.defer=true;document.head.appendChild(nav);
  }
  alignWithLiveShell();
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function fmtDate(value) { if (!value) return 'Belum tersedia'; return new Date(value.length === 10 ? value + 'T00:00:00' : value).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}); }
  function fmtUpdatedAt(value) { if (!value) return 'Belum tersedia'; var date=new Date(value),day=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(date),time=new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Jakarta'}).format(date).replace('.', ':'); return day+', '+time+' WIB'; }
  function fmtArea(value) { return value == null ? 'Belum dihitung' : Number(value).toLocaleString('id-ID',{minimumFractionDigits:0,maximumFractionDigits:2}) + ' ha'; }
  function fmtInteger(value) { return Math.round(Number(value)||0).toLocaleString('id-ID',{maximumFractionDigits:0}); }
  function cropName(value){return String(value||'').toLowerCase().replace(/(^|\s)\S/g,function(letter){return letter.toUpperCase();});}
  function cropArea(crop){return crop&&crop.operationalAreaKnownCount?fmtArea(crop.operationalAreaHa):'Belum tersedia';}
  function statusBadge(status) { return '<span class="dy-badge ' + String(status || '').toLowerCase() + '">' + esc(status || '-') + '</span>'; }
  function progressLabel(status) { return ({NOT_STARTED:'Belum dimulai',IN_PROGRESS:'Berjalan',COMPLETED:'Selesai',DELAYED:'Tertunda'})[status] || 'Belum dimulai'; }
  function publicObjectName(value) { return String(value || '').replace(/\bGT-([A-F])-0?(\d+)\b/g,'$1$2'); }
  function toast(message) { var old=document.querySelector('.dy-toast'); if(old)old.remove(); var el=document.createElement('div'); el.className='dy-toast'; el.textContent=message; document.body.appendChild(el); setTimeout(function(){el.remove();},3600); }
  function byId(objects,id){return objects.find(function(x){return x.objectId===id;});}
  function safePhoto(input){var f=input&&input.files&&input.files[0];return f?{name:f.name,size:f.size,type:f.type}:null;}
  function serialize(form){var data={}; new FormData(form).forEach(function(v,k){if(v instanceof File)return;data[k]=v;}); return data;}
  function populateObjectSelect(select, objects){objects.filter(function(o){return o.monitoringEnabled!==false;}).forEach(function(o){var opt=document.createElement('option'),shortId=o.shortId||o.objectId,name=String(o.name||'').replace(shortId,'').trim();opt.value=o.objectId;opt.textContent=shortId+' · '+name;select.appendChild(opt);});}
  function pointInRing(point,ring){var inside=false,x=point.lng,y=point.lat;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var xi=Number(ring[i][0]),yi=Number(ring[i][1]),xj=Number(ring[j][0]),yj=Number(ring[j][1]);if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;}return inside;}
  function pointInGeometry(point,geometry){if(!geometry||!geometry.coordinates)return false;var polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[];return polygons.some(function(polygon){return polygon.length&&pointInRing(point,polygon[0])&&!polygon.slice(1).some(function(hole){return pointInRing(point,hole);});});}

  function cropGroupHtml(all,names,title,unit){
    var crops=names.map(function(name){return all.cropTotals[name];}).filter(function(crop){return crop&&crop.vegetationCount+(crop.additionalPlantCount||0)>0;});
    var plants=crops.reduce(function(sum,crop){return sum+crop.vegetationCount+(crop.additionalPlantCount||0);},0);
    return '<section class="dy-crop-summary-group"><header><div><span>'+esc(title)+'</span><strong>'+fmtInteger(plants)+' '+unit+'</strong></div><small>'+fmtInteger(crops.length)+' jenis komoditas</small></header><div class="dy-crop-summary-list">'+crops.map(function(crop){return '<details class="dy-crop-summary-item"><summary><span><b>'+esc(cropName(crop.crop))+'</b><small>'+fmtInteger(crop.gawanganCount)+' gawangan · '+cropArea(crop)+'</small></span><strong>'+fmtInteger(crop.vegetationCount+(crop.additionalPlantCount||0))+' '+unit+'</strong></summary><div class="dy-crop-summary-detail">'+(crop.plantingPeriods.length?'<p><b>Periode tanam tercatat:</b> '+esc(crop.plantingPeriods.join(', '))+'</p>':'<p>Periode tanam belum tersedia.</p>')+'<div>'+crop.gawanganIds.map(function(id){return '<a href="dayun-gawangan.html?object='+encodeURIComponent(id)+'">'+esc(id.replace('DAYUN-GT-',''))+'</a>';}).join('')+'</div></div></details>';}).join('')+'</div></section>';
  }

  function renderAgroSummary(summary){
    var target=document.getElementById('dayun-agro-summary'),overview=document.getElementById('dayun-block-overview');
    if(!target||!overview)return;
    var all=summary.all;
    target.innerHTML='<div class="dy-summary-head"><div><h2>Kawasan dan komoditas</h2></div></div><div class="dy-summary-kpis">'+[
      ['Luas kawasan kebun',fmtArea(all.blockAreaHa)],['Luas gawangan',fmtArea(all.gawanganAreaHa)],['Gawangan terpetakan',fmtInteger(all.mappedGawangan)],['Pohon MPTS',fmtInteger(all.mptsPlants)+' pohon']
    ].map(function(item){return '<article><small>'+item[0]+'</small><strong>'+item[1]+'</strong></article>';}).join('')+'</div><div class="dy-crop-summary-groups">'+cropGroupHtml(all,window.DayunAgroSummary.MPTS,'Pohon serbaguna','pohon')+cropGroupHtml(all,window.DayunAgroSummary.HORTICULTURE.filter(function(name){return name!=="NANAS";}),'Tanaman hortikultura lain','tanaman')+'</div>';
    overview.innerHTML='<div class="dy-block-table-wrap"><table class="dy-block-table"><thead><tr><th>Blok</th><th>Gawangan</th><th>Luas blok</th><th>Luas gawangan</th><th>Pohon MPTS</th><th></th></tr></thead><tbody>'+summary.codes.map(function(code){var block=summary.blocks[code];return '<tr><th scope="row">'+block.name+'</th><td>'+fmtInteger(block.mappedGawangan)+'</td><td>'+fmtArea(block.blockAreaHa)+'</td><td>'+fmtArea(block.gawanganAreaHa)+'</td><td>'+fmtInteger(block.mptsPlants)+'</td><td><a href="dayun-blok.html?block='+code+'">Lihat blok →</a></td></tr>';}).join('')+'</tbody></table></div>';
  }
  function loadDayunSpatialData(){
    return Promise.all([
      window.DayunDataSource.fetchJSON('data/dayun-map.geojson?v=20261018-boundaries1'),
      window.DayunDataSource.fetchJSON('data/dayun-context.geojson?v=20260908-1'),
      window.DayunDataSource.fetchJSON('data/dayun-gawangan-details.json?v=20260918-data-updated1'),
      window.DayunDataSource.fetchJSON('data/dayun-blocks.geojson?v=20261018-boundaries1')
    ]);
  }


  function addDroneChoice(map){
    map.createPane('dayun-drone-imagery');map.getPane('dayun-drone-imagery').style.zIndex=250;map.getPane('dayun-drone-imagery').style.pointerEvents='none';
    var layer=L.layerGroup(),urls=[],seq=0,controller=null,sessionToken=null,timer=null;
    var control=L.control({position:'topright'}),box;
    control.onAdd=function(){box=L.DomUtil.create('div','leaflet-bar');box.style.cssText='background:white;padding:10px;max-width:230px;font-size:12px;color:#173f32';box.hidden=true;L.DomEvent.disableClickPropagation(box);L.DomEvent.disableScrollPropagation(box);return box;};control.addTo(map);
    function clear(){seq++;if(controller)controller.abort();controller=null;layer.clearLayers();urls.forEach(function(url){URL.revokeObjectURL(url);});urls=[];clearTimeout(timer);sessionToken=null;}
    function session(){return window.YG_AUTH&&window.YG_AUTH.readStoredSession();}
    function valid(){var x=session();return x&&x.token===sessionToken&&Number(x.expiresAt)>Date.now();}
    async function open(){
      clear();var id=seq,s=session();box.hidden=false;
      if(!s||Number(s.expiresAt)<=Date.now()){box.innerHTML='Masuk sebagai staf untuk melihat citra drone. <a href="staff-login.html?return=dayun-map.html">Masuk staf</a>';return;}
      sessionToken=s.token;controller=new AbortController();var signal=controller.signal;
      timer=setTimeout(function(){if(map.hasLayer(layer))map.removeLayer(layer);},Math.min(2147483647,Math.max(0,Number(s.expiresAt)-Date.now())));
      box.textContent='Memuat pratinjau citra drone…';
      async function get(path){if(!valid())throw Error('Sesi staf berakhir.');var response=await fetch('https://webgis-api.yayasangambut.org'+path,{headers:{Authorization:'Bearer '+sessionToken},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});if(!response.ok)throw Error(response.status===401||response.status===403?'Akses staf diperlukan.':'Citra belum dapat dimuat (HTTP '+response.status+').');return response;}
      try{
        var entries=[],failures=[];
        for(var source of ['Agro_ABC','Agro_DEF']){
          try{
          var base='/api/staff/drone/analysis/'+source,manifest=await(await get(base)).json();
          for(var block of Object.keys(manifest.block_analyses||{})){
            try{
            var path=manifest.block_analyses[block];if(!manifest.files.includes(path))continue;
            var result=await(await get(base+'/files/'+path)).json();
            if(result.schema!=='dayun-block-analysis-v1'||result.source_run!==manifest.run||result.block!==block)continue;
            var b=result.bounds;if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]>=b[2]||b[1]>=b[3]||b[0]<100||b[2]>104||b[1]<-1||b[3]>3)continue;
            var folder=path.slice(0,path.lastIndexOf('/')+1),file=folder+result.overview;
            if(!manifest.files.includes(file))file=(result.asset_folder||'')+result.overview;
            if(!manifest.files.includes(file))continue;
            entries.push({path:base+'/files/'+file,bounds:L.latLngBounds([[b[1],b[0]],[b[3],b[2]]]),loaded:false});
            }catch(error){if(signal.aborted)throw error;failures.push('Blok '+block+': '+error.message);}
          }
          }catch(error){if(signal.aborted)throw error;failures.push(source+': '+error.message);}
        }
        if(id!==seq||!valid()||!map.hasLayer(layer))return;
        if(!entries.length)throw Error('Pratinjau belum tersedia. '+(failures[0]||'Tidak ada citra blok yang dapat dibaca.'));
        async function showVisible(){
          if(id!==seq||!valid()||!map.hasLayer(layer))return;
          try{for(var item of entries){if(item.loaded||item.loading||!map.getBounds().intersects(item.bounds))continue;item.loading=true;
            try{var blob=await(await get(item.path)).blob();if(id!==seq||!valid()||!map.hasLayer(layer))return;
              var url=URL.createObjectURL(blob);urls.push(url);L.imageOverlay(url,item.bounds,{pane:'dayun-drone-imagery',interactive:false,attribution:'Citra drone Dayun · pratinjau'}).addTo(layer);item.loaded=true;
            }catch(error){if(signal.aborted)throw error;item.error=error.message;}finally{item.loading=false;}
          }if(id===seq){var visible=entries.filter(function(e){return map.getBounds().intersects(e.bounds);}),ready=visible.filter(function(e){return e.loaded;}).length,failed=visible.find(function(e){return e.error;});box.textContent=ready?'Citra drone · '+ready+' blok tampil. Tanggal pemotretan belum terverifikasi.'+(failed?' Sebagian citra belum termuat.':''):failed?'Pratinjau gagal: '+failed.error+' Matikan lalu aktifkan Citra drone untuk mencoba kembali.':'Citra tersedia di area blok kebun. Geser atau perbesar peta ke kebun Dayun.';}
          }catch(error){if(id===seq&&error.name!=='AbortError')box.textContent=error.message;}
        }
        layer._dayunMove=showVisible;map.on('moveend',showVisible);await showVisible();
      }catch(error){if(id===seq&&error.name!=='AbortError')box.textContent=error.message;}
    }
    map.on('layeradd',function(event){if(event.layer===layer)open();});
    map.on('layerremove',function(event){if(event.layer===layer){if(layer._dayunMove)map.off('moveend',layer._dayunMove);clear();box.hidden=true;}});
    function check(){if(sessionToken&&!valid()&&map.hasLayer(layer))map.removeLayer(layer);}
    window.addEventListener('storage',check);window.addEventListener('pageshow',check);document.addEventListener('visibilitychange',check);
    map.on('unload',function(){clear();window.removeEventListener('storage',check);window.removeEventListener('pageshow',check);document.removeEventListener('visibilitychange',check);});
    return layer;
  }

  function initDayunMap(data,spatialDataPromise){
    var mapEl=document.getElementById('dayun-map'),legendEl=document.getElementById('dayun-layers');
    if(!mapEl||!legendEl)return;
    var intro=document.querySelector('.dy-map-page-intro p');if(intro)intro.textContent='Klik polygon untuk melihat luas blok dan gawangan tanam, lalu buka profil lengkapnya pada halaman baru.';
    if(typeof L==='undefined'){mapEl.innerHTML='<div class="dy-map-loading">Pustaka peta tidak dapat dimuat.</div>';return;}
    var loading=mapEl.querySelector('.dy-map-loading');if(loading)loading.remove();
    var satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:18,maxZoom:20,attribution:'Tiles &copy; Esri'});
    var osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:20,attribution:'&copy; OpenStreetMap contributors'});
    var map=L.map(mapEl,{zoomControl:true,layers:[satellite],preferCanvas:true}).setView([0.5844,102.009],17);
    if(window.dayunSatellite)window.dayunSatellite(map,satellite);
    // Reuse the same authenticated, read-only boundary renderer as Orthomosaic.
    var hortiHost=null;if(window.YG_DAYUN_HORTI){hortiHost=document.createElement('section');hortiHost.id='dayun-horti-boundaries';hortiHost.setAttribute('aria-label','Area hortikultura');window.YG_DAYUN_HORTI.mount({map:map,host:hortiHost});}
    // Keep Leaflet geometry aligned after browser zoom, responsive layout, and fullscreen changes.
    var resizeFrame;
    function syncMapSize(){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(function(){map.invalidateSize({pan:false});});}
    if(typeof ResizeObserver!=='undefined'){var mapResizeObserver=new ResizeObserver(syncMapSize);mapResizeObserver.observe(mapEl);}
    window.addEventListener('resize',syncMapSize);
    var locationStatus=document.createElement('p');locationStatus.className='dy-location-status';locationStatus.textContent='Aktifkan lokasi untuk melihat posisi Anda terhadap Kampung Dayun, kawasan HKm, blok, dan gawangan.';legendEl.prepend(locationStatus);
    var locationButton=null,locationControl=L.control({position:'topleft'});
    locationControl.onAdd=function(){locationButton=L.DomUtil.create('button','dy-location-control yg-location-button leaflet-bar');locationButton.type='button';locationButton.setAttribute('aria-label','Tampilkan lokasi saya');locationButton.innerHTML='<span data-location-label>Lokasi saya</span>';L.DomEvent.disableClickPropagation(locationButton);return locationButton;};
    locationControl.addTo(map);
    var expandControl=L.control({position:'topleft'});
    expandControl.onAdd=function(){var button=L.DomUtil.create('button','dy-map-expand leaflet-bar');button.type='button';button.title='Buka peta layar penuh';button.setAttribute('aria-label','Buka peta layar penuh');button.innerHTML='⛶';L.DomEvent.disableClickPropagation(button);L.DomEvent.on(button,'click',function(){var expanded=mapEl.classList.toggle('is-fullscreen');document.body.classList.toggle('dy-map-open',expanded);button.innerHTML=expanded?'×':'⛶';button.title=expanded?'Tutup peta layar penuh':'Buka peta layar penuh';button.setAttribute('aria-label',button.title);setTimeout(function(){map.invalidateSize();},100);});return button;};
    expandControl.addTo(map);document.addEventListener('keydown',function(event){if(event.key==='Escape'&&mapEl.classList.contains('is-fullscreen')){mapEl.classList.remove('is-fullscreen');document.body.classList.remove('dy-map-open');var button=mapEl.querySelector('.dy-map-expand');if(button){button.innerHTML='⛶';button.title='Buka peta layar penuh';button.setAttribute('aria-label',button.title);}setTimeout(function(){map.invalidateSize();},100);}});
    (spatialDataPromise||loadDayunSpatialData()).then(function(results){
      var geojson=results[0],contextGeojson=results[1],gawanganData=results[2],blockGeojson=results[3],agroSummary=window.DayunAgroSummary.build(gawanganData,geojson,blockGeojson),gawanganById={},blockByName={},gawanganAreaByBlock={},countedGawangan={},objectProperties={},groups={},featureLayers={},categoryBounds={},contextLayers={},active=data.layers[0].id,ethrelController=null;
      function describePosition(latlng){var gawangan=(geojson.features||[]).find(function(feature){return (feature.properties||{}).category==='Gawangan Tanam'&&pointInGeometry(latlng,feature.geometry);});if(gawangan){var gp=gawangan.properties||{};return 'Di '+String(gp.displayId||gp.shortId||gp.name||'gawangan tanam')+(gp.block?' · '+gp.block:'');}var block=(blockGeojson.features||[]).find(function(feature){return pointInGeometry(latlng,feature.geometry);});if(block)return 'Di '+String((block.properties||{}).name||'areal Blok Dayun');var hkm=(contextGeojson.features||[]).find(function(feature){return (feature.properties||{}).contextId==='ps-hkm'&&pointInGeometry(latlng,feature.geometry);});if(hkm)return 'Di dalam kawasan HKm Mandiri Sejahtera';var village=(contextGeojson.features||[]).find(function(feature){return (feature.properties||{}).contextId==='desa-dayun'&&pointInGeometry(latlng,feature.geometry);});return village?'Di dalam Kampung Dayun':'Di luar Kampung Dayun';}
      if(locationButton&&window.YGUserLocation){window.YGUserLocation.create(map,{button:locationButton,startLabel:'Lokasi saya',loadingLabel:'Mencari lokasi…',stopLabel:'Hentikan lokasi',maxZoom:18,describePosition:describePosition,onStatus:function(message,kind){locationStatus.textContent=message;locationStatus.classList.toggle('is-ok',kind==='ok');locationStatus.classList.toggle('is-error',kind==='error');}});}
      renderAgroSummary(agroSummary);
      (gawanganData.objects||[]).forEach(function(item){gawanganById[item.objectId]=item;});
      (geojson.features||[]).forEach(function(feature){var p=feature.properties||{},id=p.objectId||p.featureId;if(p.category!=='Gawangan Tanam'||!p.block||!id||countedGawangan[id])return;countedGawangan[id]=true;gawanganAreaByBlock[p.block]=(gawanganAreaByBlock[p.block]||0)+Number(p.sourceGawanganAreaHa!=null?p.sourceGawanganAreaHa:p.areaHa||0);});
      (blockGeojson.features||[]).forEach(function(feature){var p=feature.properties||{},name=p.name||('Blok '+p.blockCode),summary=agroSummary.blocks[p.blockCode];if(name)blockByName[name]={name:name,code:p.blockCode,areaHa:p.areaHa,gawanganAreaHa:gawanganAreaByBlock[name]||0,summary:summary};});
      data.layers.forEach(function(layer){groups[layer.id]=L.featureGroup();});
      contextGeojson.features.forEach(function(feature){var p=feature.properties||{},isVillage=p.contextId==='desa-dayun';// Display only: HKm follows the complete shared agro edge (blocks 2327979efb14ae55). Keep GPS checks on source geometry.
        if(p.contextId==='ps-hkm'){
          contextLayers.sourceHkm=L.geoJSON(feature,{style:{color:'#ff874a',weight:3,dashArray:'4 6',fill:false}}).bindPopup('HKm Mandiri Sejahtera · Batas sumber PS · Izin 980 ha');
          feature={type:'Feature',properties:{contextId:'operational-hkm'},geometry:{"type":"Polygon","coordinates":[[[101.97164885047698,0.560741734496673],[101.97147752928453,0.561555510160588],[101.97129193132605,0.562197964632105],[101.97119199396383,0.563026017062271],[101.97114916366576,0.563240168552795],[101.97136807407821,0.563475735192185],[101.9714680114406,0.563818377577093],[101.97145373467453,0.564275234090246],[101.9713537973123,0.564617876475097],[101.97126813671599,0.56503190269018],[101.97145373467453,0.56534599154287],[101.97169643969698,0.565574419799475],[101.97202480531598,0.565588696565385],[101.97245310829697,0.565688633927777],[101.97286713451206,0.565688633927778],[101.97320977689674,0.565802848055853],[101.97349531221744,0.565817124821933],[101.97393789196451,0.565688633927777],[101.9741520434552,0.565788571289943],[101.97426625758334,0.566131213674851],[101.97430908788158,0.566630900486018],[101.97445185554182,0.567316185255777],[101.97449468583989,0.567944362961157],[101.97458153616662,0.569319691422606],[101.97458153616662,0.57009301624953],[101.97470050921692,0.570777111288635],[101.97475999574209,0.571401719802736],[101.97481948226732,0.571996585054194],[101.9749681985802,0.572591450305652],[101.9749681985802,0.573216058819696],[101.9749681985802,0.573721694283336],[101.97467076595427,0.574078613434267],[101.97437333332874,0.574376046060024],[101.97470050921692,0.57485193826119],[101.97470050921692,0.575208857411951],[101.97487896879238,0.575506290037708],[101.97499794184262,0.575952438976287],[101.97499794184262,0.576339101389863],[101.97526563120573,0.576606790752976],[101.97538460425619,0.57666627727798],[101.97541434751878,0.577112426216616],[101.97556306383166,0.577469345367547],[101.97580100993218,0.577826264518478],[101.97642561844623,0.57904573828381],[101.97627690213335,0.579402657434798],[101.97600921277024,0.58005700921143],[101.97591998298242,0.580413928362248],[101.9760686992953,0.58142519928964],[101.97633638865841,0.582733902843018],[101.97648510497129,0.583715430507823],[101.9766040780217,0.584429268809572],[101.97669330780934,0.585291823424313],[101.9765743347591,0.585708229100305],[101.97669330780934,0.586124634776297],[101.97690151064728,0.586481553927229],[101.97702048369769,0.587582054642326],[101.97710971348533,0.588117433368552],[101.97716920001056,0.588771785145241],[101.9772881730608,0.589515366709577],[101.97740714611109,0.590229205011269],[101.97755586242391,0.590526637637026],[101.98032198584332,0.588979987983293],[101.98073839151931,0.588652812095006],[101.98079787804431,0.588474352519484],[101.98085736456954,0.588057946843549],[101.98097633761984,0.587760514217791],[101.981452229821,0.587522568117094],[101.98240401422322,0.587106162441103],[101.98433732629064,0.586273351089176],[101.9862706383579,0.585053877323617],[101.98814446389991,0.583655943982649],[101.98841215326303,0.583417997882123],[101.9929628724368,0.583536970932357],[101.99323056179992,0.583269281569244],[101.9937180654274,0.58327844151637],[101.99495091210707,0.58191893744845],[101.99520789389567,0.581719062724062],[101.99560764334467,0.581661955659911],[101.99897696012897,0.579192075135779],[102.00067589528709,0.581690509191901],[102.0032314364073,0.580005850799751],[102.00506337116805,0.582809370351382],[102.00497491666745,0.5828759881641442],[102.00497995840176,0.5828935435283962],[102.00498143612407,0.5828923758849918],[102.00499587763376,0.5829426612475246],[102.00512902081256,0.583138507355578],[102.0052310766588,0.5832886257096186],[102.00548313060911,0.5836593827554706],[102.00557227808555,0.5837905136303455],[102.00569060330913,0.5839247983699454],[102.00583000151143,0.5840829986983148],[102.00591205447178,0.5841008379515604],[102.00607228518881,0.584135673944509],[102.00607232470675,0.5841356825360509],[102.00614269972546,0.584150982870888],[102.00615199717818,0.5841640000857705],[102.00615780869852,0.5841596983564796],[102.00618776563108,0.5841375240178835],[102.00621761644358,0.5841154281773205],[102.00621148228426,0.5841085599341304],[102.0062120512077,0.5841080937330012],[102.00620834289636,0.5841039416427597],[102.00625014621802,0.584069686136567],[102.00625198200483,0.5840681818108434],[102.00637018444327,0.583971321399768],[102.00643562060975,0.5839177000524493],[102.00644204864405,0.5839124326308927],[102.00683175496619,0.5835930896870007],[102.00691799393132,0.5835133081872238],[102.00700555809647,0.5834319306208221],[102.00702411789212,0.5834247922378103],[102.00714896593962,0.583320095103621],[102.00715779741698,0.5833146002622319],[102.00721516028614,0.5832789097597895],[102.00727246916841,0.5833262649838578],[102.00781833289898,0.5845026535352554],[102.00782285771878,0.5845124049546393],[102.0078368039537,0.5845364059398452],[102.00821942128351,0.5843856432905495],[102.00832282913859,0.5843589724863181],[102.00835308102279,0.5843624828392011],[102.00836239516389,0.5843764427079962],[102.00862187844058,0.5848429149368336],[102.00862187844052,0.5848429149368688],[102.00875212390952,0.5850763897162722],[102.00892105719322,0.5854001437673911],[102.00912568107037,0.5857976297834123],[102.00913126312628,0.5858079864290583],[102.00914658638624,0.5858356712047742],[102.0093307025436,0.5861969762550312],[102.00947918091025,0.5865281972268995],[102.00952685025429,0.5866304071716121],[102.00957407381519,0.586734091987892],[102.00959896231568,0.5868124699783531],[102.00964341130894,0.5868992900338662],[102.00965940128701,0.586943452830123],[102.00968985838783,0.5870013213218168],[102.00971955406116,0.5870508141107055],[102.00976143257496,0.5870911697694167],[102.00980407251613,0.5871376168483599],[102.00984899673993,0.587203099615088],[102.00989982202701,0.5873224533792915],[102.00998198120162,0.58751609373657],[102.01004734860929,0.5875927601495204],[102.0101215877928,0.5876631921953079],[102.01029305980965,0.5877691985195511],[102.010363609117,0.5878105696646239],[102.01043061473887,0.587837981055498],[102.01048163038284,0.587806001099535],[102.01103899532886,0.5873681802744571],[102.01124914932494,0.5871953362269194],[102.01144255191541,0.5870453350051668],[102.01145755838279,0.5870290277657327],[102.01198808300857,0.5866275651049204],[102.01234502784085,0.5863655682572688],[102.0123660135303,0.5863512131699956],[102.01238326389253,0.5863140473227074],[102.01243294703826,0.5862352395742855],[102.01248377232541,0.586172992874403],[102.01257400148674,0.5861073197506045],[102.01268022062604,0.5860433598387355],[102.01276588122212,0.5859936766929467],[102.0128829507037,0.5859325721341802],[102.01296175845212,0.5859045896728902],[102.01298631448972,0.5858891707654664],[102.01299602269071,0.5858794625646458],[102.01300344660908,0.5858606172334766],[102.01297032451183,0.5857829516262273],[102.01287114857715,0.585573606647005],[102.01285592002662,0.5855517156056629],[102.01282032026776,0.5854584491041132],[102.01277787370557,0.5853708765692907],[102.01255027168837,0.5848471933047658],[102.01232971015683,0.5843396498954742],[102.01217153933054,0.5839983813039668],[102.01216420486132,0.5839758661492843],[102.01194285582783,0.5835163636584356],[102.01217807646468,0.583406828434943],[102.00183885685374,0.561203944796944],[101.98043455500016,0.559235595000189],[101.97375825000012,0.558670242000062],[101.97159377449765,0.558401562551012],[101.97166312724306,0.559656700277969],[101.97164885047698,0.560741734496673]]]}};
        }
        var layer=L.geoJSON(feature,{smoothFactor:0,style:isVillage?{color:'#49a7ff',weight:3,opacity:.95,fillColor:'#49a7ff',fillOpacity:.035,dashArray:'12 8'}:{color:'#ffe14f',weight:3,opacity:1,fillColor:'#ffe14f',fillOpacity:.07,dashArray:'7 5'},onEachFeature:function(f,l){l.bindPopup(isVillage?'<div class="dy-map-popup"><b>Desa Dayun</b><span>Wilayah pelaksanaan Program Dayun</span></div>':'<div class="dy-map-popup"><b>HKm · Batas operasional</b><span>Mengikuti seluruh sisi yang berbatasan dengan blok agro. Luas izin '+Number(p.permitAreaHa||0).toLocaleString('id-ID')+' ha</span></div>');}});contextLayers[p.contextId]=layer;layer.addTo(map);});
      map.createPane('blockBoundaryPane');map.getPane('blockBoundaryPane').style.zIndex=390;
      var blockDisplay=window.DayunAgroSummary.outerBlockBoundaries(blockGeojson);
      var blockHalo=L.geoJSON(blockDisplay,{pane:'blockBoundaryPane',interactive:false,style:{color:'#ffffff',weight:7,opacity:.9,fill:false,lineCap:'round',lineJoin:'round'}});
      var blockLines=L.geoJSON(blockDisplay,{pane:'blockBoundaryPane',style:function(feature){var p=feature.properties||{};return{color:p.color||'#7c3aed',weight:4,opacity:1,fillColor:p.color||'#7c3aed',fillOpacity:.025,lineCap:'round',lineJoin:'round'};},onEachFeature:function(feature,layer){var p=feature.properties||{},blockName=p.name||'Blok',blockInfo=blockByName[blockName]||{},summary=blockInfo.summary||{};layer.bindTooltip(esc(blockName),{permanent:true,direction:'center',className:'dy-block-label'});layer.bindPopup('<div class="dy-map-popup"><b>'+esc(blockName)+'</b><div class="dy-map-popup-metrics"><span><small>Luas blok</small><strong>'+fmtArea(p.areaHa)+'</strong></span><span><small>Luas gawangan tanam</small><strong>'+fmtArea(blockInfo.gawanganAreaHa)+'</strong></span><span><small>Gawangan memiliki data</small><strong>'+fmtInteger(summary.gawanganWithData)+' / '+fmtInteger(summary.mappedGawangan)+'</strong></span><span><small>MPTS</small><strong>'+fmtInteger(summary.mptsPlants)+' · '+fmtInteger(summary.mptsTypes)+' jenis</strong></span></div><div class="dy-map-popup-actions"><a href="dayun-blok.html?block='+encodeURIComponent(blockInfo.code)+'">Lihat detail blok →</a></div></div>');}});
      var blockLayer=L.featureGroup([blockHalo,blockLines]).addTo(map);contextLayers.blocks=blockLayer;
      var droneChoice=document.body.dataset.dayunPage==='map'?addDroneChoice(map):null;
      var layerControl=L.control.layers({'Satelit':satellite,'OpenStreetMap':osm},{'Batas Desa Dayun':contextLayers['desa-dayun'],'HKm · Batas sumber PS':contextLayers.sourceHkm,'HKm · Batas operasional':contextLayers['ps-hkm'],'Blok A–F':blockLayer},{position:'topright'}).addTo(map);
      window.DayunRelease?.mount(map,layerControl);
      if(droneChoice)layerControl.addOverlay(droneChoice,'Citra drone');
      data.layers.forEach(function(layer){layerControl.addOverlay(groups[layer.id],layer.publicName||layer.name);});
      var labelIds={};
      function featureStyle(feature){var p=feature.properties||{};return p.line?{color:p.color||'#ef7d00',weight:3,opacity:.92,dashArray:'7 5'}:{color:'#173f32',weight:1.5,opacity:.95,fillColor:p.color||'#6baa91',fillOpacity:.18};}
      L.geoJSON(geojson,{style:featureStyle,onEachFeature:function(feature,layer){
        var p=feature.properties||{},object=byId(data.objects,p.objectId);
        if(p.objectId&&!objectProperties[p.objectId])objectProperties[p.objectId]=p;
        var areaText=p.sourceGawanganId?'Luas gawangan '+fmtArea(p.sourceGawanganAreaHa):(p.areaHa==null?'Bagian dari kebun nanas seluas '+Number(p.parentAreaHa||0).toLocaleString('id-ID')+' ha':'Luas pada peta '+fmtArea(p.areaHa));
        var blockInfo=blockByName[p.block]||null,blockText=p.block||(p.blockCoverage||''),gawanganName=p.displayId||p.shortId||p.displayName||p.name;
        var areaMetrics=p.category==='Gawangan Tanam'?'<div class="dy-map-popup-metrics">'+(blockText?'<span><small>Blok</small><b>'+esc(blockText)+'</b><strong>'+fmtArea(blockInfo&&blockInfo.areaHa)+'</strong></span>':'')+'<span><small>Gawangan tanam</small><b>'+esc(publicObjectName(gawanganName))+'</b><strong>'+fmtArea(p.sourceGawanganAreaHa!=null?p.sourceGawanganAreaHa:p.areaHa)+'</strong></span></div>':(blockText?'<span>'+esc(blockText)+'</span>':'')+'<span>'+areaText+'</span>';
        var partLine='';
        var profileUrl=p.category==='Gawangan Tanam'&&p.objectId?'dayun-gawangan.html?object='+encodeURIComponent(p.objectId):'',detailLink=profileUrl?'<div class="dy-map-popup-actions"><a href="'+profileUrl+'" target="_blank" rel="noopener">Buka profil gawangan ↗</a><a href="dayun-sop-nanas.html?gawangan='+encodeURIComponent(p.objectId)+'#kalkulator-pupuk">Hitung kebutuhan bahan</a><a href="dayun-monitoring.html?object='+encodeURIComponent(p.objectId)+'">Catat kegiatan</a></div>':'';
        var gawanganRecord=gawanganById[p.objectId],cropLine=gawanganRecord&&gawanganRecord.crops.length?'<span>'+esc(gawanganRecord.crops.map(function(crop){return crop.crop;}).join(' · '))+'</span>':'<span>Data tanaman belum tersedia</span>';
        layer.bindPopup('<div class="dy-map-popup"><b>'+esc(publicObjectName(p.displayName||p.name))+'</b>'+areaMetrics+partLine+cropLine+(profileUrl?'<small>Buka halaman profil untuk melihat informasi tanaman.</small>':'')+detailLink+'</div>');
        if(p.displayId||p.shortId){
          var isGawangan=p.category==='Gawangan Tanam';
          if(!isGawangan||!labelIds[p.objectId]){labelIds[p.objectId]=true;layer.bindTooltip(esc(p.displayId||p.shortId),isGawangan?{permanent:true,direction:'center',className:'dy-gawangan-label'}:{sticky:true,direction:'top'});}
        }
        layer.on('click',function(){document.querySelectorAll('.dy-object-key').forEach(function(x){x.classList.toggle('active',x.getAttribute('data-category')===p.category);});});
        if(groups[p.layerId])groups[p.layerId].addLayer(layer);if(!featureLayers[p.objectId])featureLayers[p.objectId]=[];featureLayers[p.objectId].push(layer);if(!categoryBounds[p.category])categoryBounds[p.category]=L.latLngBounds([]);categoryBounds[p.category].extend(layer.getBounds());
      }});
      function syncMapLabels(){var show=map.getZoom()>=18;mapEl.classList.toggle('dy-hide-gawangan-labels',!show);}
      map.on('zoomend',syncMapLabels);syncMapLabels();
      var fieldWorkController=null;if(window.DayunFieldWork&&page==='map')fieldWorkController=window.DayunFieldWork.create({details:gawanganData,map:map,layers:featureLayers,style:featureStyle});
      var liveGawangan=null;function openGawanganAt(latlng){if(!latlng)return false;var f=geojson.features.find(function(f){return f.properties.category==='Gawangan Tanam'&&pointInGeometry(latlng,f.geometry);});if(!f)return false;var candidate=(featureLayers[f.properties.objectId]||[]).find(function(l){return pointInGeometry(latlng,l.feature.geometry);});if(!candidate)return false;if(groups[f.properties.layerId])groups[f.properties.layerId].addTo(map);candidate.openPopup(latlng);return true;}
      if(window.YG_DAYUN_AGRO_LIVE&&page==='map')liveGawangan=window.YG_DAYUN_AGRO_LIVE.mount({map:map,control:layerControl,featureLayers:featureLayers,blockLayers:blockLines,gawanganData:gawanganData,onSelectLocation:openGawanganAt});
      if(window.DayunEthrel&&page==='map'){
        ethrelController=window.DayunEthrel.create({details:gawanganData,map:map,layers:featureLayers,style:featureStyle,showGawangan:function(){var feature=(geojson.features||[]).find(function(f){return (f.properties||{}).category==='Gawangan Tanam';});if(feature)switchLayer(feature.properties.layerId);}});
        window.DayunEthrel.loadMonitoring().then(function(result){var merged=window.DayunEthrel.merge(gawanganData,result.reports,new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}));renderAgroSummary(window.DayunAgroSummary.build(merged,geojson,blockGeojson));ethrelController.update(result.reports,result.label);if(fieldWorkController)fieldWorkController.update(result.reports);}).catch(function(){ethrelController.update(null,'Laporan monitoring terbaru belum tersedia · data sumber awal saja');});
      }
      // Sidebar styling travels with its renderer to support cached HTML versions.
      if(!document.getElementById('dy-sidebar-renderer-style')){
        var tabStyle=document.createElement('style');tabStyle.id='dy-sidebar-renderer-style';
        tabStyle.textContent='#dayun-layers{display:flex!important;flex-direction:column;gap:12px}#dayun-layers>.dy-sidebar-tabs{order:-10;display:flex;gap:5px;padding:6px;border:1px solid #cbded4;border-radius:12px;background:#f7faf8;position:sticky;top:0;z-index:3}#dayun-layers>.dy-gawangan-picker{order:-9}#dayun-layers .dy-sidebar-tabs button{flex:1;min-height:44px;padding:10px 6px;border:0;border-radius:8px;background:transparent;color:#315145;font:700 13px inherit;cursor:pointer}#dayun-layers .dy-sidebar-tabs button[aria-pressed=true]{background:#087653;color:#fff}#dayun-layers .dy-sidebar-tabs button:focus-visible{outline:3px solid #dbb73d;outline-offset:2px}#dayun-layers[data-panel=gawangan]>.dy-mpts-panel,#dayun-layers[data-panel=gawangan]>.dy-ethrel-panel,#dayun-layers[data-panel=gawangan]>.dy-work-shortcut{display:none!important}#dayun-layers[data-panel=work]>:not(.dy-sidebar-tabs):not(.dy-gawangan-picker):not(.dy-ethrel-panel):not(.dy-work-shortcut){display:none!important}#dayun-layers[data-panel=mpts]>:not(.dy-sidebar-tabs):not(.dy-gawangan-picker):not(.dy-mpts-panel){display:none!important}';
        document.head.appendChild(tabStyle);
      }
      var sidebarTab='gawangan';
      var originalMpts={features:[]},additionalMpts={features:[]},treeImports=null;
      function publishMpts(){if(liveGawangan)liveGawangan.updateMpts({features:originalMpts.features.concat(additionalMpts.features)});}
      treeImports=window.YGDayunTreeImports?window.YGDayunTreeImports.attach(map,legendEl,{control:layerControl,gawanganData:gawanganData,recapHost:document.getElementById('dayun-tree-recap'),locations:(geojson.features||[]).map(function(f){return(f.properties||{}).objectId;}),onData:function(data){additionalMpts=data;publishMpts();}}):null;
      var renderMptsLegend = window.YGDayunMpts ? window.YGDayunMpts.attach(map, legendEl,{control:layerControl,gawanganData:gawanganData,onData:function(data){originalMpts=data;if(treeImports)treeImports.setOriginal(data);publishMpts();}}) : function () {};
      var renderNanasLegend = window.YGDayunNanas ? window.YGDayunNanas.attach(map, legendEl, layerControl) : function () {};
      function renderLegend(){
        var layer=window.DayunAgroSummary.boundaryLegend(data.layers.find(function(x){return x.id===active;}),geojson,blockGeojson),items=layer.items||[];
        var gawanganIds=Object.keys(objectProperties).filter(function(id){return /^DAYUN-GT-[A-F]-\d{2}$/.test(id);}).sort(function(a,b){return a.localeCompare(b,'id',{numeric:true});}),cropTypes={};(gawanganData.objects||[]).forEach(function(item){(item.crops||[]).forEach(function(crop){cropTypes[crop.crop]=true;});});
        legendEl.innerHTML='<div class="dy-context-panel"><b>Lokasi program</b><span><i class="dy-context-line village"></i>Kampung Dayun</span><span><i class="dy-context-line hkm"></i>HKm · Batas operasional sesuai blok agro</span><span><i class="dy-context-line block"></i>Pembagian Blok A–F</span><div class="dy-context-actions"><button type="button" data-context="objects">Lihat kebun</button><button type="button" data-context="blocks">Lihat blok</button><button type="button" data-context="hkm">Lihat HKm operasional</button><button type="button" data-context="village">Lihat Kampung Dayun</button></div></div><div class="dy-gawangan-data-summary"><span><b>'+gawanganIds.length+'</b> gawangan</span><span><b>'+Number(gawanganData.summary&&gawanganData.summary.gawanganWithData||0)+'</b> memiliki data</span><span><b>'+Object.keys(cropTypes).length+'</b> komoditas</span></div><label class="dy-gawangan-picker"><span>Cari gawangan</span><select><option value="">Pilih Blok–Gawangan</option>'+gawanganIds.map(function(id){var record=gawanganById[id],short=id.replace('DAYUN-GT-','');return '<option value="'+esc(id)+'">'+esc(publicObjectName(id.replace('DAYUN-','')))+'</option>';}).join('')+'</select></label><div class="dy-layer-tabs">'+data.layers.map(function(x){return '<button type="button" class="dy-layer-tab '+(x.id===active?'active':'')+'" data-map-layer="'+esc(x.id)+'">'+esc(x.publicName||x.name)+'</button>';}).join('')+'</div><div class="dy-legend-panel"><div class="dy-legend-heading"><div><b>'+esc(layer.publicName||layer.name)+'</b><small>Pembagian areal kebun</small></div><span class="dy-legend-total">'+layer.reportedTotalHa.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+' ha</span></div><div class="dy-object-list">'+items.map(function(item){return '<button type="button" class="dy-object-key" data-category="'+esc(item.category)+'"><i class="dy-object-swatch" style="background:'+esc(item.color||'#6baa91')+'"></i><span class="dy-object-copy"><b>'+esc(item.name)+'</b><small>'+item.featureCount+' bagian</small></span><span class="dy-object-area">'+fmtArea(item.areaHa)+'</span></button>';}).join('')+'</div></div>';
        if(layer.boundaryReceivedDate){var revisionLabel=document.createElement('p');revisionLabel.className='dy-location-status';revisionLabel.textContent='Batas diperbarui '+new Date(layer.boundaryReceivedDate+'T00:00:00+07:00').toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric'});legendEl.prepend(revisionLabel);}
        if(ethrelController)legendEl.prepend(ethrelController.panel);
        legendEl.prepend(locationStatus);
        var picker=legendEl.querySelector('.dy-gawangan-picker select');if(picker)picker.addEventListener('change',function(){var id=picker.value;if(!id)return;var layers=featureLayers[id]||[];if(layers.length){switchLayer(objectProperties[id].layerId);var bounds=L.latLngBounds([]);layers.forEach(function(l){bounds.extend(l.getBounds());});map.fitBounds(bounds,{padding:[30,30],maxZoom:19});layers[0].openPopup();}});
        legendEl.querySelectorAll('[data-map-layer]').forEach(function(btn){btn.addEventListener('click',function(){switchLayer(btn.getAttribute('data-map-layer'));});});
        legendEl.querySelectorAll('[data-category]').forEach(function(btn){btn.addEventListener('click',function(){var bounds=categoryBounds[btn.getAttribute('data-category')];if(!bounds||!bounds.isValid())return;groups[active].addTo(map);map.fitBounds(bounds,{padding:[36,36],maxZoom:18});document.querySelectorAll('.dy-object-key').forEach(function(x){x.classList.toggle('active',x===btn);});});});
        legendEl.querySelectorAll('[data-context]').forEach(function(btn){btn.addEventListener('click',function(){var target=btn.getAttribute('data-context');var selected=target==='objects'?groups[active]:target==='blocks'?contextLayers.blocks:target==='hkm'?contextLayers['ps-hkm']:target==='village'?contextLayers['desa-dayun']:null;if(selected){selected.addTo(map);map.fitBounds(selected.getBounds(),{padding:[28,28]});}});});
        renderMptsLegend();if(treeImports)treeImports.render();
        renderNanasLegend();
        var nav=document.createElement('div');nav.className='dy-sidebar-tabs';nav.setAttribute('role','group');nav.setAttribute('aria-label','Panel peta');nav.innerHTML=[['gawangan','Gawangan'],['work','Pekerjaan'],['mpts','MPTS']].map(function(t){return '<button type="button" data-sidebar-tab="'+t[0]+'" aria-pressed="'+(sidebarTab===t[0])+'">'+t[1]+'</button>';}).join('');legendEl.prepend(nav);legendEl.dataset.panel=sidebarTab;
        nav.querySelectorAll('button').forEach(function(b){b.addEventListener('click',function(){sidebarTab=b.dataset.sidebarTab;legendEl.dataset.panel=sidebarTab;nav.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});});});
        var shortcut=document.createElement('a');shortcut.className='dy-work-shortcut';shortcut.href='#dayun-field-work';shortcut.textContent='Buka pekerjaan bulan ini dan jadwal →';legendEl.appendChild(shortcut);
        if(hortiHost)legendEl.appendChild(hortiHost);
      }
      function switchLayer(id){if(!groups[id])return;if(id!==active)map.removeLayer(groups[active]);active=id;groups[active].addTo(map);renderLegend();map.fitBounds(groups[active].getBounds(),{padding:[24,24]});if(ethrelController)ethrelController.repaint();}
      groups[active].addTo(map);renderLegend();map.fitBounds(groups[active].getBounds(),{padding:[24,24]});setTimeout(function(){map.invalidateSize();map.fitBounds(groups[active].getBounds(),{padding:[24,24]});},120);
    }).catch(function(error){console.error(error);mapEl.innerHTML='<div class="dy-map-loading">Peta objek belum dapat dimuat.</div>';});
  }

  var DAYUN_LAT=0.5844,DAYUN_LON=102.009;
  function weatherLabel(code){return ({0:'Cerah',1:'Cerah berawan',2:'Berawan',3:'Mendung',45:'Berkabut',48:'Kabut tebal',51:'Gerimis ringan',53:'Gerimis',55:'Gerimis lebat',61:'Hujan ringan',63:'Hujan sedang',65:'Hujan lebat',80:'Hujan setempat',81:'Hujan sedang',82:'Hujan lebat',95:'Hujan petir',96:'Hujan petir',99:'Hujan petir'})[Number(code)]||'Cuaca berubah';}
  function weatherIcon(code){code=Number(code);if(code===0)return '☀';if(code<=3)return '☁';if(code===45||code===48)return '≋';if(code>=95)return '⚡';return '☂';}
  function dayunNum(value,digits){return new Intl.NumberFormat('id-ID',{maximumFractionDigits:digits==null?1:digits}).format(Number(value)||0);}
  function renderDayunWeather(weather){
    var target=document.getElementById('dayun-weather-current');if(!target)return;
    var current=weather.current||{},daily=weather.daily||{},hourly=weather.hourly||{};
    target.innerHTML='<div class="dy-weather-main"><span class="dy-weather-icon">'+weatherIcon(current.weather_code)+'</span><div><small>Saat ini di areal agroforestri</small><strong>'+dayunNum(current.temperature_2m,1)+' °C</strong><span>'+weatherLabel(current.weather_code)+'</span></div></div><div class="dy-weather-facts"><article><small>Kelembapan</small><strong>'+dayunNum(current.relative_humidity_2m,0)+'%</strong></article><article><small>Angin</small><strong>'+dayunNum(current.wind_speed_10m,1)+' km/jam</strong></article><article><small>Hujan saat ini</small><strong>'+dayunNum(current.precipitation,1)+' mm</strong></article></div>';
    var now=Date.now(),hourRows=(hourly.time||[]).map(function(time,index){return {time:time,code:hourly.weather_code[index],temp:hourly.temperature_2m[index],chance:hourly.precipitation_probability[index],rain:hourly.precipitation[index],wind:hourly.wind_speed_10m[index]};}).filter(function(row){return new Date(row.time+':00+07:00').getTime()>=now-3600000;}).filter(function(_,index){return index%3===0;}).slice(0,8);
    var hourlyEl=document.getElementById('dayun-hourly-forecast');if(hourlyEl)hourlyEl.innerHTML=hourRows.map(function(row){var date=new Date(row.time+':00+07:00'),label=new Intl.DateTimeFormat('id-ID',{weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(date);return '<article><time>'+label+' WIB</time><span class="dy-forecast-icon">'+weatherIcon(row.code)+'</span><strong>'+weatherLabel(row.code)+'</strong><span>Peluang hujan '+dayunNum(row.chance,0)+'%</span><span>'+dayunNum(row.rain,1)+' mm · '+dayunNum(row.temp,0)+' °C</span><small>Angin '+dayunNum(row.wind,1)+' km/jam</small></article>';}).join('');
    var rows=(daily.time||[]).slice(0,7).map(function(date,index){return {date:date,code:daily.weather_code[index],min:daily.temperature_2m_min[index],max:daily.temperature_2m_max[index],rain:daily.precipitation_sum[index]};});
    document.getElementById('dayun-weather-forecast').innerHTML=rows.map(function(row){var day=new Intl.DateTimeFormat('id-ID',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Jakarta'}).format(new Date(row.date+'T12:00:00+07:00'));return '<article><span class="dy-forecast-icon">'+weatherIcon(row.code)+'</span><small>'+day+'</small><strong>'+weatherLabel(row.code)+'</strong><span>'+dayunNum(row.min,0)+'–'+dayunNum(row.max,0)+' °C</span><span>Hujan '+dayunNum(row.rain,1)+' mm</span></article>';}).join('');
    document.getElementById('dayun-weather-updated').textContent=current.time?'Model cuaca diperbarui '+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(new Date(current.time+':00+07:00'))+' WIB':'';
  }
  function dayunDateKey(date){return date.toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}).replaceAll('-','');}
  function renderDayunRain(payload,cached){
    var values=payload&&payload.properties&&payload.properties.parameter&&payload.properties.parameter.PRECTOTCORR||{};
    var rows=Object.entries(values).map(function(entry){return {date:entry[0],rain:Number(entry[1])};}).filter(function(row){return Number.isFinite(row.rain)&&row.rain>=0;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    if(!rows.length)throw new Error('Data hujan belum tersedia');
    var total=function(days){return rows.slice(-days).reduce(function(sum,row){return sum+row.rain;},0);},latest=rows[rows.length-1].date,iso=latest.slice(0,4)+'-'+latest.slice(4,6)+'-'+latest.slice(6,8);
    document.getElementById('dayun-rain-7d').textContent=dayunNum(total(7),1)+' mm';
    document.getElementById('dayun-rain-30d').textContent=dayunNum(total(30),1)+' mm';
    document.getElementById('dayun-rain-note').textContent='Estimasi NASA POWER sampai '+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(iso+'T12:00:00+07:00'))+(cached?' · data tersimpan':'')+'. Nilai ini mewakili titik kebun, bukan alat ukur lapangan.';
  }
  function boundedFetch(url){var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},12000);return fetch(url,{signal:controller.signal}).finally(function(){clearTimeout(timer);});}
  function retryButton(id,callback){var host=document.getElementById(id),btn=document.createElement('button');btn.type='button';btn.textContent='Coba lagi';btn.className='dy-calc-button';btn.addEventListener('click',function(){btn.disabled=true;callback();});host.appendChild(btn);}
  async function initDayunWeather(){
    if(!document.getElementById('dayun-weather-current'))return;
    var weatherKey='yg-dayun-weather-v2',rainKey='yg-dayun-rain-v1';
    try{
      var stored=JSON.parse(localStorage.getItem(weatherKey)||'null'),weather;
      if(stored&&(navigator.onLine===false||Date.now()-stored.savedAt<1800000))weather=stored.data;
      else{try{var response=await boundedFetch('https://api.open-meteo.com/v1/forecast?latitude='+DAYUN_LAT+'&longitude='+DAYUN_LON+'&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=7&timezone=Asia%2FJakarta');if(!response.ok)throw new Error('Cuaca tidak tersedia');weather=await response.json();try{localStorage.setItem(weatherKey,JSON.stringify({savedAt:Date.now(),data:weather}));}catch(_){}}catch(error){if(!stored)throw error;weather=stored.data;weather._usingStored=true;}}
      renderDayunWeather(weather);
      if(stored&&(navigator.onLine===false||weather._usingStored)){var updated=document.getElementById('dayun-weather-updated');if(updated)updated.textContent='Cuaca tersimpan · pembaruan jaringan belum tersedia · '+fmtUpdatedAt(new Date(stored.savedAt).toISOString());}
    }catch(error){document.getElementById('dayun-weather-current').innerHTML='<div class="dy-weather-loading">Cuaca kebun sementara belum dapat dimuat.</div>';retryButton('dayun-weather-current',initDayunWeather);}

  }

  function monthLabel(value){return new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(value+'T12:00:00+07:00'));}
  function rainDate(value,withYear){return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:withYear?'numeric':undefined,timeZone:'Asia/Jakarta'}).format(new Date(value+'T12:00:00+07:00'));}
  function renderDayunRainHistory(payload){
    var values=payload&&payload.properties&&payload.properties.parameter&&payload.properties.parameter.PRECTOTCORR||{};
    var rows=Object.entries(values).map(function(entry){var k=entry[0],v=Number(entry[1]);return {key:k,date:k.slice(0,4)+'-'+k.slice(4,6)+'-'+k.slice(6,8),rain:v};}).filter(function(row){return Number.isFinite(row.rain)&&row.rain>=0;}).sort(function(a,b){return a.key.localeCompare(b.key);});
    if(!rows.length)throw new Error('Riwayat hujan belum tersedia');
    var monthly={};rows.forEach(function(row){var key=row.date.slice(0,7);monthly[key]=(monthly[key]||0)+row.rain;});
    var sumLast=function(days){return rows.slice(-days).reduce(function(sum,row){return sum+row.rain;},0);};
    var dryStreak=0;for(var di=rows.length-1;di>=0&&rows[di].rain<1;di--)dryStreak++;
    var peak=rows.reduce(function(best,row){return row.rain>best.rain?row:best;},rows[0]);
    var monthEntries=Object.entries(monthly),currentMonth=monthEntries[monthEntries.length-1],previousMonth=monthEntries[monthEntries.length-2],currentDays=rows.filter(function(r){return r.date.slice(0,7)===currentMonth[0];}).length,previousDays=rows.filter(function(r){return r.date.slice(0,7)===previousMonth[0];}).length,comparison=previousMonth&&previousMonth[1]&&currentDays&&previousDays?(((currentMonth[1]/currentDays)-(previousMonth[1]/previousDays))/(previousMonth[1]/previousDays))*100:null;
    var kpis=[['7 hari',dayunNum(sumLast(7),1)+' mm'],['30 hari',dayunNum(sumLast(30),1)+' mm'],['Sejak 1 Juli',dayunNum(sumLast(rows.length),1)+' mm'],['Hari kering beruntun',dryStreak+' hari'],['Hujan tertinggi',dayunNum(peak.rain,1)+' mm'],['Rerata harian vs bulan lalu',comparison==null?'Belum cukup data':(comparison>=0?'+':'')+dayunNum(comparison,0)+'%']];
    document.getElementById('dayun-rain-kpis').innerHTML=kpis.map(function(item,index){return '<article><small>'+item[0]+'</small><strong>'+item[1]+'</strong>'+(index===4?'<span>'+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(peak.date+'T12:00:00+07:00'))+'</span>':'')+'</article>';}).join('');
    var recent7=sumLast(7),status=dryStreak>=7?'Periode kering perlu perhatian':recent7>=100?'Kondisi sangat basah':recent7>=50?'Kondisi cukup basah':'Hujan relatif rendah';
    var guidance=dryStreak>=7?['Periksa kelembapan tanah dan kebutuhan penyiraman pada tanaman muda.','Tingkatkan kewaspadaan terhadap bahan bakar kering dan sumber api.']:recent7>=100?['Periksa genangan, drainase, dan akses kebun sebelum kegiatan lapangan.','Tunda pemupukan apabila hujan lebat masih berpeluang terjadi.']:recent7>=50?['Kondisi air umumnya mendukung tanaman; periksa lokasi yang mudah tergenang.','Sesuaikan pemupukan dan penyemprotan dengan prakiraan per jam.']:['Periksa kelembapan tanah sebelum pemupukan dan penanaman.','Gunakan prakiraan per jam untuk menentukan kebutuhan penyiraman.'];
    document.getElementById('dayun-field-guidance').innerHTML='<div><span>RINGKASAN KONDISI</span><h3>'+status+'</h3><p>Berdasarkan estimasi hujan tujuh hari terakhir dan jumlah hari kering berturut-turut.</p></div><ul>'+guidance.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul>';
    document.getElementById('dayun-rain-months').innerHTML=Object.entries(monthly).map(function(entry){return '<article><small>'+monthLabel(entry[0]+'-01')+'</small><strong>'+dayunNum(entry[1],1)+' mm</strong><span>'+rows.filter(function(r){return r.date.slice(0,7)===entry[0]&&r.rain>=1;}).length+' hari hujan ≥1 mm</span></article>';}).join('');
    var first=rows[0].date,last=rows[rows.length-1].date,periodEl=document.getElementById('dayun-rain-chart-period');
    if(periodEl)periodEl.textContent=rainDate(first,true)+'–'+rainDate(last,true);
    var max=Math.max.apply(null,rows.map(function(row){return row.rain;})),chartH=242,base=184,top=18,left=42,chartEl=document.getElementById('dayun-rain-chart'),available=Math.max(0,(chartEl.parentElement&&chartEl.parentElement.clientWidth||0)-24),width=Math.max(760,available),plotWidth=width-left-18,step=plotWidth/Math.max(rows.length,1),barW=Math.max(3,Math.min(12,step*.72)),scale=max?((base-top)/max):1;
    var grid=[0,.25,.5,.75,1].map(function(part){var value=max*part,y=base-value*scale;return '<line x1="'+left+'" y1="'+y+'" x2="'+(width-12)+'" y2="'+y+'" stroke="#dce7e1" stroke-width="1"/><text x="'+(left-7)+'" y="'+(y+3)+'" text-anchor="end" fill="#66776f" font-size="9">'+dayunNum(value,0)+'</text>';}).join('');
    var bars=rows.map(function(row,index){var height=row.rain*scale,x=left+index*step+(step-barW)/2,y=base-height,label=rainDate(row.date,true)+': '+dayunNum(row.rain,1)+' mm';return '<rect x="'+x+'" y="'+y+'" width="'+barW+'" height="'+Math.max(height,row.rain>0?1:0)+'" rx="2" fill="#1687a7" tabindex="0" role="img" aria-label="'+label+'"><title>'+label+'</title></rect>';}).join('');
    var dateTicks=[];rows.forEach(function(row,index){if(index%7!==0&&index!==rows.length-1)return;var x=left+index*step+step/2;dateTicks.push('<line x1="'+x+'" y1="'+base+'" x2="'+x+'" y2="'+(base+4)+'" stroke="#81968c" stroke-width="1"/><text x="'+x+'" y="202" text-anchor="middle" fill="#52675e" font-size="9">'+rainDate(row.date,false)+'</text>');});
    chartEl.innerHTML='<svg viewBox="0 0 '+width+' '+chartH+'" width="'+width+'" height="'+chartH+'" aria-label="Grafik curah hujan harian Dayun, '+rainDate(first,true)+' sampai '+rainDate(last,true)+'">'+grid+'<line x1="'+left+'" y1="'+base+'" x2="'+(width-12)+'" y2="'+base+'" stroke="#9db3a8" stroke-width="1"/>'+bars+dateTicks.join('')+'<text x="'+left+'" y="225" fill="#52675e" font-size="10" font-weight="700">Tanggal pengamatan</text></svg>';
    var total=rows.reduce(function(sum,row){return sum+row.rain;},0);
    document.getElementById('dayun-rain-history-note').textContent='Estimasi NASA POWER pada titik kebun · '+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(first+'T12:00:00+07:00'))+'–'+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(last+'T12:00:00+07:00'))+' · Total periode '+dayunNum(total,1)+' mm. Nilai mewakili estimasi satelit, bukan alat ukur lapangan.';
  }
  async function initDayunRainHistory(){
    if(!document.getElementById('dayun-rain-chart'))return;
    var key='yg-dayun-rain-history-202607-v1',stored=null;try{stored=JSON.parse(localStorage.getItem(key)||'null');}catch(_){}
    try{
      var payload;if(stored&&(navigator.onLine===false||Date.now()-stored.savedAt<21600000))payload=stored.data;
      else{try{var end=new Date(),response=await boundedFetch('https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR&community=AG&longitude='+DAYUN_LON+'&latitude='+DAYUN_LAT+'&start=20260701&end='+dayunDateKey(end)+'&format=JSON');if(!response.ok)throw new Error('Riwayat hujan tidak tersedia');payload=await response.json();try{localStorage.setItem(key,JSON.stringify({savedAt:Date.now(),data:payload}));}catch(_){}}catch(error){if(!stored)throw error;payload=stored.data;}}
      renderDayunRainHistory(payload);
      if(navigator.onLine===false&&stored){var rainNote=document.getElementById('dayun-rain-history-note');if(rainNote)rainNote.textContent+=' Mode offline; data terakhir tersimpan '+fmtUpdatedAt(new Date(stored.savedAt).toISOString())+'.';}
    }catch(error){document.getElementById('dayun-rain-months').innerHTML='<div class="dy-weather-loading">Riwayat curah hujan sementara belum dapat dimuat.</div>';document.getElementById('dayun-rain-kpis').textContent='Indikator hujan belum tersedia.';document.getElementById('dayun-rain-chart-period').textContent='Data belum tersedia.';document.getElementById('dayun-rain-history-note').textContent='Periksa jaringan atau coba lagi.';retryButton('dayun-rain-months',initDayunRainHistory);}
  }

  function initLanding(data){
    var eyebrow=document.querySelector('.dy-hero .dy-eyebrow');if(eyebrow)eyebrow.textContent='APRIL Group · Yayasan Gambut · Kampung Dayun';
    document.getElementById('dayun-outcomes').innerHTML=data.outcomes.map(function(x,i){return '<article class="dy-card"><div class="dy-number">0'+(i+1)+'</div><h3>'+esc(x.title)+'</h3><p>'+esc(x.description)+'</p></article>';}).join('');
    var months=[
      {number:1,label:'Okt 2026'},{number:2,label:'Nov 2026'},{number:3,label:'Des 2026'},
      {number:4,label:'Jan 2027'},{number:5,label:'Feb 2027'},{number:6,label:'Mar 2027'},
      {number:7,label:'Apr 2027'},{number:8,label:'Mei 2027'},{number:9,label:'Jun 2027'},
      {number:10,label:'Jul 2027'},{number:11,label:'Agu 2027'},{number:12,label:'Sep 2027'}
    ];
    var states={planned:{label:'Direncanakan; realisasi belum dilaporkan',symbol:'●'},in_progress:{label:'Sedang dikerjakan',symbol:'◐'},completed:{label:'Sudah terlaksana',symbol:'✓'}};
    document.getElementById('dayun-timeline').innerHTML='<div class="dy-workplan-scroll" role="region" aria-label="Tahapan 24 kegiatan Oktober 2026 sampai September 2027, dapat digeser" tabindex="0"><table class="dy-workplan"><thead><tr><th scope="col">Kegiatan utama</th>'+months.map(function(month){return '<th scope="col">Bulan '+month.number+' · '+month.label+'</th>';}).join('')+'</tr></thead><tbody>'+data.timeline.map(function(item){var group=(data.timelineObjectives||[]).find(function(g){return g.codes[0]===item.code;});return (group?'<tr class="dy-workplan-objective"><th colspan="'+(months.length+1)+'">'+esc(group.title)+'</th></tr>':'')+'<tr><th scope="row"><button class="dy-workplan-activity" type="button" data-dayun-activity="'+esc(item.code)+'" data-dayun-schedule="'+esc(months.filter(function(month){return item.months.includes(month.number);}).map(function(month){return month.label;}).join(', '))+'" aria-haspopup="dialog">'+(item.code?'<b>'+esc(item.code)+'</b>':'')+'<span>'+esc(item.title)+'</span>'+(item.target?'<small>'+esc(item.target)+'</small>':'')+'</button></th>'+months.map(function(month){var scheduled=item.months.indexOf(month.number)!==-1;if(!scheduled)return '<td></td>';var progress=item.progress&&item.progress[month.number],key=progress&&states[progress.status]?progress.status:'planned',state=states[key],label=state.label+' · '+month.label,href=progress&&typeof progress.evidence==='string'&&/^#[a-z0-9-]+$/.test(progress.evidence)?progress.evidence:null;return '<td class="scheduled dy-status-'+key+'" data-progress-status="'+key+'">'+(href?'<a class="dy-workplan-status-link" href="'+esc(href)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+state.symbol+'</a>':'<span aria-label="'+esc(label)+'" title="'+esc(label)+'">'+state.symbol+'</span>')+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div><div class="dy-workplan-note dy-workplan-status-legend" aria-label="Keterangan status pelaksanaan"><span><i class="dy-status-completed"></i>✓ Sudah terlaksana</span><span><i class="dy-status-in_progress"></i>◐ Sedang dikerjakan</span><span><i class="dy-status-planned"></i>● Rencana; belum dilaporkan</span><small>Warna berdasarkan hasil yang sudah dilaporkan, bukan pergantian bulan. Klik simbol untuk melihat capaian.</small></div>';
    if(window.YG_I18N)window.YG_I18N.translateElement(document.getElementById('dayun-timeline'));
    initDayunMap(data);
    initDayunWeather();
  }
  function initWhenNear(sectionId,callback){
    var section=document.getElementById(sectionId),started=false;
    if(!section)return;
    function start(){if(started)return;started=true;callback();}
    if(!('IntersectionObserver' in window)){setTimeout(start,1200);return;}
    var observer=new IntersectionObserver(function(entries){
      if(entries.some(function(entry){return entry.isIntersecting;})){observer.disconnect();start();}
    },{rootMargin:'500px 0px'});
    observer.observe(section);
  }
  var spatialDataPromise=page==='map'?loadDayunSpatialData():null;
  window.DayunDataSource.fetchJSON('data/dayun-program.json?v=20261208-wp2').then(function(data){
    data.objects=[];
    if(page==='map'){
      initDayunMap(data,spatialDataPromise);
      initWhenNear('cuaca-kebun',initDayunWeather);
      initWhenNear('riwayat-hujan',initDayunRainHistory);
    }else initLanding(data);
  }).catch(function(error){console.error(error);toast(error.message);});
})();


