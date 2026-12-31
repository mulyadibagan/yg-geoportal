(function(){
  'use strict';

  var BASE='https://script.google.com/macros/s/AKfycbxUe4QyBvSiL9UJsL-nsJ5XrohDabwqhYYR9q5CTgLYiW1ZCfVy429iMlpU-lCDUSvvRg/exec';
  var API=BASE+'?page=public-reports';
  var OBJECTS_API=BASE+'?page=objects';
  var SNAPSHOT_URL='https://yg-webgis-public-data-staging.yg-webgis-public-data-worker.workers.dev/snapshots/current/dashboard.json';
  var CALLBACK='ygMonitoringDashboardCallback';
  var OBJECTS_CALLBACK='ygMonitoringObjectsCallback';
var LEGACY_OBJECT_ALIASES={
  'area_mangrove:auto:1281388060':'MANGROVE-KELAPA-PATI-PHASE-III-001',
  'area_mangrove:auto:1674337344':'MANGROVE-KELAPA-PATI-PHASE-III-001',
  'MANGROVE-KELAPA-PATI-PHASE-III-2026-001':'MANGROVE-KELAPA-PATI-PHASE-III-001',
  'area_mangrove:auto:613256434':'MANGROVE-BURUK-BAKUL-PHASE-II-001',
  'MANGROVE-BURUK-BAKUL-PHASE-II-2024-001':'MANGROVE-BURUK-BAKUL-PHASE-II-001',
  'area_mangrove:auto:374024597':'MANGROVE-BURUK-BAKUL-2025-001',
  'MANGROVE-BURUK-BAKUL-PHASE-III-2025-001':'MANGROVE-BURUK-BAKUL-2025-001',
  'area_mangrove:auto:56906758':'MANGROVE-BURUK-BAKUL-2025-002',
  'MANGROVE-BURUK-BAKUL-PHASE-III-2025-002':'MANGROVE-BURUK-BAKUL-2025-002',
  'MANGROVE-BURUK-BAKUL-PHASE-III-2025-003':'MANGROVE-BURUK-BAKUL-2025-003',
  'area_mangrove:auto:1732351650':'MANGROVE-SEPAHAT-2025-001',
  'area_mangrove:auto:1601647125':'MANGROVE-SEPAHAT-2025-001',
  'MANGROVE-SEPAHAT-PHASE-III-2025-001':'MANGROVE-SEPAHAT-2025-001',
  'MANGROVE-TANJUNG-KURAS-PHASE-III-2026-001':'MANGROVE-TANJUNG-KURAS-2026-001'
};
  var REPORT_CORRECTIONS={
    'YG-20260717-205241-378':{aliveCount:2730,deadOrDamagedCount:600,survivalPercent:82}
  };
  var records=[],groups=[],masterObjects=[],aramcoEvidenceOpened=false;
  var monitorMap=null,monitorMapLayer=null,presetApplied=false;
  var CLUSTER_MODES=['object','village','reporter','donor','phase'];
  var list=document.getElementById('monitor-list');

  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function parseJSON(v){if(!v)return{};if(typeof v==='object')return v;try{return JSON.parse(v);}catch(e){return{};}}
  function dateValue(v){
    var text=String(v||'').trim();
    var dayFirst=text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    var d=dayFirst
      ? new Date(Date.UTC(Number(dayFirst[3]),Number(dayFirst[2])-1,Number(dayFirst[1]),Number(dayFirst[4]||0),Number(dayFirst[5]||0),Number(dayFirst[6]||0)))
      : new Date(v||0);
    return isNaN(d.getTime())?new Date(0):d;
  }
  function fmtDate(v){var d=dateValue(v);return d.getTime()?d.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}):'—';}
  function fmtSubmitDateTime(v){
    var d=dateValue(v);
    return d.getTime()?d.toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Jakarta'})+' WIB':'—';
  }
  function recordOrderTime(record){
    return dateValue(record&&record.submittedAt||record&&record.date).getTime();
  }
  function submitDateKey(value){
    var d=dateValue(value);
    if(!d.getTime())return'';
    var parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Jakarta'}).formatToParts(d);
    var map={};parts.forEach(function(part){map[part.type]=part.value;});
    return map.year+'-'+map.month+'-'+map.day;
  }
  function fmtSubmitDay(value){
    var d=dateValue(value);
    return d.getTime()?d.toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}):'—';
  }
  function has(v){return v!==undefined&&v!==null&&v!==''&&!(typeof v==='number'&&isNaN(v));}
  function toLowerText(v){
    return String(v==null?'':v).trim().toLowerCase();
  }
  function parseMetricNumber(v){
    var matched=String(v==null?'':v).match(/-?\d[\d.,]*/);
    if(!matched)return null;
    var s=matched[0];
    var hasDot=s.indexOf('.')>-1;
    var hasComma=s.indexOf(',')>-1;
    if(hasDot&&hasComma){
      var lastDot=s.lastIndexOf('.');
      var lastComma=s.lastIndexOf(',');
      if(lastDot>lastComma){
        s=s.replace(/,/g,'');
      }else{
        s=s.replace(/\./g,'').replace(',','.');
      }
    }else if(hasComma){
      s=s.replace(',','.');
    }else if(hasDot){
      var parts=s.split('.');
      if(parts.length>1&&parts[parts.length-1].length===3){
        s=parts.join('');
      }
    }
    var n=Number(s);
    return isFinite(n)?n:null;
  }
  function num(v){
    return parseMetricNumber(v);
  }
  function parseAreaNumber(v){
    if(typeof v==='number')return isFinite(v)?v:null;
    var text=String(v==null?'':v).trim().replace(/\s/g,'');
    if(!text)return null;
    if(text.indexOf(',')>-1&&text.indexOf('.')>-1)text=text.replace(/\./g,'').replace(',','.');
    else if(text.indexOf(',')>-1)text=text.replace(',','.');
    text=text.replace(/[^0-9.-]/g,'');
    var number=Number(text);
    return isFinite(number)?number:null;
  }
  function keyText(v){
    var text=String(v||'').toLowerCase();
    if(text.normalize)text=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return text.replace(/[^a-z0-9]+/g,' ').trim();
  }

  function firstText(obj, keys){
    if(!obj||typeof obj!=='object')return'';
    for(var i=0;i<keys.length;i+=1){
      var value=obj[keys[i]];
      if(value===undefined||value===null)continue;
      var text=String(value).trim();
      if(text!=='')return text;
    }
    return'';
  }

  function getClusterMode(){
    var select=document.getElementById('monitor-cluster');
    var mode=select&&select.value||'object';
    return CLUSTER_MODES.indexOf(mode)>-1?mode:'object';
  }

  function clusterModeLabel(mode){
    if(mode==='village')return'Nama desa';
    if(mode==='reporter')return'Nama pelapor';
    if(mode==='donor')return'Donor';
    if(mode==='phase')return'Fase';
    return'Objek';
  }

  function clusterResultSuffix(mode){
    return'objek';
  }

  function clusterValueHelp(mode){
    if(mode==='village')return'Semua desa';
    if(mode==='reporter')return'Semua pelapor';
    if(mode==='donor')return'Semua donor';
    if(mode==='phase')return'Semua fase';
    return'Semua objek';
  }

  function getClusterValue(){
    var el=document.getElementById('monitor-cluster-value');
    return el?el.value:'';
  }

  function setClusterValueDefault(mode){
    var select=document.getElementById('monitor-cluster-value');
    if(!select)return;
    select.value='';
    select.dataset.mode=mode;
    if(mode==='object'){
      select.style.display='none';
      select.parentElement.style.display='none';
      return;
    }
    select.style.display='';
    select.parentElement.style.display='';
  }

  function clusterValueGroups(items,mode){
    var map={};
    if(mode==='object')return map;
    items.forEach(function(r){
      var key;
      var label;
      if(mode==='village'){
        key=r.villageKey||'';
        label=r.village||'Tanpa nama desa';
      }else if(mode==='reporter'){
        key=r.reporterKey||'';
        label=r.reporter||'Pelapor tidak disebut';
      }else if(mode==='donor'){
        key=r.donorKey||'';
        label=r.donor||'Donor belum ditautkan';
      }else if(mode==='phase'){
        key=r.phaseKey||'';
        label=r.phase||'Fase belum ditautkan';
      }
      if(!key)key='tanpa-identitas';
      map[key]=label;
    });
    return map;
  }

  function renderClusterValues(mode){
    var select=document.getElementById('monitor-cluster-value');
    if(!select)return;
    setClusterValueDefault(mode);
    if(mode==='object'){return;}
    var current=select.value;
    var entries=clusterValueGroups(records,mode);
    var keys=Object.keys(entries).sort();
    var placeholder='<option value="">'+clusterValueHelp(mode)+'</option>';
    select.innerHTML=placeholder+keys.map(function(k){
      return'<option value="'+esc(k)+'">'+esc(entries[k])+'</option>';
    }).join('');
    if(current){
      for(var i=0;i<select.options.length;i+=1){
        if(select.options[i].value===current){
          select.value=current;
          break;
        }
      }
    }
  }

  function driveId(url){
    var s=String(url||'');
    var m=s.match(/\/file\/d\/([A-Za-z0-9_-]+)/i)||s.match(/[?&]id=([A-Za-z0-9_-]+)/i);
    return m?m[1]:'';
  }
  function thumb(url){var id=driveId(url);return id?'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1200':url;}
  function original(url){var id=driveId(url);return id?'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/view':url;}
  function cleanPhotos(value){
    if(!value)return[];
    if(typeof value==='string'){
      try{value=JSON.parse(value);}
      catch(e){value=value.match(/https?:\/\/[^\s,;|]+/gi)||value.split(/\r?\n/);}
    }
    if(!Array.isArray(value))value=[value];
    return value.map(function(item){
      if(item&&typeof item==='object')item=item.url||item.webViewLink||item.fileUrl||item.src||'';
      return String(item||'').trim();
    }).filter(function(url,index,array){return /^https?:\/\//i.test(url)&&array.indexOf(url)===index;});
  }

  function typeOf(p,m){
    var id=[p.targetLayerId,m.monitoringType,p.targetLayerLabel].map(function(value){return String(value||'');}).join(' ').toLowerCase();
    if(id==='fdrs'||/water|muka air|fdrs/.test(id))return'Tinggi Muka Air/FDRS';
    if(/restorasi.*hutan|imbo putuih/.test(id))return'Restorasi Hutan';
    if(/restorasi.*gambut/.test(id))return'Restorasi Gambut';
    if(/area_mangrove|penanaman/.test(id))return'Penanaman Mangrove';
    if(/hutan.*mangrove/.test(id))return'Hutan Mangrove';
    if(/sekat/.test(id))return'Sekat Kanal';
    if(/apo|pemecah ombak/.test(id))return'APO';
    if(/nursery|pembibitan/.test(id))return'Pembibitan';
    if(/kopi|agroforestri/.test(id))return'Agroforestri/Kopi';
    return m.monitoringType||p.targetLayerLabel||'Monitoring Umum';
  }

  function waterStatus(cm){
    var n=num(cm);if(n===null)return null;
    if(n>=-20)return{key:'baik',label:'Sangat basah'};
    if(n>=-40)return{key:'waspada',label:'Perlu dipantau'};
    return{key:'masalah',label:'Waspada kering'};
  }

  function statusOf(p,m,type){
    if(type==='Tinggi Muka Air/FDRS'){var ws=waterStatus(m.waterTableCm);if(ws)return ws;}
    var text=String(m.condition||p.condition||p.description||'').toLowerCase();
    if(/rusak berat|hilang|kritis|tindak lanjut|kering parah|gagal/.test(text))return{key:'masalah',label:'Perlu tindak lanjut'};
    if(/sedang|rusak ringan|pantau|waspada|abrasi|hama/.test(text))return{key:'waspada',label:'Perlu dipantau'};
    return{key:'baik',label:m.condition||p.condition||'Baik/normal'};
  }

  function isMonitoringRecord(p){
    var typeKeys=[
      'reportType',
      'Report_Type',
      'type',
      'type_of_report',
      'jenisActivity',
      'jenis_aktivitas',
      'activityType',
      'activity_type',
      'jenis',
      'jenisLaporan',
      'jenis_laporan',
      'kategori',
      'category',
      'KATEGORI',
      'categoryName',
      'jenisDokumen'
    ];
    for(var i=0;i<typeKeys.length;i+=1){
      var text=toLowerText(p[typeKeys[i]]);
      if(!text)continue;
      if(text==='monitoring'||/monitoring|pemantauan/.test(text))return true;
    }
    var fields=['jenisLaporan','category','kategori','type','activityType','activity_type','type_of_report'];
    for(var j=0;j<fields.length;j+=1){
      var value=p[fields[j]];
      if(typeof value!=='string')continue;
      var normalized=toLowerText(value);
      if(/(^|[^a-z])monitoring([^a-z]|$)/.test(normalized)||/pemantauan/.test(normalized))return true;
    }
    return false;
  }

  function geometryKey(geometry){
    var bounds=[Infinity,Infinity,-Infinity,-Infinity];
    function visit(value){
      if(!Array.isArray(value))return;
      if(value.length>=2&&typeof value[0]==='number'&&typeof value[1]==='number'){
        bounds[0]=Math.min(bounds[0],value[0]);
        bounds[1]=Math.min(bounds[1],value[1]);
        bounds[2]=Math.max(bounds[2],value[0]);
        bounds[3]=Math.max(bounds[3],value[1]);
        return;
      }
      value.forEach(visit);
    }
    visit(geometry&&geometry.coordinates);
    return isFinite(bounds[0])?bounds.map(function(v){return v.toFixed(5);}).join(','):'';
  }

  function permanentId(value){
    var id=String(value||'').trim();
    if(!id||/:auto:/i.test(id)||/^MONITORING-/i.test(id))return'';
    return id;
  }

  function normalizeMaster(feature){
    var p=feature&&feature.properties||{};
    var id=permanentId(p.Object_ID||p.OBJECT_ID||p.objectId);
    if(!id)return null;
    var area=parseMetricNumber(p.Luas_Ha||p.Luas||p.areaHa||p.luas_ha);
    return{
      id:id,
      layer:keyText(p.Source_Layer||p.Layer_ID||p.layerId||p.Kategori),
      name:keyText(p.Nama_Objek||p.objectName||p.Nama||p.name),
      village:keyText(p.Desa||p.WADMKD||p.village),
      donor:firstText(p,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor']),
      phase:phaseOf(p),
      area:isFinite(area)&&area>0?area:null,
      bounds:geometryKey(feature&&feature.geometry)
    };
  }

  function phaseOf(source){
    source=source||{};
    var values=[source.Fase,source.fase,source.Ket,source.phase,source.Tahun,source.Object_ID,source.Nama_Objek];
    for(var i=0;i<values.length;i+=1){
      var text=String(values[i]||'').trim();
      var match=text.match(/(?:fase|phase)[\s_-]*([ivx]+|\d+)/i);
      if(match){
        var value=match[1].toUpperCase();
        var roman={I:'1',II:'2',III:'3',IV:'4',V:'5',VI:'6',VII:'7',VIII:'8',IX:'9',X:'10'};
        return'Fase '+(roman[value]||value);
      }
    }
    return'';
  }

  function verifiedMonitoringPhase(reportId,phase){
    if(String(reportId||'').trim()==='YG-20260819-192001-579')return'Fase 2';
    return phase;
  }

  function inferMonitoringDonor(p,targetProperties,type,title,village){
    var haystack=[title,village,p.locationName,p.district,p.regency,
      targetProperties.Nama_Objek,targetProperties.Kategori,type].join(' ').toLowerCase();
    if(/pematang duku/.test(haystack))return'Pan Pacific Conservation Foundation (PPCF)';
    if(/siarang[ -]?arang/.test(haystack))return'Pertamina Foundation';
    if(/pedekik|dayun|temiang/.test(haystack)&&/kopi|coffee|gambut|peat|fdrs|sekat kanal/.test(haystack))return'Global Environment Centre';
    if(/buruk bakul|kelapa ?pati|sepahat|tanjung kuras/.test(haystack)&&
      /mangrove|bakau|penanaman|rehabilitasi|monitoring/.test(haystack))return'Aramco Asia Singapore';
    return'';
  }

  function resolveMasterObject(p,targetProperties,feature,title,targetArea){
    var legacyId=String(p.targetObjectId||'').trim();
    if(LEGACY_OBJECT_ALIASES[legacyId])return LEGACY_OBJECT_ALIASES[legacyId];
    var direct=permanentId(
      targetProperties.Object_ID||targetProperties.OBJECT_ID||targetProperties.objectId||p.Object_ID
    );
    direct=LEGACY_OBJECT_ALIASES[direct]||direct;
    if(direct&&masterObjects.some(function(object){return object.id===direct;}))return direct;

    var layer=keyText(p.targetLayerId||p.targetLayerLabel||targetProperties.Source_Layer||targetProperties.Layer_ID);
    var village=keyText(p.village||targetProperties.Desa||targetProperties.WADMKD);
    var name=keyText(p.targetObjectName||p.locationName||title);
    var bounds=geometryKey(feature&&feature.geometry);
    var candidates=masterObjects.filter(function(object){
      if(layer&&object.layer&&object.layer!==layer)return false;
      if(village&&object.village&&object.village!==village)return false;
      return true;
    });

    var exactBounds=candidates.filter(function(object){return bounds&&object.bounds===bounds;});
    if(exactBounds.length===1)return exactBounds[0].id;

    if(isFinite(targetArea)&&targetArea>0){
      var exactArea=candidates.filter(function(object){
        return object.area!==null&&Math.abs(object.area-targetArea)<=Math.max(0.0002,targetArea*0.001);
      });
      if(exactArea.length===1)return exactArea[0].id;
    }

    var exactName=candidates.filter(function(object){return name&&object.name===name;});
    return exactName.length===1?exactName[0].id:'';
  }

  function normalize(feature,index){
    var p=feature&&feature.properties||{};
    if(!isMonitoringRecord(p))return null;
    var m=parseJSON(p.proposedInformation);
    if(!Object.keys(m).length)m=parseJSON(p.proposedChanges).monitoring||{};
    if(!Object.keys(m).length&&(
      p.Monitoring_Type||p.Kondisi||has(p.Survival)||has(p.Jumlah_Hidup)
    )){
      m={
        monitoringType:p.Monitoring_Type,
        condition:p.Kondisi,
        survivalPercent:p.Survival,
        aliveCount:p.Jumlah_Hidup,
        deadOrDamagedCount:p.Jumlah_Mati_Rusak,
        monitoredAreaHa:p.Luas_Terpantau_Ha,
        averageHeightCm:p.Tinggi_Rata_Rata_Cm,
        averageDiameterCm:p.Diameter_Rata_Rata_Cm,
        sedimentationCm:p.Sedimentasi_Cm,
        waterTableCm:p.Water_Table_Cm,
        threats:p.Ancaman,
        notes:p.Temuan,
        followUp:p.Tindak_Lanjut
      };
    }
    var title=p.locationName||p.targetObjectName||p.title||'Objek monitoring';
    var village=p.village||p.Desa||p.WADMKD||p.kelurahan||p.desa||'';
      var reporter=
        firstText(p,[
        'name','namaPelapor','nama_pelapor','pelapor','reporter','reporterName',
        'reporter_name','createdBy','created_by','createdby','author','authorName',
        'submittedBy','submitted_by','submitter','submitterName','submitter_name',
        'submitterBy','fullName','namaLengkap','organization'
      ])||
      firstText(m,['reporter','name','namaPelapor','nama_pelapor','pelapor','createdBy','author','authorName','userName','nama','petugas'])||
      '';
    // ID lama dapat berubah karena perbedaan presisi koordinat. Namun nama
    // yang sama dapat dimiliki beberapa polygon, sehingga identitas riwayat
    // juga memakai luas dan batas geometri target.
    var layerKey=keyText(p.targetLayerId||p.targetLayerLabel||m.monitoringType||'monitoring');
    var nameKey=keyText(p.targetObjectName||p.locationName||p.title||title);
    var targetProperties=parseJSON(p.targetFeatureProperties);
    var sourceObjectId=String(targetProperties.Object_ID||targetProperties.OBJECT_ID||targetProperties.objectId||p.Object_ID||p.targetObjectId||'').trim();
    var rawArea=targetProperties.Luas_Ha||targetProperties.Luas||targetProperties.areaHa||targetProperties.luas_ha;
    var targetArea=parseAreaNumber(rawArea);
    if(targetArea!==null&&targetArea>0)m.monitoredAreaHa=targetArea;
    var masterObjectId=resolveMasterObject(p,targetProperties,feature,title,targetArea);
    var masterObject=masterObjects.find(function(object){return object.id===masterObjectId;})||{};
    var donor=firstText(p,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor'])||
      firstText(targetProperties,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor'])||masterObject.donor||
      inferMonitoringDonor(p,targetProperties,typeOf(p,m),title,village)||'';
    var phase=phaseOf(p)||phaseOf(targetProperties)||masterObject.phase||'';
    phase=verifiedMonitoringPhase(p.reportId||p.Source_Report_ID,phase);
    if(!phase&&donor==='Aramco Asia Singapore'&&dateValue(p.activityDate||p.publishedAt)>=dateValue('2025-07-01'))phase='Fase 3';
    // Koreksi rekaman Kelapa Pati berdasarkan catatan lapangan tervalidasi:
    // 3.330 bibit, sekitar 600 mati, dan survival sekitar 82%.
    var correction=REPORT_CORRECTIONS[String(p.reportId||p.Source_Report_ID||'').trim()];
    if(correction)Object.keys(correction).forEach(function(key){m[key]=correction[key];});
    if(/tanjung kuras/i.test(village+' '+title)&&/08[/-]2026|2026-08/.test(p.activityDate||'')){const note=p.Monitoring_Cohort_Note||window.YG_ARAMCO_PHASE3_NOTE;if(note&&!String(m.notes||'').includes(note))m.notes=(m.notes||'')+' '+note;}
    reconcileSurvival(m);
    var areaKey=isFinite(targetArea)&&targetArea>0?targetArea.toFixed(4):'';
    var boundsKey=geometryKey(feature&&feature.geometry);
    var spatialKey=[layerKey,nameKey,areaKey,boundsKey].filter(Boolean).join('|');
    var objectId=(layerKey&&nameKey&&(areaKey||boundsKey))
      ? spatialKey
      : (p.targetObjectId||((p.targetSourceType||'program_layer')+'|'+(p.targetLayerId||'monitoring')+'|'+keyText(title)));
    var type=typeOf(p,m);
    return{
      id:p.monitoringId||p.reportId||index,
      objectId:objectId,
      sourceObjectId:sourceObjectId,
      masterObjectId:masterObjectId,
      legacyObjectId:p.targetObjectId||'',
      title:title,
      type:type,
      date:p.activityDate||p.publishedAt||p.verifiedAt||p.receivedAt,
      submittedAt:p.receivedAt||p.submittedAt||p.submitted_at||p.publishedAt||p.verifiedAt||p.activityDate,
      village:village,
      villageKey:keyText(village),
      location:[village,p.district,p.regency].filter(Boolean).join(', '),
      reporter:reporter,
      reporterKey:keyText(reporter),
      donor:donor,
      donorKey:keyText(donor),
      phase:phase,
      phaseKey:keyText(phase),
      organization:p.organization||'',
      description:m.notes||p.description||'',
      recommendation:m.followUp||m.recommendation||p.recommendation||'',
      photos:cleanPhotos(p.photos),
      geometry:feature&&feature.geometry||null,
      metrics:m,
      status:statusOf(p,m,type)
    };
  }

  function reconcileSurvival(metrics){
    metrics=metrics||{};
    var alive=parseMetricNumber(metrics.aliveCount);
    var dead=parseMetricNumber(metrics.deadOrDamagedCount);
    var reported=parseMetricNumber(metrics.survivalPercent);
    if(alive!==null&&dead!==null&&alive+dead>0){
      var calculated=alive/(alive+dead)*100;
      metrics.reportedSurvivalPercent=reported;
      metrics.calculatedSurvivalPercent=calculated;
      metrics.survivalPercent=calculated;
      metrics.survivalReconciled=reported!==null&&Math.abs(reported-calculated)>1;
    }
    return metrics;
  }

  function clusterGroupKey(record){
    return record.masterObjectId||record.objectId||'tanpa kode objek';
  }

  function clusterGroupLabel(record){
    return record.title||'Objek tanpa nama';
  }

  function groupData(items){
    var map={};
    items.forEach(function(r){
      var key=clusterGroupKey(r);
      if(!map[key]){
        map[key]={
          key:key,
          label:clusterGroupLabel(r),
          mode:'object',
          history:[],
          villageKeys:{},
          reporterKeys:{},
          donorKeys:{},
          phaseKeys:{},
          objectCode:''
        };
      }
      var g=map[key];
      g.history.push(r);
      if(r.masterObjectId&&!g.objectCode)g.objectCode=r.masterObjectId;
      if(!g.location&&r.location)g.location=r.location;
      if(r.villageKey)g.villageKeys[r.villageKey]=1;
      if(r.reporterKey)g.reporterKeys[r.reporterKey]=1;
      if(r.donorKey)g.donorKeys[r.donorKey]=1;
      if(r.phaseKey)g.phaseKeys[r.phaseKey]=1;
    });
    return Object.keys(map).map(function(k){
      var g=map[k];
      g.history=g.history.sort(function(a,b){return recordOrderTime(b)-recordOrderTime(a);});
      g.latest=g.history[0];
      g.objectCount=1;
      g.villageCount=Object.keys(g.villageKeys).length;
      g.reporterCount=Object.keys(g.reporterKeys).length;
      g.donorCount=Object.keys(g.donorKeys).length;
      g.phaseCount=Object.keys(g.phaseKeys).length;
      return g;
    }).sort(function(a,b){return recordOrderTime(b.latest)-recordOrderTime(a.latest);});
  }

  function clusterMatchRecord(mode,value,record){
    if(!value)return true;
    if(mode==='village'){
      return (record.villageKey||'tanpa-identitas')===value;
    }
    if(mode==='reporter'){
      return (record.reporterKey||'tanpa-identitas')===value;
    }
    if(mode==='donor')return(record.donorKey||'tanpa-identitas')===value;
    if(mode==='phase')return(record.phaseKey||'tanpa-identitas')===value;
    return true;
  }

  function summarySearchMatch(record,q){
    if(!q)return true;
    var hay=(record.title+' '+record.location+' '+record.village+' '+record.reporter+' '+record.donor+' '+record.phase+' '+record.status.label+' '+record.description+' '+record.recommendation).toLowerCase();
    return hay.indexOf(q)>-1;
  }

  function summaryRecords(mode,clusterValue,q,type,status,year,submitted){
    var targetYear=year?Number(year):null;
    var reporter=document.getElementById('monitor-reporter').value;
    return records.filter(function(r){
      if(!clusterMatchRecord(mode,clusterValue,r))return false;
      if(reporter&&r.reporterKey!==reporter)return false;
      if(submitted&&submitDateKey(r.submittedAt)!==submitted)return false;
      if(type&&r.type!==type)return false;
      if(status&&r.status.key!==status)return false;
      if(targetYear){
        var d=dateValue(r.date);
        if(!d.getTime()||d.getFullYear()!==targetYear)return false;
      }
      if(!summarySearchMatch(r,q))return false;
      return true;
    });
  }

  function geometryFingerprint(geometry){
    if(!geometry||!geometry.type||!geometry.coordinates)return'';
    function rounded(value){
      if(Array.isArray(value))return value.map(rounded);
      return typeof value==='number'?Number(value.toFixed(6)):value;
    }
    return geometry.type+'|'+JSON.stringify(rounded(geometry.coordinates));
  }

  function spatialReportGroups(items){
    var map={};
    items.forEach(function(record){
      var key=geometryFingerprint(record.geometry);
      if(!key)return;
      if(!map[key])map[key]={geometry:record.geometry,records:[]};
      map[key].records.push(record);
    });
    return Object.keys(map).map(function(key){return map[key];});
  }

  function monitoringMapPopup(cluster,index){
    var objectIds={};
    cluster.records.forEach(function(record){
      var id=record.sourceObjectId||record.masterObjectId||record.objectId||'Tanpa ID';
      objectIds[id]=1;
    });
    var ids=Object.keys(objectIds);
    var overlap=ids.length>1?'<span>Klaster tumpang tindih · '+ids.length+' ID objek</span>':'<span>Polygon '+(index+1)+'</span>';
    return'<div class="monitor-map-popup"><strong>'+esc(cluster.records[0].title||'Objek monitoring')+'</strong>'+overlap+
      ids.map(function(id){return'<small>'+esc(id)+'</small>';}).join('')+
      '<span>'+cluster.records.length+' laporan terpilih</span>'+cluster.records.map(function(record){
        return'<small>'+esc(record.id)+' · '+esc(fmtSubmitDateTime(record.submittedAt))+'</small>';
      }).join('')+'</div>';
  }

  function renderMonitoringMap(items){
    var mapElement=document.getElementById('monitor-map');
    var summary=document.getElementById('monitor-map-summary');
    if(!mapElement||!summary)return;
    var spatial=spatialReportGroups(items);
    var overlapCount=spatial.filter(function(cluster){
      var ids={};cluster.records.forEach(function(record){ids[record.sourceObjectId||record.masterObjectId||record.objectId||record.id]=1;});
      return Object.keys(ids).length>1;
    }).length;
    summary.textContent=items.length+' laporan · '+spatial.length+' polygon spasial'+(overlapCount?' · '+overlapCount+' klaster tumpang tindih':'');
    if(typeof L==='undefined'){
      mapElement.innerHTML='<div class="empty">Peta belum dapat dimuat.</div>';
      return;
    }
    if(!monitorMap){
      monitorMap=L.map(mapElement,{scrollWheelZoom:false,zoomControl:true});
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:20,attribution:'Tiles © Esri'}).addTo(monitorMap);
    }
    if(monitorMapLayer)monitorMap.removeLayer(monitorMapLayer);
    monitorMapLayer=L.featureGroup().addTo(monitorMap);
    if(!spatial.length){
      mapElement.classList.add('is-empty');
      monitorMap.setView([0.88,102.1],7);
      return;
    }
    mapElement.classList.remove('is-empty');
    spatial.forEach(function(cluster,index){
      var objectIds={};cluster.records.forEach(function(record){objectIds[record.sourceObjectId||record.masterObjectId||record.objectId||record.id]=1;});
      var overlapping=Object.keys(objectIds).length>1;
      var layer=L.geoJSON(cluster.geometry,{style:{color:overlapping?'#a5411f':'#087653',weight:overlapping?4:3,fillColor:overlapping?'#e97743':'#14a978',fillOpacity:.3}}).addTo(monitorMapLayer);
      layer.bindPopup(monitoringMapPopup(cluster,index));
      if(overlapping){
        var center=layer.getBounds().getCenter();
        L.marker(center,{icon:L.divIcon({className:'monitor-map-cluster-label',html:String(Object.keys(objectIds).length),iconSize:[28,28]})}).bindPopup(monitoringMapPopup(cluster,index)).addTo(monitorMapLayer);
      }
    });
    var bounds=monitorMapLayer.getBounds();
    if(bounds.isValid())monitorMap.fitBounds(bounds,{padding:[28,28],maxZoom:17});
    window.setTimeout(function(){monitorMap.invalidateSize();},80);
  }

  function renderSummaryChart(recordsForSummary,cardType){
    var compileElement=document.getElementById('summary-status-chart');
    var countElement=document.getElementById('summary-record-count');
    if(!compileElement)return;

    if(cardType===undefined){
      if(!recordsForSummary.length){
        if(countElement)countElement.textContent='0 laporan';
        compileElement.innerHTML='<div class="summary-chart-empty">Belum ada laporan monitoring terverifikasi.</div>';
        return;
      }
      var typeMap={};
      recordsForSummary.forEach(function(record){
        var type=record.type||'Monitoring Umum';
        if(!typeMap[type])typeMap[type]=[];
        typeMap[type].push(record);
      });
      if(countElement){
        countElement.textContent=groupData(recordsForSummary).length+' objek · '+recordsForSummary.length+' laporan';
      }
      compileElement.innerHTML=Object.keys(typeMap).sort().map(function(type){
        return renderSummaryChart(typeMap[type],type);
      }).join('');
      return;
    }

    function metricNumber(v){
      if(v===undefined||v===null||v==='')return null;
      if(typeof v==='number')return isFinite(v)?v:null;
      return parseMetricNumber(v);
    }

    function metricLookup(m,keys){
      var i=0;
      for(;i<keys.length;i+=1){
        var value=metricNumber(m[keys[i]]);
        if(value!==null)return value;
      }
      return null;
    }

    function numberFormat(v){
      if(v===null||!isFinite(v))return'0';
      if(Math.abs(v)>1000)return Math.round(v).toLocaleString('id-ID');
      if(Math.floor(v)!==v)return v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
      return String(Math.round(v)).toLocaleString('id-ID');
    }

    var latestByObject={};
    var unknownIndex=0;
    recordsForSummary.forEach(function(r){
      var key=r.masterObjectId||r.objectId||r.id||('legacy-'+unknownIndex);
      if(!r.masterObjectId&&!r.objectId&&!r.id)unknownIndex+=1;
      if(!latestByObject[key]||dateValue(r.date)>dateValue(latestByObject[key].date))latestByObject[key]=r;
    });
    var latestGroups=Object.keys(latestByObject).map(function(key){return latestByObject[key];});

    var totalPlants=0;
    var totalAlive=0;
    var totalDead=0;
    var totalArea=0;
    latestGroups.forEach(function(r){
      var m=r.metrics||{};
      var live=metricLookup(m,['aliveCount','alive','jumlahHidup','tanamanHidup']);
      var dead=metricLookup(m,['deadOrDamagedCount','dead','mati','jumlahMati','tanamanMati','deadCount']);
      var area=metricLookup(m,['monitoredAreaHa','area','luas','luasHa','luas_ha','areaHa']);
      if(live!==null)totalAlive+=live;
      if(dead!==null)totalDead+=dead;
      if(area!==null)totalArea+=area;
    });
    totalPlants=totalAlive+totalDead;

    var uniqueReporters={};
    recordsForSummary.forEach(function(r){
      var reporterName=String(r.reporter||'Pelapor tidak disebut').trim();
      var reporterKey=r.reporterKey||'pelapor-tidak-ada';
      if(!uniqueReporters[reporterKey])uniqueReporters[reporterKey]={
        name:reporterName||'Pelapor tidak disebut',
        reports:0,
        objects:{}
      };
      uniqueReporters[reporterKey].reports+=1;
      uniqueReporters[reporterKey].objects[r.masterObjectId||r.objectId||''] = 1;
    });
    var reporterList=Object.keys(uniqueReporters).sort(function(a,b){
      return uniqueReporters[b].reports-uniqueReporters[a].reports;
    }).map(function(k){return uniqueReporters[k];});

    var condition=totalPlants>0?Math.round((totalAlive/totalPlants)*100):0;
    var compilationGroups=groupData(recordsForSummary);
    var followUpGroups=compilationGroups.filter(function(group){
      return group.latest.status.key==='masalah'||group.latest.status.key==='waspada';
    });
    var newestRecord=recordsForSummary.slice().sort(function(a,b){return dateValue(b.date)-dateValue(a.date);})[0];
    var latestDate=newestRecord?fmtDate(newestRecord.date):'—';
    var compilationData={
      generatedAt:Date.now(),
      summary:{
        objects:latestGroups.length,
        reports:recordsForSummary.length,
        reporters:reporterList.length,
        area:totalArea,
        alive:totalAlive,
        dead:totalDead,
        totalPlants:totalPlants,
        condition:condition,
        followUp:followUpGroups.length,
        latestDate:latestDate
      },
      reporters:reporterList,
      groups:compilationGroups
    };
    compilationData.type=cardType;
    try{
      sessionStorage.setItem('monitoring-compilation:'+keyText(cardType),JSON.stringify(compilationData));
      if(Object.keys(typeMap||{}).length===1)sessionStorage.setItem('monitoring-compilation',JSON.stringify(compilationData));
    }catch(e){}

    return '<a class="compilation-main-card" href="monitoring-compilation.html?type='+encodeURIComponent(cardType)+'">'+
      '<span class="compilation-main-copy">'+
        '<span class="eyebrow">LAPORAN KOMPILASI</span>'+
        '<strong>Monitoring '+esc(cardType)+'</strong>'+
        '<small>'+latestGroups.length+' objek · '+recordsForSummary.length+' laporan · '+reporterList.length+' pelapor aktif</small>'+
      '</span>'+
      '<span class="compilation-main-metrics">'+
        '<span><b>'+followUpGroups.length+'</b><small>perlu tindak lanjut</small></span>'+
        '<span><b>'+esc(latestDate)+'</b><small>monitoring terbaru</small></span>'+
        '<span><b>'+numberFormat(totalArea)+'</b><small>ha terpantau</small></span>'+
        '<span><b>'+numberFormat(totalAlive)+'</b><small>tanaman hidup</small></span>'+
        '<span><b>'+numberFormat(totalDead)+'</b><small>mati/rusak</small></span>'+
        '<span><b>'+numberFormat(condition)+'%</b><small>kondisi hidup</small></span>'+
      '</span>'+
      '<span class="compilation-main-action">Buka detail laporan <b aria-hidden="true">→</b></span>'+
    '</a>';
  }

  function metricDefs(type){
    if(type==='Tinggi Muka Air/FDRS')return[
      ['waterTableCm','Muka air','cm'],['floatCondition','Kondisi pelampung',''],['weather','Cuaca',''],['monitoredAreaHa','Area terpantau','ha']
    ];
    if(type==='APO')return[
      ['sedimentationCm','Sedimentasi','cm'],['averageHeightCm','Tinggi mangrove','cm'],['survivalPercent','Survival','%'],['deadOrDamagedCount','Bagian rusak','']
    ];
    return[
      ['survivalPercent','Survival','%'],['aliveCount','Hidup/berfungsi',''],['deadOrDamagedCount','Mati/rusak',''],
      ['monitoredAreaHa','Luas terpantau','ha'],['averageHeightCm','Tinggi rata-rata','cm'],
      ['averageDiameterCm','Diameter rata-rata','cm'],['sedimentationCm','Sedimentasi','cm']
    ];
  }

  function metricItems(r,limit){
    var out=[];
    metricDefs(r.type).forEach(function(d){if(has(r.metrics[d[0]]))out.push([d[1],String(r.metrics[d[0]])+(d[2]?' '+d[2]:'')]);});
    if(!out.length)out.push(['Kondisi',r.status.label]);
    if(has(r.historyCount))out.push(['Riwayat',r.historyCount+' kali']);
    return out.slice(0,limit||4);
  }

  function render(){
    var mode=getClusterMode();
    var clusterValue=getClusterValue();
    groups=groupData(records);
    var q=document.getElementById('monitor-search').value.toLowerCase();
    var type=document.getElementById('monitor-type').value;
    var status=document.getElementById('monitor-status').value;
    var year=document.getElementById('monitor-year').value;
    var submitted=document.getElementById('monitor-submit-date').value;
    var sort=document.getElementById('monitor-sort').value;
    var summaryRows=summaryRecords(mode,clusterValue,q,type,status,year,submitted);
    renderSummaryChart(summaryRows);
    renderMonitoringMap(summaryRows);
    var filtered=groupData(summaryRows);
    filtered.sort(function(a,b){
      if(sort==='name')return a.label.localeCompare(b.label);
      if(sort==='risk'){var rank={masalah:0,waspada:1,baik:2};return rank[a.latest.status.key]-rank[b.latest.status.key];}
      if(sort==='activity')return dateValue(b.latest.date)-dateValue(a.latest.date)||recordOrderTime(b.latest)-recordOrderTime(a.latest);
      return recordOrderTime(b.latest)-recordOrderTime(a.latest);
    });
    document.getElementById('result-count').textContent=filtered.length+' '+clusterResultSuffix(mode);
    if(!filtered.length){list.innerHTML='<div class="empty">Belum ada hasil monitoring terverifikasi yang sesuai filter.</div>';return;}
    list.innerHTML=filtered.map(function(g){
      var r=g.latest;
      r.historyCount=g.history.length;
      var metrics=metricItems(r,4).map(function(x){return'<div class="metric"><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong></div>';}).join('');
      var summary='<span class="location">'+esc(r.location||'Lokasi belum dicantumkan')+'</span><span class="object-code">ID objek: '+esc(g.objectCode||'—')+'</span>'+(r.reporter?'<span class="object-code">Pelapor: '+esc(r.reporter)+'</span>':'');
      var title=g.label;
      var detailHref='monitoring-detail.html?object='+encodeURIComponent(g.key)+'&title='+encodeURIComponent(title);
      return'<article class="monitor-card">'+
        '<a class="monitor-card-main monitoring-detail-link" href="'+detailHref+'" data-detail="'+esc(g.key)+'" aria-label="Buka laporan lengkap '+esc(title)+'">'+
          '<div class="card-top"><div><span class="type-label">'+esc(r.type.toUpperCase())+'</span><h3>'+esc(title)+'</h3>'+summary+'</div><span class="status '+r.status.key+'">'+esc(r.status.label)+'</span></div>'+
          '<div class="metric-grid">'+metrics+'</div>'+
          '<div class="card-actions"><small>Monitoring '+esc(fmtDate(r.date))+' · Submit '+esc(fmtSubmitDateTime(r.submittedAt))+' · '+g.history.length+' riwayat</small><span class="link">Buka laporan lengkap →</span></div>'+
        '</a>'+
      '</article>';
    }).join('');
  }

  function uniqueObjectCount(){
    var map={};
    records.forEach(function(r){
      var id=r.masterObjectId||r.objectId;
      if(id)map[id]=1;
    });
    return Object.keys(map).length;
  }

  function stats(){
    var action=groups.filter(function(g){return g.latest.status.key==='masalah'||g.latest.status.key==='waspada';});
    document.getElementById('action-list').innerHTML=action.length?action.slice(0,6).map(function(g){
      return'<a class="action-item monitoring-detail-link" href="monitoring-detail.html?object='+encodeURIComponent(g.key)+'&title='+encodeURIComponent(g.label||g.latest.title)+'" data-detail="'+esc(g.key)+'"><strong>'+esc(g.latest.title)+'</strong><span>'+esc(g.latest.status.label)+' · '+esc(fmtDate(g.latest.date))+'</span></a>';
    }).join(''):'<p>Belum ada objek berstatus tindak lanjut.</p>';
  }

  function filters(){
    var types=Array.from(new Set(records.map(function(r){return r.type;}))).sort();
    var typeSelect=document.getElementById('monitor-type');
    var selectedType=typeSelect.value;
    typeSelect.innerHTML='<option value="">Semua jenis</option>'+types.map(function(t){return'<option>'+esc(t)+'</option>';}).join('');
    var hasType=false;
    for(var i=0;i<typeSelect.options.length;i++){
      if(typeSelect.options[i].value===selectedType){typeSelect.value=selectedType;hasType=true;break;}
    }
    if(!hasType)typeSelect.value='';
    document.getElementById('category-strip').innerHTML='<button class="category-chip active" data-type="">Semua</button>'+types.map(function(t){
      var n=groups.filter(function(g){return g.latest.type===t;}).length;
      return'<button class="category-chip" data-type="'+esc(t)+'">'+esc(t)+' ('+n+')</button>';
    }).join('');
    var years=Object.keys(records.reduce(function(acc,r){
      var d=dateValue(r.date);
      if(d.getTime())acc[d.getFullYear()]=true;
      return acc;
    },{})).map(Number).sort(function(a,b){return b-a;});
    document.getElementById('monitor-year').innerHTML='<option value="">Semua tahun</option>'+years.map(function(y){return'<option value="'+esc(y)+'">'+esc(y)+'</option>';}).join('');
    var reporterSelect=document.getElementById('monitor-reporter');
    var selectedReporter=reporterSelect.value;
    var reporters={};
    records.forEach(function(r){if(r.reporterKey)reporters[r.reporterKey]=r.reporter||'Pelapor tidak disebut';});
    reporterSelect.innerHTML='<option value="">Semua pelapor</option>'+Object.keys(reporters).sort(function(a,b){return reporters[a].localeCompare(reporters[b],'id');}).map(function(key){
      return'<option value="'+esc(key)+'">'+esc(reporters[key])+'</option>';
    }).join('');
    if(reporters[selectedReporter])reporterSelect.value=selectedReporter;
    var submitSelect=document.getElementById('monitor-submit-date');
    var selectedSubmit=submitSelect.value;
    var submitDates={};
    records.forEach(function(r){var key=submitDateKey(r.submittedAt);if(key)submitDates[key]=r.submittedAt;});
    submitSelect.innerHTML='<option value="">Semua tanggal</option>'+Object.keys(submitDates).sort().reverse().map(function(key){
      return'<option value="'+esc(key)+'">'+esc(fmtSubmitDay(submitDates[key]))+'</option>';
    }).join('');
    if(submitDates[selectedSubmit])submitSelect.value=selectedSubmit;
    if(!presetApplied){
      var params=new URLSearchParams(location.search);
      var reporterPreset=keyText(params.get('reporter')||'');
      var submittedPreset=params.get('submitted')||'';
      if(reporters[reporterPreset])reporterSelect.value=reporterPreset;
      if(submitDates[submittedPreset])submitSelect.value=submittedPreset;
      presetApplied=true;
    }
    renderClusterValues(getClusterMode());
  }

  function buildMonitoringCsv(items){
    function csvEscape(value){
      var text=value==null?'':String(value);
      if(/["\r\n,]/.test(text))text='"'+text.replace(/"/g,'""')+'"';
      return text;
    }
    var rows=[['Tanggal','Tahun','Jenis','Nama objek','Lokasi','Pelapor','Organisasi','Kondisi','Rekomendasi','Catatan','Metrics','Foto']];
    items.forEach(function(r){
      var date=dateValue(r.date);
      rows.push([
        date.getTime()?date.toISOString().slice(0,10):'',
        date.getTime()?date.getFullYear():'',
        r.type,
        r.title,
        r.location,
        r.reporter,
        r.organization,
        r.status.label,
        r.recommendation,
        r.description,
        JSON.stringify(r.metrics),
        r.photos.join('; ')
      ].map(csvEscape));
    });
    return rows.map(function(row){return row.join(',');}).join('\r\n');
  }

  function buildMonitoringJson(items){
    return JSON.stringify(items.map(function(r){
      return {
        tanggal:r.date||'',
        tahun:dateValue(r.date).getTime()?dateValue(r.date).getFullYear():null,
        jenis:r.type,
        nama_objek:r.title,
        lokasi:r.location,
        pelapor:r.reporter,
        organisasi:r.organization,
        kondisi:r.status.label,
        rekomendasi:r.recommendation,
        catatan:r.description,
        metrics:r.metrics,
        foto:r.photos
      };
    }),null,2);
  }

  function downloadFile(filename, content, type){
    var blob=new Blob([content],{type:type});
    var url=URL.createObjectURL(blob);
    var anchor=document.createElement('a');
    anchor.href=url;
    anchor.download=filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function getSelectedYear(){
    var year=document.getElementById('monitor-year').value;
    return year?Number(year):null;
  }

  function recordsForSelectedYear(){
    var year=getSelectedYear();
    return year?records.filter(function(r){
      var d=dateValue(r.date);
      return d.getTime()&&d.getFullYear()===year;
    }):records.slice();
  }

  function overviewHTML(g){
    var r=g.latest;r.historyCount=g.history.length;
    var all=metricItems(r,12).filter(function(x){return x[0]!=='Riwayat';});
    var latestPhoto=r.photos.length?'<a class="latest-photo" href="'+esc(original(r.photos[0]))+'" target="_blank" rel="noopener"><img src="'+esc(thumb(r.photos[0]))+'" alt="Foto monitoring terbaru '+esc(r.title)+'"></a>':'';
    return latestPhoto+'<div class="profile-summary">'+all.map(function(x){return'<div><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong></div>';}).join('')+'</div>'+
      '<div class="detail-notes"><section><h3>Temuan terakhir</h3><p>'+esc(r.description||'Belum ada catatan temuan.')+'</p></section><section><h3>Rekomendasi/tindak lanjut</h3><p>'+esc(r.recommendation||'Belum ada rekomendasi.')+'</p></section></div>';
  }

  function historyMetricsHTML(r){
    var items=metricItems(r,8).filter(function(x){return x[0]!=='Riwayat';});
    return items.length?'<div class="timeline-metrics">'+items.map(function(x){return'<span><small>'+esc(x[0])+'</small><b>'+esc(x[1])+'</b></span>';}).join('')+'</div>':'';
  }

  function historyHTML(g){
    return'<div class="timeline">'+g.history.map(function(r,index){
      var by=r.reporter?'<span class="timeline-reporter">👤 '+esc(r.reporter)+(r.organization?' · '+esc(r.organization):'')+'</span>':'';
      var photos=r.photos.length?'<button class="timeline-photo-count" data-tab-jump="photos" type="button">📷 '+r.photos.length+' foto</button>':'<span class="timeline-no-photo">Tanpa foto</span>';
      return'<article class="timeline-item '+(index===0?'latest':'')+'"><time>'+esc(fmtDate(r.date))+'<small>Submit '+esc(fmtSubmitDateTime(r.submittedAt))+'</small></time><div class="timeline-body">'+
        '<div class="timeline-heading"><span class="status '+r.status.key+'">'+esc(r.status.label)+'</span>'+photos+'</div>'+
        historyMetricsHTML(r)+by+'<p>'+esc(r.description||'Tidak ada catatan temuan.')+'</p>'+
        (r.recommendation?'<div class="timeline-follow-up"><b>Tindak lanjut:</b> '+esc(r.recommendation)+'</div>':'')+
      '</div></article>';
    }).join('')+'</div>';
  }

  function photosHTML(g){
    var sections=g.history.map(function(r){
      if(!r.photos.length)return'';
      return'<section class="photo-period"><h3>'+esc(fmtDate(r.date))+(r.reporter?' · '+esc(r.reporter):'')+'</h3><div class="photo-grid">'+r.photos.map(function(u,i){
        return'<a href="'+esc(original(u))+'" target="_blank" rel="noopener"><img src="'+esc(thumb(u))+'" alt="Dokumentasi '+esc(r.title)+' foto '+(i+1)+'" loading="lazy"></a>';
      }).join('')+'</div></section>';
    }).filter(Boolean);
    return sections.length?sections.join(''):'<div class="empty">Belum ada foto monitoring.</div>';
  }

  function chartSVG(history,definition){
    var chronological=history.slice().sort(function(a,b){return dateValue(a.date)-dateValue(b.date);});
    var points=chronological.map(function(r){
      var raw=r.metrics[definition[0]];
      return{date:r.date,value:has(raw)?num(raw):null};
    })
      .filter(function(point){return point.value!==null;});
    if(points.length<2)return'';
    var width=720,height=250,left=52,right=24,top=25,bottom=48;
    var values=points.map(function(point){return point.value;});
    var min=Math.min.apply(null,values),max=Math.max.apply(null,values);
    if(min===max){min=Math.max(0,min-1);max+=1;}
    var range=max-min;
    function x(index){return left+index*(width-left-right)/(points.length-1);}
    function y(value){return top+(max-value)*(height-top-bottom)/range;}
    var line=points.map(function(point,index){return x(index)+','+y(point.value);}).join(' ');
    var marks=points.map(function(point,index){
      return'<circle cx="'+x(index)+'" cy="'+y(point.value)+'" r="6"></circle>'+
        '<text x="'+x(index)+'" y="'+(y(point.value)-12)+'" text-anchor="middle">'+esc(point.value+(definition[2]?' '+definition[2]:''))+'</text>'+
        '<text x="'+x(index)+'" y="'+(height-17)+'" text-anchor="middle">'+esc(fmtDate(point.date))+'</text>';
    }).join('');
    return'<article class="chart-card"><div class="chart-heading"><h3>'+esc(definition[1])+'</h3><strong>'+esc(points[points.length-1].value+(definition[2]?' '+definition[2]:''))+'</strong></div>'+
      '<div class="chart-wrap"><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Grafik perubahan '+esc(definition[1])+'">'+
      '<line class="axis" x1="'+left+'" y1="'+(height-bottom)+'" x2="'+(width-right)+'" y2="'+(height-bottom)+'"></line>'+
      '<polyline class="trend-line" points="'+line+'"></polyline>'+marks+'</svg></div></article>';
  }

  function chartsHTML(g){
    if(g.history.length<2)return'<div class="chart-empty">Grafik perubahan tersedia setelah minimal dua kali monitoring.</div>';
    var charts=metricDefs(g.latest.type).map(function(definition){return chartSVG(g.history,definition);}).filter(Boolean);
    return charts.length?'<div class="charts-grid">'+charts.join('')+'</div>':'<div class="chart-empty">Belum ada metrik yang sama pada sedikitnya dua kunjungan.</div>';
  }

  function openDetail(key){
    var g=groups.find(function(x){return x.key===key;});if(!g)return;
    var r=g.latest;
    var heading=r.title||g.label||'Objek monitoring';
    var metaLine=r.location||'Lokasi belum dicantumkan';
    document.getElementById('detail-content').innerHTML=
      '<div class="profile-head"><div><span class="type-label">'+esc(r.type.toUpperCase())+'</span><h2>'+esc(heading)+'</h2><p class="location">'+esc(metaLine)+'</p>'+(g.objectCode?'<span class="object-code">ID objek: '+esc(g.objectCode)+'</span>':'')+(r.reporter?'<span class="object-code">Pelapor: '+esc(r.reporter)+'</span>':'')+'</div><div class="profile-meta"><span class="status '+r.status.key+'">'+esc(r.status.label)+'</span><small>'+g.history.length+' kali monitoring</small><small>Terakhir '+esc(fmtDate(r.date))+'</small></div></div>'+
      '<div class="detail-tabs"><button class="active" data-tab="overview" type="button">Ringkasan</button><button data-tab="charts" type="button">Grafik perubahan</button><button data-tab="history" type="button">Riwayat ('+g.history.length+')</button><button data-tab="photos" type="button">Foto ('+g.history.reduce(function(n,x){return n+x.photos.length;},0)+')</button></div>'+
      '<div class="tab-panel active" data-panel="overview">'+overviewHTML(g)+'</div>'+
      '<div class="tab-panel" data-panel="charts">'+chartsHTML(g)+'</div>'+
      '<div class="tab-panel" data-panel="history">'+historyHTML(g)+'</div>'+
      '<div class="tab-panel" data-panel="photos">'+photosHTML(g)+'</div>';
    var modal=document.getElementById('detail-modal');
    modal.classList.add('open');modal.setAttribute('aria-hidden','false');document.body.classList.add('modal-open');
  }

  function cacheMonitoringGroup(g){
    if(!g)return;
    try{
      sessionStorage.setItem('monitoring-detail', JSON.stringify({
        objectKey:g.key,
        objectId:g.objectCode||'',
        generatedAt:Date.now(),
        group:g
      }));
    }catch(e){}
  }

  function applyData(data){
    var features=Array.isArray(data&&data.features)?data.features:[];
    if(!features.length&&Array.isArray(data&&data.reports))features=data.reports;
    if(!features.length&&Array.isArray(data&&data.updates))features=data.updates;
    if(!features.length&&Array.isArray(data&&data.items))features=data.items;
    if(!features.length&&Array.isArray(data&&data.data))features=data.data;
    if(!features.length&&data&&typeof data==='object'){
      var fallbackKeys=['records','reportData','result','results'];
      for(var i=0;i<fallbackKeys.length;i+=1){
        var candidate=data[fallbackKeys[i]];
        if(Array.isArray(candidate)){features=candidate;break;}
      }
    }
    var compiler=window.YG_MONITORING_COMPILER;
    if(compiler) compiler.index(features);
    var nextRecords=features.map(function(feature,index){
      var row=normalize(feature,index);
      if(!row || !compiler || row.type!=='Penanaman Mangrove')return row;
      var canonical=compiler.normalize(feature,index);
      if(!canonical)return row;
      row.masterObjectId=canonical.masterObjectId;
      row.objectId=canonical.objectId;
      row.sourceObjectId=canonical.sourceObjectId;
      row.metrics=canonical.metrics;
      row.date=canonical.date;
      row.status=statusOf(feature.properties||{},row.metrics,row.type);
      return row;
    }).filter(Boolean);
    if(records.length&&nextRecords.length){
      var currentLatest=Math.max.apply(null,records.map(function(r){return dateValue(r.date).getTime();}));
      var nextLatest=Math.max.apply(null,nextRecords.map(function(r){return dateValue(r.date).getTime();}));
      // A slower Apps Script response must not replace a newer hourly snapshot.
      if(nextRecords.length<=records.length&&nextLatest<currentLatest)return;
    }
    records=nextRecords;
    groups=groupData(records);
    stats();filters();render();
    if(!aramcoEvidenceOpened){var requestedReport=new URLSearchParams(location.search).get('report'),matchedReport=records.find(r=>String(r.id)===requestedReport&&r.donor==='Aramco Asia Singapore');if(matchedReport){var matchedGroup=groups.find(g=>g.history.some(r=>String(r.id)===requestedReport));if(matchedGroup){aramcoEvidenceOpened=true;openDetail(matchedGroup.key);}}}

  }

  window[CALLBACK]=applyData;
  window[OBJECTS_CALLBACK]=function(data){
    masterObjects=(data&&Array.isArray(data.features)?data.features:[]).map(normalizeMaster).filter(Boolean);
    loadReportsScript();
  };

  ['monitor-search','monitor-type','monitor-status','monitor-reporter','monitor-submit-date','monitor-sort','monitor-year'].forEach(function(id){
    document.getElementById(id).addEventListener(id==='monitor-search'?'input':'change',render);
  });
  document.getElementById('monitor-cluster').addEventListener('change',function(){
    groups=groupData(records);
    stats();
    filters();
    render();
  });
  document.getElementById('monitor-cluster-value').addEventListener('change',render);

  document.getElementById('monitor-year').addEventListener('change',function(){
    var link=document.getElementById('monitoring-request-link');
    if(!link)return;
    var year=this.value;
    link.href='data-request.html?dataset=monitoring-results&scope=all'+(year?'&period='+encodeURIComponent(year):'');
  });

  document.addEventListener('click',function(e){
    var d=e.target.closest('[data-detail]');
    if(d){
      var selected=groups.find(function(g){return g.key===d.getAttribute('data-detail');});
      cacheMonitoringGroup(selected);
    }
    var chip=e.target.closest('.category-chip');
    if(chip){
      document.querySelectorAll('.category-chip').forEach(function(c){c.classList.remove('active');});
      chip.classList.add('active');document.getElementById('monitor-type').value=chip.getAttribute('data-type');render();
    }
    var jump=e.target.closest('[data-tab-jump]');
    if(jump){
      var detail=jump.closest('#detail-content');
      var target=jump.getAttribute('data-tab-jump');
      detail.querySelectorAll('[data-tab]').forEach(function(x){x.classList.toggle('active',x.getAttribute('data-tab')===target);});
      detail.querySelectorAll('[data-panel]').forEach(function(x){x.classList.toggle('active',x.getAttribute('data-panel')===target);});
    }
    var tab=e.target.closest('[data-tab]');
    if(tab){
      var root=tab.closest('#detail-content');
      root.querySelectorAll('[data-tab]').forEach(function(x){x.classList.remove('active');});
      root.querySelectorAll('[data-panel]').forEach(function(x){x.classList.remove('active');});
      tab.classList.add('active');root.querySelector('[data-panel="'+tab.getAttribute('data-tab')+'"]').classList.add('active');
    }
    if(e.target.closest('[data-close-modal]')){
      var m=document.getElementById('detail-modal');m.classList.remove('open');m.setAttribute('aria-hidden','true');document.body.classList.remove('modal-open');
    }
  });

  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){var close=document.querySelector('[data-close-modal]');if(close)close.click();}
  });

  function loadReportsScript(){
    var script=document.createElement('script');
    script.src=API+'&callback='+CALLBACK+'&t='+Date.now();
    script.async=true;
    script.onerror=function(){list.innerHTML='<div class="empty">Data monitoring belum dapat dimuat. Periksa koneksi atau endpoint Apps Script.</div>';};
    document.head.appendChild(script);
  }

  function loadSnapshotImmediately(){
    var query=new URLSearchParams(location.search),scope=(query.get('search')||'').toLowerCase(),requested=query.get('report');
    var cacheKey='yg-monitoring-snapshot-v1:'+scope.slice(0,80)+':'+String(requested||'').slice(0,120);
    var primaryLoaded=false;
    var status=document.createElement('p');status.id='monitor-loading-status';status.setAttribute('role','status');
    document.getElementById('summary-status-chart').after(status);
    function note(text){status.textContent=text;}
    function consume(data,kind){
      var reports=data&&data.capacitySources&&data.capacitySources.reports||data;
      if(!reports||!Array.isArray(reports.features)||!reports.features.length)throw Error('Snapshot laporan kosong.');
      var objectFeatures=Array.isArray(data.features)?data.features:[];
      masterObjects=objectFeatures.map(normalizeMaster).filter(Boolean);
      applyData(reports);
      if(!records.length)throw Error('Snapshot laporan tidak valid.');
      var stamp=data.snapshotGeneratedAt||data.generatedAt||reports.generatedAt;
      var label=stamp&&!isNaN(new Date(stamp).getTime())?' · snapshot '+new Date(stamp).toLocaleString('id-ID'):'';
      note(kind==='live'?'Data monitoring dimuat'+label:kind==='cache'?'Menampilkan data tersimpan sambil memeriksa pembaruan'+label:'Menampilkan snapshot cadangan'+label+'; memeriksa data terbaru.');
      if(kind==='live'){
        primaryLoaded=true;
        try{var text=JSON.stringify({savedAt:Date.now(),data:data});if(text.length<1500000)sessionStorage.setItem(cacheKey,text);}catch(e){}
      }
    }
    try{
      var cached=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
      if(cached&&Date.now()-cached.savedAt<15*60*1000)consume(cached.data,'cache');
    }catch(e){}
    function request(url){
      var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},8000);
      return fetch(url,{cache:'no-store',signal:controller.signal}).then(function(response){
        if(!response.ok)throw Error('HTTP '+response.status);return response.json();
      }).finally(function(){clearTimeout(timer);});
    }
    var source=(scope==='aramco'||requested)&&window.YG_ARAMCO_PHASE3?window.YG_ARAMCO_PHASE3.ready.then(d=>{var aramco=scope==='aramco'||(d.monitoring.verifiedRecords||[]).some(r=>r.id.replace('MONITORING-','')===requested);return aramco?'data/dashboard-summary-snapshot.json?v=20261104-final1':SNAPSHOT_URL;}):Promise.resolve(SNAPSHOT_URL);
    var backup=new Promise(function(resolve){setTimeout(resolve,1200);}).then(function(){
      if(primaryLoaded||records.length)return;
      return request('data/dashboard-summary-snapshot.json?v=20261105-fast1').then(function(data){if(!primaryLoaded&&!records.length)consume(data,'backup');});
    }).catch(function(error){console.warn('Snapshot cadangan belum tersedia:',error);});
    return source.then(request).then(function(data){consume(data,'live');}).catch(function(error){
      console.warn('Snapshot monitoring tidak dapat dimuat:',error);
      return backup.then(function(){
        if(records.length){note('Pembaruan langsung belum tersedia. Data snapshot terakhir tetap ditampilkan.');return;}
        note('Mencoba sumber data monitoring cadangan…');throw error;
      });
    });
  }

  loadSnapshotImmediately().catch(function(){
    var objectsScript=document.createElement('script');
    objectsScript.src=OBJECTS_API+'&callback='+OBJECTS_CALLBACK+'&t='+Date.now();
    objectsScript.async=true;
    objectsScript.onerror=function(){masterObjects=[];loadReportsScript();};
    document.head.appendChild(objectsScript);
  });
})();
