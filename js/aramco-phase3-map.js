(function(){
  'use strict';
  var allowed=['Buruk Bakul','Kelapa Pati','Sepahat','Tanjung Kuras'];
  var requested=new URLSearchParams(location.search).get('village')||'';
  var village=allowed.find(function(name){return name.toLowerCase()===requested.trim().toLowerCase();})||'Buruk Bakul';
  var report='https://drive.google.com/file/d/1DFxyFC3X1VsLqCjhi_IqkhPE9CiEh4sD/view?usp=drivesdk';
  var map=L.map('phase1-map',{zoomControl:true});
  var satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'}).addTo(map);
  var street=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'});
  L.control.layers({'Citra satelit':satellite,'Peta jalan':street},null,{collapsed:false}).addTo(map);
  function num(value){return Number(value)||0;}
  function fmt(value,digits){return new Intl.NumberFormat('id-ID',{minimumFractionDigits:digits||0,maximumFractionDigits:digits||0}).format(value);}
  function fmtArea(value){var number=num(value);return fmt(number,Number.isInteger(number)?0:3);}
  function esc(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

  function linkedPhotoMarkup(p){
    var photos=(window.YG_ARAMCO_PHOTO_TIMELINE||[]).filter(function(x){return x.objectId===p.Object_ID;}).sort(function(a,b){return a.date.localeCompare(b.date);});
    if(!photos.length)return '';
    return '<section aria-label="Galeri foto objek"><h4>Dokumentasi lokasi · '+photos.length+' foto</h4>'+photos.slice().reverse().map(function(photo){
      var source=photo.imageUrl||'https://drive.google.com/file/d/'+encodeURIComponent(photo.fileId)+'/view';
      var thumb=photo.imageUrl||'https://drive.google.com/thumbnail?id='+encodeURIComponent(photo.fileId)+'&sz=w900';
      var date=new Date(photo.date+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
      return '<figure style="margin:12px 0"><a href="'+esc(source)+'" target="_blank" rel="noopener"><img src="'+esc(thumb)+'" alt="'+esc(photo.caption)+'" style="display:block;width:100%;height:180px;object-fit:contain;background:#edf3ef" loading="lazy"></a><figcaption>'+esc(date)+' · '+esc(photo.stage)+'</figcaption></figure>';
    }).join('')+'</section><a href="aramco-photo-timeline.html?objectId='+encodeURIComponent(p.Object_ID)+'" target="_blank" rel="noopener">Lihat linimasa foto objek →</a><br>';
  }

  document.title='Polygon '+village+' · Aramco Fase 3 | YG GeoPortal';
  document.getElementById('phase-map-title').textContent='Area rehabilitasi '+village;
  document.getElementById('phase-map-location').textContent=village+(village==='Tanjung Kuras'?', Kabupaten Siak':', Kabupaten Bengkalis')+' · Juli 2025–Desember 2026';
  document.getElementById('phase-map-village').textContent=village;
  document.getElementById('phase-map-heading').textContent='Polygon rehabilitasi Fase 3 · '+village;
  document.getElementById('phase-map-legend-label').textContent='Area rehabilitasi Aramco Fase 3 · '+village;
  fetch('data/area_mangrove.geojson?v=20260825-phase3-village-maps1',{cache:'no-store'}).then(function(response){if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).then(function(data){
    var features=(data.features||[]).filter(function(feature){var p=feature.properties||{};return /^phase\s*iii$/i.test(String(p.Ket||'').trim())&&String(p.Desa||'').trim().toLowerCase()===village.toLowerCase();});
    var colors={'Buruk Bakul':'#55d49b','Kelapa Pati':'#00b8de','Sepahat':'#ffbf3f','Tanjung Kuras':'#a97be8'},color=colors[village];
    var layer=L.geoJSON({type:'FeatureCollection',features:features},{style:{color:color,weight:3,fillColor:color,fillOpacity:.3},onEachFeature:function(feature,polygon){var p=feature.properties||{};polygon.bindPopup('<div class="phase-map-popup"><h3>'+esc(p.Nama_Objek||('Polygon '+village))+'</h3><dl><dt>Desa</dt><dd>'+esc(p.Desa||village)+'</dd><dt>Fase</dt><dd>'+esc(p.Ket||'Phase III')+'</dd><dt>Tahun</dt><dd>'+esc(p.Tahun||'—')+'</dd><dt>Luas</dt><dd>'+fmtArea(p.Luas_Ha)+' ha</dd><dt>Penanaman</dt><dd>'+fmt(num(p.Jumlah_Bib))+' mangrove</dd><dt>ID objek</dt><dd>'+esc(p.Object_ID||'—')+'</dd></dl>'+linkedPhotoMarkup(p)+'<a href="'+report+'" target="_blank" rel="noopener noreferrer">Buka evidence laporan ↗</a></div>',{maxWidth:340,maxHeight:420});}}).addTo(map);
    var area=features.reduce(function(sum,f){return sum+num((f.properties||{}).Luas_Ha);},0),trees=features.reduce(function(sum,f){return sum+num((f.properties||{}).Jumlah_Bib);},0);
    document.getElementById('phase-map-polygons').textContent=fmt(features.length);
    document.getElementById('phase-map-area').textContent=fmtArea(area)+' ha';
    window.YG_ARAMCO_PHASE3.ready.then(d=>{const v=d.villages.find(v=>v.name===village);document.getElementById('phase-map-seedlings').textContent=fmt(window.YG_ARAMCO_PHASE3.villageCount(v));});
    document.getElementById('phase-map-status').textContent=features.length+' polygon '+village+' ditampilkan · desa dan fase lain disembunyikan';
    if(layer.getBounds().isValid())map.fitBounds(layer.getBounds(),{padding:[35,35],maxZoom:16});else map.setView([1.45,102.07],11);
    if(village==='Tanjung Kuras'){window.YG_ARAMCO_PHASE3.ready.then(d=>{const node=document.createElement('section');node.className='phase-map-summary';const v=d.villages.find(v=>v.name===village),count=window.YG_ARAMCO_PHASE3.villageCount(v);node.innerHTML='<h3>'+esc(d.activity.date)+' · '+fmt(d.activity.seedlings)+' seedlings</h3><p>'+fmt(count)+' / '+fmt(v.target)+' seedlings · '+(count/v.target*100).toFixed(2)+'% · Completed</p><p>'+esc(d.monitoring.cohortStatus)+'</p><a href="aramco-activity.html?activity='+d.activity.id+'">Open planting activity and photographs →</a>';document.getElementById('phase-map-status').after(node);});}
    if(village==='Buruk Bakul'){
      fetch('https://yg-webgis-public-data-staging.yg-webgis-public-data-worker.workers.dev/snapshots/current/objects.json',{cache:'no-store'}).then(function(response){if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).then(function(objects){
        var event=(objects.features||[]).find(function(feature){return String((feature.properties||{}).Object_ID||'')==='COMMUNITY-YG-20260725-213658-266';});
        if(!event||!event.geometry)return;
        var p=event.properties||{},eventTrees=100,marker=L.geoJSON(event,{pointToLayer:function(feature,latlng){return L.circleMarker(latlng,{radius:9,color:'#fff',weight:3,fillColor:'#ffbf3f',fillOpacity:1});},onEachFeature:function(feature,point){point.bindPopup('<div class="phase-map-popup"><h3>Planting Event · '+fmt(eventTrees)+' bibit</h3><dl><dt>Tanggal</dt><dd>8 Juli 2026</dd><dt>Lokasi</dt><dd>Buruk Bakul</dd><dt>Jenis tanaman</dt><dd>'+esc(p.Jenis_Tanaman||'Mangrove')+'</dd><dt>Peserta</dt><dd>'+fmt(num(p.Jumlah_Peserta))+' orang</dd><dt>ID objek</dt><dd>'+esc(p.Object_ID||'—')+'</dd></dl><a href="webgis.html?object='+encodeURIComponent(p.Object_ID||'')+'" target="_blank" rel="noopener noreferrer">Buka evidence planting event ↗</a></div>',{maxWidth:360});point.bindTooltip('Planting Event · '+fmt(eventTrees)+' bibit',{direction:'top'});}}).addTo(map);
        // The event is already included in the canonical village establishment total.
        window.YG_ARAMCO_PHASE3.ready.then(d=>{document.getElementById('phase-map-seedlings').textContent=fmt(window.YG_ARAMCO_PHASE3.villageCount(d.villages.find(v=>v.name===village)));});
        document.getElementById('phase-map-status').textContent=features.length+' polygon ('+fmt(trees)+' bibit) + 1 titik penanaman ('+fmt(eventTrees)+' bibit) · total '+fmt(trees+eventTrees);
        var combined=layer.getBounds();marker.eachLayer(function(point){if(point.getLatLng)combined.extend(point.getLatLng());});if(combined.isValid())map.fitBounds(combined,{padding:[35,35],maxZoom:15});
      }).catch(function(error){console.warn('Planting event belum dapat dimuat',error);});
    }
  }).catch(function(error){map.setView([1.45,102.07],11);document.getElementById('phase-map-status').textContent='Polygon belum dapat dimuat';console.error(error);});
})();
