(function () {
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbxUe4QyBvSiL9UJsL-nsJ5XrohDabwqhYYR9q5CTgLYiW1ZCfVy429iMlpU-lCDUSvvRg/exec';
  var PROGRAMS = window.YG_DAYUN_NANAS_FERTILIZER_PROGRAMS || {};
  var ACTIVITY_GROUPS = [
    { label: 'Sensus dan dokumentasi', activities: ['Sensus tanaman', 'Sensus bibit', 'Pembaruan foto'] },
    { label: 'Penanaman dan penyisipan', activities: ['Penanaman', 'Penyisipan'] },
    { label: 'Pemeliharaan tanaman', activities: ['Pemupukan', 'Penyiangan', 'Pengendalian HPT'] },
    { label: 'Pembungaan dan produksi', activities: ['Ethrel', 'Panen'] },
    { label: 'Observasi lapangan', activities: ['Monitoring umum'] }
  ];
  var ACTIVITY_META = {
    'Sensus tanaman': { cluster: 'Sensus dan dokumentasi', panel: 'dm-panel-census' },
    'Sensus bibit': { cluster: 'Sensus dan dokumentasi', panel: 'dm-panel-seedling' },
    'Pembaruan foto': { cluster: 'Sensus dan dokumentasi', panel: 'dm-panel-photo' },
    'Penanaman': { cluster: 'Penanaman dan penyisipan', panel: 'dm-panel-establishment' },
    'Penyisipan': { cluster: 'Penanaman dan penyisipan', panel: 'dm-panel-establishment' },
    'Pemupukan': { cluster: 'Pemeliharaan tanaman' },
    'Penyiangan': { cluster: 'Pemeliharaan tanaman', panel: 'dm-panel-weeding' },
    'Pengendalian HPT': { cluster: 'Pemeliharaan tanaman', panel: 'dm-panel-hpt' },
    'Ethrel': { cluster: 'Pembungaan dan produksi', panel: 'dm-panel-ethrel', crop: 'NANAS' },
    'Panen': { cluster: 'Pembungaan dan produksi', panel: 'dm-panel-harvest' },
    'Monitoring umum': { cluster: 'Observasi lapangan', panel: 'dm-panel-observation' }
  };

  var form = document.getElementById('dm-form');
  var select = document.getElementById('dm-object');
  var crop = document.getElementById('dm-crop');
  var activity = document.getElementById('dm-activity');
  var feedback = document.getElementById('dm-feedback');
  var submit = document.getElementById('dm-submit');
  var photos = document.getElementById('dm-photos');
  var featuresById = {};
  var detailsById = {};
  var currentArea = 0;
  var CENSUS_CROPS = ['NANAS','RAMBUTAN','ASAM KANDIS','NANGKA','PETAI','JENGKOL','TERONG','CABAI','BALANGERAN'];

  function $(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character];
    });
  }
  function numberValue(id) { return $(id).value === '' ? null : Number($(id).value); }
  function fmt(value, digits) {
    return Number(value).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: digits == null ? 2 : digits });
  }
  function today() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }); }
  function normalizeCrop(value) { return String(value || '').trim().toLocaleUpperCase('id-ID'); }
  function isNanasFertilizing() { return activity.value === 'Pemupukan' && normalizeCrop(crop.value) === 'NANAS'; }
  function isNanasHarvest() { return activity.value === 'Panen' && normalizeCrop(crop.value) === 'NANAS'; }
  function isRiskWeather(value) { return ['Hujan lebat', 'Baru selesai hujan', 'Lahan tergenang', 'Angin kuat'].indexOf(value) >= 0; }
  function setFeedback(message, type) {
    feedback.textContent = message;
    feedback.className = 'dm-feedback' + (type ? ' is-' + type : '');
  }
  function jsonp(url) {
    return new Promise(function (resolve, reject) {
      var callback = 'ygDayunSubmit_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      var script = document.createElement('script');
      var timer = setTimeout(function () { cleanup(); reject(Error('Waktu konfirmasi server habis.')); }, 10000);
      function cleanup() {
        clearTimeout(timer);
        script.remove();
        try { delete window[callback]; } catch (_) {}
      }
      window[callback] = function (data) { cleanup(); resolve(data); };
      script.onerror = function () { cleanup(); reject(Error('Konfirmasi server tidak dapat dimuat.')); };
      script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + encodeURIComponent(callback) + '&t=' + Date.now();
      document.head.appendChild(script);
    });
  }
  function polygonGeometry(features) {
    var polygons = [];
    (features || []).forEach(function (feature) {
      var geometry = feature.geometry || {};
      if (geometry.type === 'Polygon') polygons.push(geometry.coordinates);
      if (geometry.type === 'MultiPolygon') polygons = polygons.concat(geometry.coordinates || []);
    });
    if (!polygons.length) return null;
    return polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons };
  }
  function selectedCropRecord() {
    var record = detailsById[select.value];
    return (record && record.crops || []).find(function (item) {
      return normalizeCrop(item.crop) === normalizeCrop(crop.value);
    }) || null;
  }
  function clearTechnicalFields() {
    Array.prototype.forEach.call(document.querySelectorAll('.dm-activity-panel input,.dm-activity-panel select,.dm-activity-panel textarea,.dm-sop-panel input,.dm-sop-panel select,.dm-sop-panel textarea'), function (field) {
      if (field.id === 'dm-fert-phase') field.value = 'phase1';
      else if (field.id === 'dm-ethrel-variety') field.value = 'Queen';
      else field.value = '';
    });
    $('dm-fert-materials').innerHTML = '';
    $('dm-fert-deviation-wrap').hidden = true;
  }
  function populateCrops() {
    var record = detailsById[select.value];
    var crops = record && record.crops || [];
    var names=crops.map(function(item){return normalizeCrop(item.crop);});
    CENSUS_CROPS.forEach(function(name){if(names.indexOf(name)<0)names.push(name);});
    crop.disabled = !select.value;
    crop.innerHTML = '<option value="">Pilih komoditas yang diperiksa</option>' + names.map(function (name) { return '<option value="' + esc(name) + '">' + esc(name) + (crops.some(function(item){return normalizeCrop(item.crop)===name;})?' · tercatat':' · belum tercatat') + '</option>'; }).join('');
    $('dm-crop-note').textContent = 'Komoditas baru dapat dipilih untuk sensus; jumlah tidak pernah diisi otomatis.';
    populateActivities();
  }
  function activityAllowed(name) {
    var meta = ACTIVITY_META[name] || {};
    return !meta.crop || meta.crop === normalizeCrop(crop.value);
  }
  function populateActivities() {
    var previous = activity.value;
    var enabled = Boolean(crop.value);
    activity.disabled = !enabled;
    if (!enabled) {
      activity.innerHTML = '<option value="">Pilih komoditas terlebih dahulu</option>';
      syncActivityForm();
      return;
    }
    activity.innerHTML = '<option value="">Pilih jenis kegiatan</option>' + ACTIVITY_GROUPS.map(function (group) {
      var options = group.activities.filter(activityAllowed).map(function (name) {
        return '<option value="' + esc(name) + '">' + esc(name) + '</option>';
      }).join('');
      return options ? '<optgroup label="' + esc(group.label) + '">' + options + '</optgroup>' : '';
    }).join('');
    if (previous && activityAllowed(previous)) activity.value = previous;
    $('dm-activity-note').textContent = normalizeCrop(crop.value) === 'NANAS'
      ? 'Kegiatan dikelompokkan menurut tahapan budidaya nanas.'
      : 'Ethrel hanya ditampilkan untuk komoditas nanas.';
    syncActivityForm();
  }
  function updateObject() {
    var id = select.value;
    var features = featuresById[id] || [];
    var record = detailsById[id];
    var properties = features[0] && features[0].properties || {};
    var block = String(properties.block || record && record.block || '-');
    if (block !== '-' && block.toLowerCase().indexOf('blok ') !== 0) block = 'Blok ' + block;
    currentArea = Number(properties.sourceGawanganAreaHa || properties.areaHa || 0);
    $('dm-object-note').textContent = id ? block + ' · luas ' + fmt(currentArea, 2) + ' ha' : 'Pilih polygon yang dikerjakan.';
    clearTechnicalFields();
    populateCrops();
    autoReference();
  }

  function renderFertilizerMaterials(force){
    var phase=PROGRAMS[$('dm-fert-phase').value];if(!phase)return;
    if(!force&&$('dm-fert-materials').children.length)return;
    $('dm-fert-phase-note').textContent=phase.note+' '+phase.time+'.';
    $('dm-fert-materials').innerHTML=phase.materials.map(function(m){return '<article class="dm-fert-material" data-material="'+esc(m.id)+'"><header><strong>'+esc(m.name)+'</strong><small>'+m.amount+' '+m.unit+' per 600 tanaman</small></header><label>Realisasi ('+m.unit+') *<input class="dm-fert-actual" type="number" min="0" step="any" required></label><label>Sisa bahan ('+m.unit+')<input class="dm-fert-remaining" type="number" min="0" step="any"></label><p class="dm-fert-status"></p></article>';}).join('');
    document.querySelectorAll('.dm-fert-actual,.dm-fert-remaining').forEach(function(i){i.addEventListener('input',updateFertilizerStatus);});updateFertilizerStatus();
  }
  function fertilizerSnapshot(){
    var phaseId=$('dm-fert-phase').value,phase=PROGRAMS[phaseId],population=Number($('dm-fert-population').value||0);
    if(!phase)return {materials:[],deviation:false};
    var materials=Array.from(document.querySelectorAll('.dm-fert-material')).map(function(card){
      var m=phase.materials.find(function(m){return m.id===card.dataset.material;}),input=card.querySelector('.dm-fert-actual'),remaining=card.querySelector('.dm-fert-remaining'),actual=input.value===''?null:Number(input.value),expected=m.amount*population/600;
      var status=actual===null?'Belum diisi':!population?'Populasi belum diisi':Math.abs(actual-expected)<=Math.max(.001,expected*.001)?'Sesuai acuan':'Berbeda dari acuan';
      return {id:m.id,name:m.name,unit:m.unit,sopAmountPer600:m.amount,sopTotal:expected,actualAmount:actual,actualKg:m.unit==='kg'?actual:null,remainingAmount:remaining.value===''?null:Number(remaining.value),remainingKg:m.unit==='kg'&&remaining.value!==''?Number(remaining.value):null,actualGramPerPlant:m.unit==='kg'&&population&&actual!==null?actual*1000/population:null,status:status};
    });
    var ph=numberValue('dm-fert-ph'),weather=$('dm-fert-weather').value,deviation=materials.some(function(m){return m.actualAmount!==null&&m.status!=='Sesuai acuan';})||isRiskWeather(weather)||ph!==null&&(ph<4.5||ph>6.5);
    return {sopId:'nanas-dayun-20261012-per600',phaseId:phaseId,phaseName:phase.name,phaseTime:phase.time,sopNote:phase.note,areaHa:currentArea,activePlantCount:population||null,soilPh:ph,weather:weather,method:$('dm-fert-method').value,supervisor:$('dm-fert-supervisor').value.trim(),materials:materials,deviation:deviation,deviationReason:$('dm-fert-deviation').value.trim(),withinSop:!deviation};
  }
  function updateFertilizerStatus(){
    if(!isNanasFertilizing())return;var snapshot=fertilizerSnapshot();
    snapshot.materials.forEach(function(m,i){var el=document.querySelectorAll('.dm-fert-status')[i];if(el){el.textContent=!$('dm-fert-population').matches(':valid')||!$('dm-fert-population').value?'Isi jumlah tanaman aktif dengan bilangan bulat positif untuk melihat kebutuhan acuan.':m.status+' · kebutuhan acuan '+fmt(m.sopTotal,3)+' '+m.unit;el.className='dm-fert-status '+(m.status==='Sesuai acuan'?'is-ok':'is-warning');}});
    $('dm-fert-deviation-wrap').hidden=!snapshot.deviation;$('dm-fert-deviation').required=snapshot.deviation;
    $('dm-fert-summary').textContent='Catat realisasi sesuai satuan setiap bahan. Terusi dalam SDM belum dikonversi ke kg; data menunggu pemeriksaan admin.';
  }
  function setPanelRequired(activePanelId) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-required="true"]'), function (field) {
      field.required = Boolean(activePanelId && field.closest('#' + activePanelId));
    });
  }
  function updateHarvestFields() {
    var nanasHarvest = isNanasHarvest();
    var mainCrop = nanasHarvest && $('dm-harvest-cycle').value === 'Panen utama';
    var retained = mainCrop && $('dm-ratoon-status').value === 'Dipertahankan untuk ratoon';
    $('dm-harvest-cycle-wrap').hidden = !nanasHarvest;
    $('dm-ratoon-plan').hidden = !mainCrop;
    $('dm-ratoon-fields').hidden = !retained;
    $('dm-harvest-cycle').required = nanasHarvest;
    $('dm-harvest-unit').disabled = nanasHarvest;
    if (nanasHarvest) $('dm-harvest-unit').value = 'buah';
    $('dm-ratoon-status').required = mainCrop;
    ['dm-ratoon-mother-stands', 'dm-ratoon-shoot-count', 'dm-ratoon-start-date'].forEach(function (id) { $(id).required = retained; });
    if (retained && !$('dm-ratoon-start-date').value) $('dm-ratoon-start-date').value = $('dm-date').value;
  }
  function suggestTechnicalValues() {
    if (!$('dm-weed-area').value && currentArea) $('dm-weed-area').value = Number(currentArea.toFixed(2));
    if (!$('dm-generic-fert-area').value && currentArea) $('dm-generic-fert-area').value = Number(currentArea.toFixed(2));
  }
  var selectedTree=null;
function autoReference(){
var record=detailsById[select.value],c=(record&&record.crops||[]).find(function(x){return normalizeCrop(x.crop)===normalizeCrop(crop.value);}),g=c&&($('dm-cohort').value?(c.plantingCohorts||[]).find(function(x){return x.period===$('dm-cohort').value;}):null);
var n=g?g.plantedCount:c?(c.populationCensus&&c.populationCensus.livingPlantCount!=null?c.populationCensus.livingPlantCount:c.vegetationCount):null;
var host=$('dm-auto-reference');if(!host)return;
host.textContent=(selectedTree?'Pohon '+selectedTree.pointId+' · '+selectedTree.species+' · kondisi sebelumnya: '+selectedTree.condition+'. ':'')+(n!=null?'Populasi acuan '+fmt(n)+' tanaman'+(g?' · kelompok '+g.period:' · periksa tanggal sensus/sumber')+'. ':'Populasi acuan belum tersedia. ')+'Hasil pemeriksaan dan realisasi bahan diisi sesuai kegiatan terbaru.';
if(isNanasFertilizing()){
  var field=$('dm-fert-population');
  if(Number.isSafeInteger(Number(n))&&Number(n)>0){
    if(field.value==='')field.value=Number(n);
  }else{
    host.textContent+=' Masukkan jumlah aktual tanaman nanas aktif dalam bilangan bulat.';
  }
  updateFertilizerStatus();
}
}
function syncActivityForm() {
    var name = activity.value;
    var meta = ACTIVITY_META[name] || {};
    var panelId = meta.panel || '';
    var nanasFertilizer = isNanasFertilizing();
    if (name === 'Pemupukan') panelId = nanasFertilizer ? 'dm-fertilizer-panel' : 'dm-panel-generic-fertilizer';
    Array.prototype.forEach.call(document.querySelectorAll('.dm-activity-panel,.dm-sop-panel'), function (panel) { panel.hidden = panel.id !== panelId; });
    $('dm-activity-intro').hidden = Boolean(panelId);
    setPanelRequired(panelId);
    ['dm-fert-phase', 'dm-fert-population', 'dm-fert-weather', 'dm-fert-method', 'dm-fert-supervisor'].forEach(function (id) { $(id).required = nanasFertilizer; });
    Array.prototype.forEach.call(document.querySelectorAll('.dm-fert-actual'), function (field) { field.required = nanasFertilizer; });
    if (!nanasFertilizer) $('dm-fert-deviation').required = false;
    var needsPhoto = ['Sensus tanaman', 'Sensus bibit', 'Pembaruan foto', 'Pemupukan', 'Pengendalian HPT', 'Ethrel', 'Panen'].indexOf(name) >= 0;
    photos.required = needsPhoto;
    $('dm-photo-label').textContent = needsPhoto ? '(wajib untuk kegiatan ini, maksimal 3)' : '(opsional, maksimal 3)';
    $('dm-fert-area').value = currentArea ? fmt(currentArea, 2) + ' ha' : '—';
    if (name === 'Penanaman' || name === 'Penyisipan') {
      var insertion = name === 'Penyisipan';
      $('dm-establishment-title').textContent = insertion ? 'Data penyisipan tanaman' : 'Data penanaman';
      $('dm-est-count-label').textContent = insertion ? 'Jumlah tanaman disisipkan *' : 'Jumlah ditanam *';
      $('dm-est-reason-wrap').hidden = !insertion;
      $('dm-est-spacing-wrap').hidden = insertion;
      $('dm-est-reason').required = insertion;
      if (!insertion) $('dm-planting-date').value = $('dm-date').value;
    }
    updateHarvestFields();
    suggestTechnicalValues();
    if (nanasFertilizer) renderFertilizerMaterials(false);
    autoReference();
  }

  function activitySnapshot() {
    var name = activity.value;
    if (name === 'Sensus tanaman') return { livingPlantCount: numberValue('dm-census-living'), deadPlantCount: numberValue('dm-census-dead'), emptySpotCount: numberValue('dm-census-empty'), censusMethod: $('dm-census-method').value, plantingDate: $('dm-census-planting-date').value, counter: $('dm-census-counter').value.trim(), exactCount: true };
    if (name === 'Sensus bibit') return { readySeedlingCount: numberValue('dm-seed-ready'), immatureSeedlingCount: numberValue('dm-seed-immature'), damagedSeedlingCount: numberValue('dm-seed-damaged'), allocatedSeedlingCount: numberValue('dm-seed-allocated'), seedlingSourceType: $('dm-seed-source-type').value.trim(), exactCount: true };
    if (name === 'Pembaruan foto') return { condition: $('dm-photo-condition').value, focus: $('dm-photo-focus').value.trim() };
    if (name === 'Penanaman' || name === 'Penyisipan') return { plantingDate: $('dm-planting-date').value, plantCount: numberValue('dm-est-count'), spacing: $('dm-est-spacing').value.trim(), seedlingSource: $('dm-est-source').value.trim(), replacementReason: name === 'Penyisipan' ? $('dm-est-reason').value.trim() : '' };
    if (name === 'Penyiangan') return { treatedAreaHa: numberValue('dm-weed-area'), method: $('dm-weed-method').value, weedCondition: $('dm-weed-level').value, workerCount: numberValue('dm-weed-workers') };
    if (name === 'Pengendalian HPT') return { affectedPlantCount: numberValue('dm-hpt-count'), severity: $('dm-hpt-severity').value, symptoms: $('dm-hpt-symptom').value.trim(), controlAction: $('dm-hpt-control').value.trim(), material: $('dm-hpt-material').value.trim() };
    if (name === 'Ethrel') { var ethrelWeather=$('dm-ethrel-weather').value; return { pineappleVariety: 'Queen', treatedPlantCount: numberValue('dm-ethrel-count'), solutionLiters: numberValue('dm-ethrel-solution'), ethrelProductMl: numberValue('dm-ethrel-product'), method: $('dm-ethrel-method').value, plantReadiness: $('dm-ethrel-readiness').value, weather: ethrelWeather, weatherSuitability: ethrelWeather === 'Cerah' || ethrelWeather === 'Berawan' ? 'Perlu konfirmasi tajuk kering dan prakiraan per jam' : 'Perlu pemeriksaan ketidaksesuaian cuaca', requiresTechnicalReview: true }; }
    if (name === 'Panen') { var retainedRatoon=isNanasHarvest()&&$('dm-harvest-cycle').value==='Panen utama'&&$('dm-ratoon-status').value==='Dipertahankan untuk ratoon'; return { harvestCycle: isNanasHarvest() ? $('dm-harvest-cycle').value : '', harvestCount: numberValue('dm-harvest-count'), unit: $('dm-harvest-unit').value, totalWeightKg: numberValue('dm-harvest-weight'), dominantGrade: $('dm-harvest-grade').value, destination: $('dm-harvest-destination').value.trim(), ratoonStatus: isNanasHarvest() && $('dm-harvest-cycle').value === 'Panen utama' ? $('dm-ratoon-status').value : '', ratoonMotherStands: retainedRatoon?numberValue('dm-ratoon-mother-stands'):null, ratoonShootCount: retainedRatoon?numberValue('dm-ratoon-shoot-count'):null, ratoonStartDate: retainedRatoon?$('dm-ratoon-start-date').value:'', ratoonDiscardedCount: retainedRatoon?numberValue('dm-ratoon-discarded-count'):null }; }
    if (name === 'Monitoring umum') return { observedPlantCount: numberValue('dm-observation-count'), condition: $('dm-observation-condition').value, focus: $('dm-observation-focus').value.trim() };
    if (name === 'Pemupukan' && !isNanasFertilizing()) return { treatedAreaHa: numberValue('dm-generic-fert-area'), targetPlantCount: numberValue('dm-generic-fert-count'), material: $('dm-generic-fert-material').value.trim(), method: $('dm-generic-fert-method').value, supervisor: $('dm-generic-fert-supervisor').value.trim() };
    return {};
  }
  function compatibilityFields(details, fertilizer) {
    var name = activity.value;
    if (fertilizer) return { quantity: null, unit: '', material: fertilizer.materials.map(function (item) { return item.name + ' ' + fmt(item.actualAmount, 3) + ' '+item.unit+' (' + item.status + ')'; }).join(' · '), condition: '' };
    if (name === 'Sensus tanaman') return { quantity: details.livingPlantCount, unit: 'batang hidup', material: details.censusMethod, condition: 'Sensus terverifikasi admin' };
    if (name === 'Sensus bibit') return { quantity: details.readySeedlingCount, unit: 'bibit siap tanam', material: details.seedlingSourceType, condition: 'Sensus bibit' };
    if (name === 'Pembaruan foto') return { quantity: null, unit: '', material: details.focus, condition: details.condition };
    if (name === 'Penanaman' || name === 'Penyisipan') return { quantity: details.plantCount, unit: 'batang', material: details.seedlingSource, condition: '' };
    if (name === 'Penyiangan') return { quantity: details.treatedAreaHa, unit: 'ha', material: details.method, condition: details.weedCondition };
    if (name === 'Pengendalian HPT') return { quantity: details.affectedPlantCount, unit: 'batang', material: details.material || details.controlAction, condition: details.severity };
    if (name === 'Ethrel') return { quantity: details.treatedPlantCount, unit: 'batang', material: 'Ethrel ' + details.ethrelProductMl + ' ml dalam ' + details.solutionLiters + ' liter larutan · nenas Queen', condition: details.plantReadiness };
    if (name === 'Panen') return { quantity: details.harvestCount, unit: details.unit, material: details.destination, condition: details.dominantGrade };
    if (name === 'Monitoring umum') return { quantity: details.observedPlantCount, unit: 'batang', material: details.focus, condition: details.condition };
    return { quantity: details.targetPlantCount, unit: 'batang', material: details.material, condition: '' };
  }
  function dateAfterDays(dateValue, days) {
    var date = new Date(dateValue + 'T00:00:00Z');
    if (Number.isNaN(date.getTime())) return '';
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }
  function followUpRecommendation(details, eventDate) {
    var name = activity.value;
    var recommendation = { source: 'system', requiresAdminConfirmation: true, action: '', windowDaysMin: 0, windowDaysMax: 0 };
    if (name === 'Sensus tanaman') Object.assign(recommendation, { action: 'Admin memeriksa kesesuaian hitungan, identitas gawangan, dan foto bukti.', windowDaysMin: 0, windowDaysMax: 7 });
    else if (name === 'Sensus bibit') Object.assign(recommendation, { action: 'Admin memeriksa klasifikasi bibit dan potensi alokasi faktual.', windowDaysMin: 0, windowDaysMax: 7 });
    else if (name === 'Pembaruan foto') Object.assign(recommendation, { action: 'Bandingkan dokumentasi dengan pembaruan bulan berikutnya.', windowDaysMin: 25, windowDaysMax: 35 });
    else if (name === 'Penanaman') Object.assign(recommendation, { action: 'Periksa daya hidup dan kondisi awal tanaman baru.', windowDaysMin: 7, windowDaysMax: 14 });
    else if (name === 'Penyisipan') Object.assign(recommendation, { action: 'Periksa keberhasilan hidup tanaman sisipan dan kebutuhan penyisipan ulang.', windowDaysMin: 7, windowDaysMax: 14 });
    else if (name === 'Pemupukan') Object.assign(recommendation, { action: 'Periksa respons tanaman serta gejala kekurangan atau kelebihan unsur.', windowDaysMin: 14, windowDaysMax: 21 });
    else if (name === 'Penyiangan') Object.assign(recommendation, { action: 'Nilai kembali pertumbuhan gulma dan kebutuhan pemeliharaan lanjutan.', windowDaysMin: 21, windowDaysMax: 30 });
    else if (name === 'Pengendalian HPT') {
      var severe = details.severity === 'Berat';
      var medium = details.severity === 'Sedang';
      Object.assign(recommendation, { action: 'Evaluasi perkembangan serangan dan efektivitas tindakan pengendalian.', windowDaysMin: severe ? 2 : medium ? 5 : 7, windowDaysMax: severe ? 3 : medium ? 7 : 14 });
    } else if (name === 'Ethrel') Object.assign(recommendation, { action: 'Periksa keseragaman respons pembungaan setelah aplikasi ethrel.', windowDaysMin: 30, windowDaysMax: 45 });
    else if (name === 'Panen' && details.ratoonStatus === 'Dipertahankan untuk ratoon') Object.assign(recommendation, { action: 'Periksa keberhasilan tumbuh tunas ratoon, pilih tunas produktif, dan perbarui populasinya.', windowDaysMin: 14, windowDaysMax: 21 });
    else if (name === 'Panen') Object.assign(recommendation, { action: 'Perbarui sisa buah siap panen dan rencana panen berikutnya.', windowDaysMin: 7, windowDaysMax: 14 });
    else Object.assign(recommendation, { action: 'Tinjau kembali temuan lapangan dan tentukan tindakan yang diperlukan.', windowDaysMin: 7, windowDaysMax: 14 });
    recommendation.windowStartDate = dateAfterDays(eventDate, recommendation.windowDaysMin);
    recommendation.windowEndDate = dateAfterDays(eventDate, recommendation.windowDaysMax);
    return recommendation;
  }
  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(Error('Foto gagal dibaca.')); };
      reader.onload = function () {
        var image = new Image();
        image.onerror = function () { reject(Error('Format foto tidak didukung.')); };
        image.onload = function () {
          var max = 1600;
          var scale = Math.min(1, max / Math.max(image.width, image.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve({ name: file.name.replace(/\.[^.]+$/, '.jpg'), dataUrl: canvas.toDataURL('image/jpeg', 0.82) });
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  async function pollSubmission(id) {
    for (var attempt = 0; attempt < 25; attempt += 1) {
      await new Promise(function (resolve) { setTimeout(resolve, attempt ? 1000 : 500); });
      var result = await jsonp(API + '?page=report-submission-status&clientSubmissionId=' + encodeURIComponent(id));
      if (result && result.pending) continue;
      return result;
    }
    throw Error('Penyimpanan belum terkonfirmasi. Periksa Antrean Laporan Tim.');
  }

  var currentDate = today();
  $('dm-date').value = currentDate;
  $('dm-date').max = currentDate;
  $('dm-planting-date').max = currentDate;
  $('dm-ratoon-start-date').max = currentDate;
  Promise.all([
    window.DayunDataSource.fetchJSON('data/dayun-map.geojson?v=20260916-objectid1'),
    window.DayunDataSource.fetchJSON('data/dayun-gawangan-details.json?v=20260917-all-profiles2')
  ]).then(function (results) {
    (results[0].features || []).forEach(function (feature) {
      var properties = feature.properties || {};
      if (properties.category !== 'Gawangan Tanam' || !properties.objectId) return;
      (featuresById[properties.objectId] || (featuresById[properties.objectId] = [])).push(feature);
    });
    (results[1].objects || []).forEach(function (item) { detailsById[item.objectId] = item; });
    var ids = Object.keys(featuresById).sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); });
    select.innerHTML = '<option value="">Pilih Blok–Gawangan</option>' + ids.map(function (id) {
      var record = detailsById[id];
      var label = id.replace('DAYUN-GT-', '');
      return '<option value="' + esc(id) + '">' + esc(label + (record && record.crops.length ? ' · ' + record.crops.map(function (item) { return item.crop; }).join(', ') : ' · data belum tersedia')) + '</option>';
    }).join('');
    var requested = new URLSearchParams(location.search).get('object');
    if (requested && featuresById[requested]) { select.value = requested; updateObject();
      var params=new URLSearchParams(location.search),cohort=params.get('cohort'),phase=params.get('phase');
      var point=params.get('point');
      if(point)fetch('data/dayun-mpts-monitoring.geojson').then(function(r){return r.json();}).then(function(d){var f=(d.features||[]).find(function(f){return f.properties.pointId===point;});if(!f||!(f.properties.spatialMatches||[]).includes(select.value))return;selectedTree=f.properties;crop.value=normalizeCrop(selectedTree.species);populateActivities();activity.value=params.get('activity')==='Penyisipan'?'Penyisipan':'Monitoring umum';syncActivityForm();}).catch(function(){setFeedback('Data pohon belum dapat dimuat; periksa pilihan gawangan.','error');});
      if(cohort&&/^\d{4}-\d{2}$/.test(cohort))$('dm-cohort').value=cohort;
      if(phase&&['phase1','phase2','phase3','ethrel'].indexOf(phase)>=0){crop.value='NANAS';populateActivities();activity.value=phase==='ethrel'?'Ethrel':'Pemupukan';if(phase!=='ethrel')$('dm-fert-phase').value=phase;syncActivityForm();}
    }
  }).catch(function (error) {
    select.innerHTML = '<option value="">Data gawangan gagal dimuat</option>';
    setFeedback(error.message, 'error');
  });

  select.addEventListener('change', function(){selectedTree=null;updateObject();autoReference();});
  $('dm-cohort').addEventListener('change',function(){$('dm-fert-population').value='';autoReference();});
  crop.addEventListener('change', function () { clearTechnicalFields(); activity.value = ''; populateActivities(); autoReference(); });
  activity.addEventListener('change', syncActivityForm);
  $('dm-harvest-cycle').addEventListener('change', updateHarvestFields);
  $('dm-ratoon-status').addEventListener('change', updateHarvestFields);
  $('dm-fert-phase').addEventListener('change', function () { renderFertilizerMaterials(true); });
  ['dm-fert-population', 'dm-fert-ph', 'dm-fert-weather', 'dm-fert-method'].forEach(function (id) { $(id).addEventListener('input', updateFertilizerStatus); $(id).addEventListener('change', updateFertilizerStatus); });
  $('dm-date').addEventListener('change', function () { if (activity.value === 'Penanaman') $('dm-planting-date').value = this.value; if (isNanasHarvest() && $('dm-ratoon-status').value === 'Dipertahankan untuk ratoon') $('dm-ratoon-start-date').value = this.value; });
  photos.addEventListener('change', function () { var count = this.files.length; $('dm-photo-note').textContent = count > 3 ? 'Terlalu banyak foto. Pilih maksimal 3 foto.' : count ? count + ' foto dipilih dan akan dikompresi.' : 'Foto dikompresi sebelum dikirim.'; });
  form.addEventListener('reset', function () { setTimeout(function () { $('dm-date').value = today(); select.value = ''; currentArea = 0; populateCrops(); setFeedback('Form dibersihkan.'); }, 0); });
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    var id = select.value;
    var eventDate = $('dm-date').value;
    var reporter = $('dm-reporter').value.trim();
    var organization = $('dm-organization').value.trim();
    var phone = $('dm-phone').value.trim();
    var email = $('dm-email').value.trim();
    if ($('dm-website').value) return;
    updateFertilizerStatus();
    if (!crop.value || !activity.value) { setFeedback('Pilih komoditas dan jenis kegiatan sebelum mengirim laporan.', 'error'); return; }
    if (!form.reportValidity()) return;
    if (!phone && !email) { setFeedback('Isi email atau nomor WhatsApp agar admin dapat menghubungi pelapor untuk verifikasi.', 'error'); $('dm-phone').focus(); return; }
    if (phone && phone.replace(/\D/g, '').length < 8) { setFeedback('Periksa nomor WhatsApp. Gunakan minimal 8 angka.', 'error'); $('dm-phone').focus(); return; }
    if($('dm-cohort').value&&$('dm-cohort').value>eventDate.slice(0,7)){setFeedback('Bulan tanam kelompok tidak boleh setelah tanggal kegiatan.','error');return;}
    var details = activitySnapshot();
    if (details.plantingDate && details.plantingDate > eventDate) { setFeedback('Tanggal tanam tidak boleh lebih baru daripada tanggal kegiatan.', 'error'); $('dm-planting-date').focus(); return; }
    if (photos.files.length > 3) { setFeedback('Pilih maksimal 3 foto kegiatan.', 'error'); photos.focus(); return; }
    if (photos.required && photos.files.length < 1) { setFeedback('Minimal satu foto wajib untuk verifikasi kegiatan ini.', 'error'); photos.focus(); return; }
    var targetFeatures = featuresById[id] || [];
    var geometry = polygonGeometry(targetFeatures);
    var properties = targetFeatures[0] && targetFeatures[0].properties || {};
    if (!geometry) { setFeedback('Geometri gawangan tidak ditemukan.', 'error'); return; }
    submit.disabled = true;
    submit.textContent = 'Mengirim…';
    setFeedback('Menyiapkan data dan foto untuk dikirim.');
    try {
      var files = Array.from(photos.files || []);
      var images = await Promise.all(files.map(compressPhoto));
      var fertilizer = isNanasFertilizing() ? fertilizerSnapshot() : null;
      var compatible = compatibilityFields(details, fertilizer);
      var meta = ACTIVITY_META[activity.value] || {};
      var recommendation = followUpRecommendation(details, eventDate);
      var info = { schemaVersion: 'dayun-monitoring-v8', pointId: selectedTree&&selectedTree.pointId||null, sourceTree: selectedTree, cohortPeriod: $('dm-cohort').value, monitoringType: 'Agroforestri Dayun', activityCluster: meta.cluster || '', activityType: activity.value, crop: crop.value, eventDate: eventDate, plantingDate: details.plantingDate || '', recordKey: [select.value,eventDate,activity.value,crop.value,$('dm-cohort').value,isNanasFertilizing()?$('dm-fert-phase').value:''].join('|'), condition: compatible.condition, quantity: compatible.quantity, unit: compatible.unit, material: compatible.material, activityDetails: details, followUpRecommendation: recommendation, notes: $('dm-notes').value.trim(), fertilizer: fertilizer };
      var clientId = 'dayun-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
      var payload = { clientSubmissionId: clientId, reportType: 'Monitoring', name: reporter, organization: organization, email: email, phone: phone, province: 'Riau', regency: 'Siak', district: 'Dayun', village: 'Dayun', locationName: 'Gawangan ' + id.replace('DAYUN-GT-', ''), title: activity.value + ' ' + info.crop + ' · ' + id.replace('DAYUN-GT-', ''), activityDate: eventDate, description: info.notes, oldInformation: JSON.stringify(detailsById[id] || {}), proposedInformation: JSON.stringify(info), geometryType: geometry.type, geometryGeoJSON: JSON.stringify(geometry), targetLayerId: 'dayun_gawangan', targetLayerLabel: 'Gawangan Agroforestri Dayun', targetSourceType: 'dayun_gawangan', targetObjectId: id, targetFeatureProperties: JSON.stringify(Object.assign({}, properties, { Object_ID: id, objectId: id })), proposedChanges: JSON.stringify({ monitoring: info }), images: images, documents: [] };
      await fetch(API, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ payload: JSON.stringify(payload) }) });
      var result = await pollSubmission(clientId);
      if (!result || !result.ok) throw Error(result && result.message || 'Data gagal disimpan.');
      setFeedback('Tersimpan sebagai Menunggu Verifikasi. ID laporan: ' + result.reportId + '. Data belum tampil ke publik sampai disetujui admin.', 'success');
      form.reset();
      select.value = id;
      updateObject();
    } catch (error) {
      setFeedback(error.message || 'Pengiriman gagal.', 'error');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Kirim untuk verifikasi';
    }
  });
}());
