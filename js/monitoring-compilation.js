(function(){
  'use strict';

  var kpis=document.getElementById('compilation-kpis');
  var reporters=document.getElementById('compilation-reporters');
  var objects=document.getElementById('compilation-objects');
  var count=document.getElementById('compilation-count');
  var cluster=document.getElementById('compilation-cluster');
  var clusterValue=document.getElementById('compilation-cluster-value');
  var search=document.getElementById('compilation-search');
  var villageChart=document.getElementById('compilation-village-chart');
  var clusterMapReporter=document.getElementById('cluster-map-reporter');
  var clusterMapSubmitted=document.getElementById('cluster-map-submitted');
  var clusterMapDonor=document.getElementById('cluster-map-donor');
  var clusterMapVillage=document.getElementById('cluster-map-village');
  var clusterMapPhase=document.getElementById('cluster-map-phase');
  var clusterMapChips=document.getElementById('cluster-map-chips');
  var clusterMapSummary=document.getElementById('cluster-map-summary');
  var clusterResultSummary=document.getElementById('cluster-result-summary');
  var clusterMap=null,clusterMapLayer=null,clusterMapReady=false;
  var masterMangroveGroups=[];
  var activeData=null;
  var publishedReportIndex={};
  var SNAPSHOT_URL='https://yg-webgis-public-data-staging.yg-webgis-public-data-worker.workers.dev/snapshots/current/dashboard.json';
  // Render a valid snapshot immediately. Only newer data may replace it.
  window.loadMonitoringSnapshots=function(consume,failed,localFirst){
    var local='data/dashboard-summary-snapshot.json';
    var latest=-1,started=false,completed=0,timer;
    function startSecond(){
      if(started)return;
      started=true;
      request(localFirst?SNAPSHOT_URL:local);
    }
    async function request(url){
      var controller=new AbortController();
      var timeout=setTimeout(function(){controller.abort();},6500);
      try{
        var response=await fetch(url,{cache:'no-cache',signal:controller.signal});
        if(!response.ok)throw Error('HTTP '+response.status);
        var data=await response.json();
        var reports=data&&data.capacitySources&&data.capacitySources.reports;
        if(!reports||!Array.isArray(reports.features)||!reports.features.some(function(f){
          return f&&f.properties&&f.properties.reportType==='Monitoring';
        }))throw Error('Missing monitoring records');
        var stamp=Date.parse(data.snapshotGeneratedAt||data.generatedAt||reports.generatedAt)||0;
        if(stamp>latest){
          consume(data);
          latest=stamp;
        }
        if(latest>=0&&!started)clearTimeout(timer);
      }catch(error){
        console.warn('Monitoring snapshot unavailable',error);
        startSecond();
      }finally{
        clearTimeout(timeout);
        completed++;
        if(completed===2&&latest<0)failed();
      }
    }
    timer=setTimeout(startSecond,500);
    request(localFirst?local:SNAPSHOT_URL);
  };
  var OBJECT_ALIASES={
    'area_mangrove:auto:1281388060':'MANGROVE-KELAPA-PATI-PHASE-III-001',
    'area_mangrove:auto:1674337344':'MANGROVE-KELAPA-PATI-PHASE-III-001',
    'MANGROVE-KELAPA-PATI-PHASE-III-2026-001':'MANGROVE-KELAPA-PATI-PHASE-III-001',
    'area_mangrove:auto:1732351650':'MANGROVE-SEPAHAT-2025-001',
    'area_mangrove:auto:1601647125':'MANGROVE-SEPAHAT-2025-001',
    'MANGROVE-SEPAHAT-PHASE-III-2025-001':'MANGROVE-SEPAHAT-2025-001',
    'area_mangrove:auto:613256434':'MANGROVE-BURUK-BAKUL-PHASE-II-001',
    'MANGROVE-BURUK-BAKUL-PHASE-II-2024-001':'MANGROVE-BURUK-BAKUL-PHASE-II-001',
    'area_mangrove:auto:374024597':'MANGROVE-BURUK-BAKUL-2025-001',
    'MANGROVE-BURUK-BAKUL-PHASE-III-2025-001':'MANGROVE-BURUK-BAKUL-2025-001',
    'area_mangrove:auto:56906758':'MANGROVE-BURUK-BAKUL-2025-002',
    'MANGROVE-BURUK-BAKUL-PHASE-III-2025-002':'MANGROVE-BURUK-BAKUL-2025-002',
    'MANGROVE-BURUK-BAKUL-PHASE-III-2025-003':'MANGROVE-BURUK-BAKUL-2025-003',
    'MANGROVE-KELAPA-PATI-PHASE-II-2025-003':'MANGROVE-KELAPA-PATI-PHASE-II-003',
    'MANGROVE-TANJUNG-KURAS-PHASE-III-2026-001':'MANGROVE-TANJUNG-KURAS-2026-001'
  };
  var OBJECT_MASTER_OVERRIDES={
    'MANGROVE-BURUK-BAKUL-PHASE-II-001':{plantedCount:10200,areaHa:0.97},
    'MANGROVE-BURUK-BAKUL-2025-001':{plantedCount:236,areaHa:0.118},
    'MANGROVE-BURUK-BAKUL-2025-002':{plantedCount:3164,areaHa:1.582},
    'MANGROVE-BURUK-BAKUL-2025-003':{plantedCount:600,areaHa:0.3}
  };
  var REPORT_METRIC_OVERRIDES={
    'YG-20260713-202057-344':{aliveCount:10200,deadOrDamagedCount:0},
    'YG-20260826-135016-915':{aliveCount:600,deadOrDamagedCount:0}
  };
  var REPORT_PHASE_OVERRIDES={
    'YG-20260819-192001-579':'Fase II'
  };

  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function numberFormat(v){
    v=Number(v);
    if(!isFinite(v))return'0';
    return v.toLocaleString('id-ID',{maximumFractionDigits:1});
  }
  function dateValue(v){var text=String(v||'').trim();var local=text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);var d=local?new Date(Date.UTC(Number(local[3]),Number(local[2])-1,Number(local[1]))):new Date(v||0);return isNaN(d.getTime())?new Date(0):d;}
  function fmtDate(v){var d=dateValue(v);return d.getTime()?d.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}):'—';}
  function fmtSubmitDateTime(v){var d=dateValue(v);return d.getTime()?d.toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Jakarta'})+' WIB':'—';}
  function submitDateKey(value){var d=dateValue(value);if(!d.getTime())return'';var parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Jakarta'}).formatToParts(d),map={};parts.forEach(function(part){map[part.type]=part.value;});return map.year+'-'+map.month+'-'+map.day;}
  function fmtSubmitDay(value){var d=dateValue(value);return d.getTime()?d.toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}):'—';}
  function metricNumber(v){
    if(v===undefined||v===null||v==='')return null;
    if(typeof v==='number')return isFinite(v)?v:null;
    var text=String(v).trim().replace(/\s/g,'');
    if(text.indexOf(',')>-1&&text.indexOf('.')>-1)text=text.replace(/\./g,'').replace(',','.');
    else if(text.indexOf(',')>-1)text=text.replace(',','.');
    text=text.replace(/[^0-9.-]/g,'');
    var n=Number(text);
    return isFinite(n)?n:null;
  }

  function parseJSON(v){if(!v)return{};if(typeof v==='object')return v;try{return JSON.parse(v);}catch(e){return{};}}
  function keyText(v){
    var text=String(v||'').toLowerCase();
    if(text.normalize)text=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return text.replace(/[^a-z0-9]+/g,' ').trim();
  }
  function canonicalVillage(v){
    var text=String(v||'').trim();
    if(keyText(text).replace(/\s+/g,'')==='kelapapati')return'Kelapa Pati';
    return text;
  }
  function normalizeCompiledVillages(groups){
    function normalizeRecord(record){
      if(!record)return;
      record.village=canonicalVillage(record.village);
      record.villageKey=keyText(record.village);
      if(record.location)record.location=String(record.location).replace(/\bkelapapati\b/gi,'Kelapa Pati');
    }
    (groups||[]).forEach(function(group){
      group.villageKeys={};
      (group.history||[]).forEach(function(record){normalizeRecord(record);if(record.villageKey)group.villageKeys[record.villageKey]=1;});
      normalizeRecord(group.latest);
      if(group.latest&&group.latest.villageKey)group.villageKeys[group.latest.villageKey]=1;
    });
  }
  function firstText(obj,keys){
    if(!obj||typeof obj!=='object')return'';
    for(var i=0;i<keys.length;i+=1){
      var value=obj[keys[i]];
      if(value!==undefined&&value!==null&&String(value).trim()!=='')return String(value).trim();
    }
    return'';
  }
  function publishedNumber(v){
    var matched=String(v==null?'':v).match(/-?\d[\d.,]*/);
    if(!matched)return null;
    var text=matched[0],hasDot=text.indexOf('.')>-1,hasComma=text.indexOf(',')>-1;
    if(hasDot&&hasComma){
      text=text.lastIndexOf('.')>text.lastIndexOf(',')?text.replace(/,/g,''):text.replace(/\./g,'').replace(',','.');
    }else if(hasComma){
      text=text.replace(',','.');
    }else if(hasDot){
      var parts=text.split('.');
      if(parts.length>1&&parts[parts.length-1].length===3)text=parts.join('');
    }
    var number=Number(text);
    return isFinite(number)?number:null;
  }
  function publishedAreaNumber(v){
    if(typeof v==='number')return isFinite(v)?v:null;
    var text=String(v==null?'':v).trim().replace(/\s/g,'');
    if(!text)return null;
    if(text.indexOf(',')>-1&&text.indexOf('.')>-1)text=text.replace(/\./g,'').replace(',','.');
    else if(text.indexOf(',')>-1)text=text.replace(',','.');
    text=text.replace(/[^0-9.-]/g,'');
    var number=Number(text);
    return isFinite(number)?number:null;
  }
  function isMonitoringRecord(p){
    var values=[p.reportType,p.Report_Type,p.type,p.type_of_report,p.jenisActivity,p.jenis_aktivitas,p.activityType,p.activity_type,p.jenis,p.jenisLaporan,p.jenis_laporan,p.kategori,p.category,p.KATEGORI];
    return values.some(function(value){return /monitoring|pemantauan/i.test(String(value||''));});
  }
  function reportType(p,m){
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
  function phaseOf(source){
    source=source||{};
    var values=[source.Fase,source.fase,source.Ket,source.phase,source.Tahun,source.Object_ID,source.Nama_Objek];
    for(var i=0;i<values.length;i+=1){
      var match=String(values[i]||'').match(/(?:fase|phase)[\s_-]*([ivx]+|\d+)/i);
      if(match)return'Fase '+match[1].toUpperCase();
    }
    return'';
  }
  function legacyMangroveDonor(objectCode){
    var id=String(objectCode||'').toUpperCase();
    if(/^MANGROVE-BURUK-BAKUL-(?:2025-00[1-3]|PHASE-(?:I-2023-00[1-6]|II-(?:2024-)?001|III-2025-00[1-3]))$/.test(id))return'Aramco Asia Singapore';
    if(/^MANGROVE-KELAPA-PATI-PHASE-(?:II-2025-0(?:0[1-9]|10)|II-003|III-(?:2025-001|2026-00[1-3]|001))$/.test(id))return'Aramco Asia Singapore';
    if(/^MANGROVE-SEPAHAT-(?:2025-001|PHASE-III-2025-001)$/.test(id))return'Aramco Asia Singapore';
    if(/^MANGROVE-TANJUNG-KURAS-(?:2026-001|PHASE-III-2026-001)$/.test(id))return'Aramco Asia Singapore';
    return'';
  }
  function indexPublishedReports(features){
    publishedReportIndex={};
    features.forEach(function(feature){
      var p=feature&&feature.properties||feature||{};
      var id=String(p.reportId||p.Source_Report_ID||p.monitoringId||'').trim();
      if(id){publishedReportIndex[id]=feature;publishedReportIndex[id.indexOf('MONITORING-')===0?id:'MONITORING-'+id]=feature;}
    });
  }
  function resolvedReportTarget(feature){
    var seen={},current=feature,override='';
    for(var i=0;i<12;i+=1){
      var p=current&&current.properties||current||{},target=parseJSON(p.targetFeatureProperties);
      var id=String(target.Object_ID||target.OBJECT_ID||target.objectId||p.Object_ID||p.targetObjectId||'').trim();
      var reportId=String(p.reportId||p.Source_Report_ID||'').trim();
      override=override||REPORT_PHASE_OVERRIDES[reportId]||'';
      if(!/^MONITORING-/.test(id)||!publishedReportIndex[id]||seen[id])return{target:target,objectId:id,phaseOverride:override};
      seen[id]=true;current=publishedReportIndex[id];
    }
    return{target:{},objectId:'',phaseOverride:override};
  }

  function normalizePublished(feature,index){
    var p=feature&&feature.properties||feature||{};
    if(!isMonitoringRecord(p))return null;
    var m=parseJSON(p.proposedInformation);
    if(!Object.keys(m).length)m=parseJSON(p.proposedChanges).monitoring||{};
    if(!Object.keys(m).length)m={
      monitoringType:p.Monitoring_Type,condition:p.Kondisi,survivalPercent:p.Survival,
      aliveCount:p.Jumlah_Hidup,deadOrDamagedCount:p.Jumlah_Mati_Rusak,
      monitoredAreaHa:p.Luas_Terpantau_Ha,averageHeightCm:p.Tinggi_Rata_Rata_Cm,
      sedimentationCm:p.Sedimentasi_Cm,waterTableCm:p.Water_Table_Cm
    };
    var resolved=resolvedReportTarget(feature);
    var target=resolved.target;
    var targetArea=publishedAreaNumber(target.Luas_Ha||target.Luas||target.areaHa||target.luas_ha);
    var plantedCount=publishedNumber(target.Jumlah_Bib||target.Jumlah_Tanam||target.plantedCount||target.jumlahBibit||target.jumlah_bibit);
    if(targetArea!==null&&targetArea>0)m.monitoredAreaHa=targetArea;
    if(String(p.reportId||p.Source_Report_ID||'')==='YG-20260717-205241-378'){
      m.aliveCount=2730;m.deadOrDamagedCount=600;m.survivalPercent=82;
    }
    var reportMetricOverride=REPORT_METRIC_OVERRIDES[String(p.reportId||p.Source_Report_ID||'')];
    if(reportMetricOverride){m.aliveCount=reportMetricOverride.aliveCount;m.deadOrDamagedCount=reportMetricOverride.deadOrDamagedCount;m.survivalPercent=100;}
    var alive=publishedNumber(m.aliveCount),dead=publishedNumber(m.deadOrDamagedCount);
    if(alive!==null&&dead!==null&&alive+dead>0)m.survivalPercent=alive/(alive+dead)*100;
    var title=p.locationName||p.targetObjectName||p.title||target.Nama_Objek||'Objek monitoring';
    var village=canonicalVillage(p.village||p.Desa||p.WADMKD||p.kelurahan||p.desa||target.Desa||target.WADMKD||'');
    var reporter=firstText(p,['name','namaPelapor','nama_pelapor','pelapor','reporter','reporterName','createdBy','authorName','submittedBy','submitterName','fullName','namaLengkap','organization'])||firstText(m,['reporter','name','namaPelapor','pelapor','createdBy','authorName','nama','petugas']);
    var donor=firstText(p,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor'])||firstText(target,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor']);
    var phase=phaseOf(p)||phaseOf(target);
    phase=REPORT_PHASE_OVERRIDES[String(p.reportId||p.Source_Report_ID||'').trim()]||resolved.phaseOverride||phase;
    var condition=String(m.condition||p.condition||p.description||'').toLowerCase();
    var status=/rusak berat|hilang|kritis|tindak lanjut|kering parah|gagal/.test(condition)?{key:'masalah',label:'Perlu tindak lanjut'}:/sedang|rusak ringan|pantau|waspada|abrasi|hama/.test(condition)?{key:'waspada',label:'Perlu dipantau'}:{key:'baik',label:m.condition||p.condition||'Baik/normal'};
    var sourceObjectId=resolved.objectId;
    var objectCode=sourceObjectId;
    objectCode=OBJECT_ALIASES[objectCode]||objectCode;
    if(!donor)donor=legacyMangroveDonor(objectCode);
    if(!phase&&donor==='Aramco Asia Singapore'&&dateValue(p.activityDate||p.publishedAt)>=dateValue('2025-07-01'))phase='Fase III';
    var masterOverride=OBJECT_MASTER_OVERRIDES[objectCode];
    if(masterOverride){plantedCount=masterOverride.plantedCount;m.monitoredAreaHa=masterOverride.areaHa;}
    var objectKey=objectCode||[p.targetLayerId||p.targetLayerLabel||'monitoring',title,targetArea||''].map(keyText).join('|');
    return{
      id:p.monitoringId||p.reportId||index,objectId:objectKey,sourceObjectId:sourceObjectId,masterObjectId:objectCode,
      title:title,type:reportType(p,m),date:p.activityDate||p.publishedAt||p.verifiedAt||p.receivedAt,
      submittedAt:p.receivedAt||p.submittedAt||p.submitted_at||p.publishedAt||p.verifiedAt||p.activityDate,
      village:village,villageKey:keyText(village),location:[village,p.district,p.regency].filter(Boolean).join(', '),
      reporter:reporter,reporterKey:keyText(reporter),donor:donor,donorKey:keyText(donor),
      phase:phase,phaseKey:keyText(phase),plantedCount:plantedCount,metrics:m,status:status,geometry:feature&&feature.geometry||null
    };
  }
  if (!kpis && document.getElementById('summary-status-chart')) {
    window.YG_MONITORING_COMPILER = {index:indexPublishedReports, normalize:normalizePublished};
    return;
  }
  function compilePublished(records,type){
    records=records.filter(function(record){return !type||record.type===type;});
    var map={};
    records.forEach(function(record){
      var key=record.masterObjectId||record.objectId||String(record.id);
      if(!map[key])map[key]={key:key,label:record.title,history:[],villageKeys:{},reporterKeys:{},donorKeys:{},phaseKeys:{},objectCode:record.masterObjectId||''};
      var group=map[key];
      group.history.push(record);
      if(record.villageKey)group.villageKeys[record.villageKey]=1;
      if(record.reporterKey)group.reporterKeys[record.reporterKey]=1;
      if(record.donorKey)group.donorKeys[record.donorKey]=1;
      if(record.phaseKey)group.phaseKeys[record.phaseKey]=1;
    });
    var groups=Object.keys(map).map(function(key){
      var group=map[key];
      group.history.sort(function(a,b){return dateValue(b.date)-dateValue(a.date);});
      group.latest=group.history[0];
      return group;
    }).sort(function(a,b){return dateValue(b.latest.date)-dateValue(a.latest.date);});
    var alive=0,dead=0,area=0,planted=0,plantedObjects=0,reporterMap={};
    groups.forEach(function(group){
      var metrics=group.latest.metrics||{};
      var live=metricValue(metrics,metricDefs[0]),lost=metricValue(metrics,metricDefs[1]),size=metricValue(metrics,metricDefs[6]);
      if(live!==null)alive+=live;if(lost!==null)dead+=lost;if(size!==null)area+=size;
      if(group.latest.plantedCount!==null&&group.latest.plantedCount!==undefined){planted+=Number(group.latest.plantedCount)||0;plantedObjects+=1;}
    });
    records.forEach(function(record){
      var key=record.reporterKey||'pelapor-tidak-disebut';
      if(!reporterMap[key])reporterMap[key]={key:key,name:record.reporter||'Pelapor tidak disebut',reports:0,objects:{}};
      reporterMap[key].reports+=1;reporterMap[key].objects[record.masterObjectId||record.objectId]=1;
    });
    var reporters=Object.keys(reporterMap).map(function(key){return reporterMap[key];}).sort(function(a,b){return b.reports-a.reports;});
    return{generatedAt:Date.now(),type:type,summary:{objects:groups.length,reports:records.length,reporters:reporters.length,area:area,alive:alive,dead:dead,planted:plantedObjects===groups.length?planted:null,totalPlants:plantedObjects===groups.length?planted:null,condition:alive+dead?Math.round(alive/(alive+dead)*100):0},reporters:reporters,groups:groups};
  }
  function compilePayload(payload,type,storageKey){
    var features=[];
    if(payload&&Array.isArray(payload.features))features=payload.features;
    else if(payload&&Array.isArray(payload.reports))features=payload.reports;
    else if(payload&&Array.isArray(payload.items))features=payload.items;
    else if(Array.isArray(payload))features=payload;
    if(!features.length)throw new Error('public_reports_empty');
    indexPublishedReports(features);
    var data=compilePublished(features.map(normalizePublished).filter(Boolean),type);
    data.identityVersion=2;
    try{sessionStorage.setItem(storageKey,JSON.stringify(data));}catch(e){}
    try{localStorage.setItem('monitoring-detail-public-data-v1',JSON.stringify({savedAt:Date.now(),data:payload,officialData:null}));}catch(e){}
    render(data);refreshClusterValues();
  }
  function loadPublished(type,storageKey){
    window.loadMonitoringSnapshots(function(snapshot){
      compilePayload(snapshot.capacitySources.reports,type,storageKey);
    },function(){
      if(activeData)return;
      objects.innerHTML='<div class="empty">Data monitoring belum tersedia. Muat ulang halaman.</div>';
      reporters.textContent='Koneksi sumber data gagal.';
      if(villageChart)villageChart.textContent='Ringkasan desa belum tersedia.';
    });
  }

  var metricDefs=[
    {keys:['aliveCount','alive','jumlahHidup','tanamanHidup'],label:'Tanaman hidup',unit:'pohon'},
    {keys:['deadOrDamagedCount','dead','mati','jumlahMati','tanamanMati','deadCount'],label:'Tanaman mati/rusak',unit:'pohon'},
    {keys:['survivalPercent','survival','persenHidup'],label:'Kelangsungan hidup',unit:'%'},
    {keys:['averageHeightCm','heightCm','tinggiRataRata'],label:'Tinggi rata-rata',unit:'cm'},
    {keys:['waterTableCm','waterLevelCm','mukaAir'],label:'Tinggi muka air',unit:'cm'},
    {keys:['sedimentationCm','sedimentCm'],label:'Sedimentasi',unit:'cm'},
    {keys:['monitoredAreaHa','area','luas','luasHa','luas_ha','areaHa'],label:'Luas terpantau',unit:'ha'}
  ];

  function metricValue(metrics,definition){
    metrics=metrics||{};
    for(var i=0;i<definition.keys.length;i+=1){
      var value=metricNumber(metrics[definition.keys[i]]);
      if(value!==null)return value;
    }
    return null;
  }

  function latestMetrics(group){
    var metrics=group.latest&&group.latest.metrics||{};
    return metricDefs.map(function(definition){
      return{definition:definition,value:metricValue(metrics,definition)};
    }).filter(function(item){return item.value!==null;}).slice(0,4);
  }

  function trendSeries(group){
    var history=(group.history||[]).slice().sort(function(a,b){return dateValue(a.date)-dateValue(b.date);});
    for(var i=0;i<metricDefs.length;i+=1){
      var definition=metricDefs[i];
      var points=history.map(function(record){
        return{date:record.date,value:metricValue(record.metrics,definition)};
      }).filter(function(point){return point.value!==null;});
      if(points.length>1)return{definition:definition,points:points};
    }
    return null;
  }

  function trendSVG(group){
    var series=trendSeries(group);
    if(!series)return'<div class="chart-empty">Grafik pertumbuhan tersedia setelah objek memiliki sedikitnya dua laporan dengan indikator yang sama.</div>';
    var values=series.points.map(function(point){return point.value;});
    var min=Math.min.apply(null,values),max=Math.max.apply(null,values);
    if(max===min){max+=1;min-=1;}
    var width=720,height=180,left=45,right=24,top=18,bottom=35;
    var usableW=width-left-right,usableH=height-top-bottom;
    var coordinates=series.points.map(function(point,index){
      return{
        x:left+(series.points.length===1?usableW/2:(index/(series.points.length-1))*usableW),
        y:top+((max-point.value)/(max-min))*usableH,
        point:point
      };
    });
    var line=coordinates.map(function(point){return point.x.toFixed(1)+','+point.y.toFixed(1);}).join(' ');
    var marks=coordinates.map(function(point){
      return'<circle cx="'+point.x+'" cy="'+point.y+'" r="5"></circle><text x="'+point.x+'" y="'+(point.y-10)+'" text-anchor="middle">'+esc(numberFormat(point.point.value))+'</text><text x="'+point.x+'" y="'+(height-10)+'" text-anchor="middle">'+esc(fmtDate(point.point.date))+'</text>';
    }).join('');
    return'<div class="compilation-trend"><h4>'+esc(series.definition.label)+' ('+esc(series.definition.unit)+')</h4><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Grafik '+esc(series.definition.label)+'"><line class="axis" x1="'+left+'" y1="'+(height-bottom)+'" x2="'+(width-right)+'" y2="'+(height-bottom)+'"></line><polyline class="trend" points="'+line+'"></polyline>'+marks+'</svg></div>';
  }

  function villageSummary(groups){
    var villages={};
    (groups||[]).forEach(function(group){
      var latest=group.latest||{};
      var key=latest.villageKey||keyText(latest.village||'');
      if(!key)return;
      if(!villages[key])villages[key]={key:key,label:latest.village||latest.location||key,objects:0,reports:0,alive:0,dead:0,area:0,planted:0,plantedObjects:0,hasPlanted:false};
      var village=villages[key],metrics=latest.metrics||{};
      var alive=metricValue(metrics,metricDefs[0]),dead=metricValue(metrics,metricDefs[1]),area=metricValue(metrics,metricDefs[6]);
      village.objects+=1;
      village.reports+=(group.history||[]).length;
      if(alive!==null)village.alive+=alive;
      if(dead!==null)village.dead+=dead;
      if(area!==null)village.area+=area;
      if(latest.plantedCount!==null&&latest.plantedCount!==undefined){village.planted+=Number(latest.plantedCount)||0;village.plantedObjects+=1;}
    });
    return Object.keys(villages).map(function(key){
      var village=villages[key],total=village.alive+village.dead;
      village.total=total;
      village.survival=total?Math.round(village.alive/total*100):null;
      village.hasPlanted=village.plantedObjects===village.objects;
      return village;
    }).sort(function(a,b){return b.total-a.total||a.label.localeCompare(b.label,'id');});
  }

  function renderVillageChart(groups){
    if(!villageChart)return;
    var villages=villageSummary(groups);
    if(!villages.length){villageChart.innerHTML='<div class="village-chart-empty">Belum ada nama desa pada objek yang ditampilkan.</div>';return;}
    var maxTotal=Math.max.apply(null,villages.map(function(village){return village.total;}));
    if(!maxTotal)maxTotal=1;
    villageChart.innerHTML=villages.map(function(village){
      var aliveWidth=village.alive/maxTotal*100,deadWidth=village.dead/maxTotal*100;
      var survival=village.survival===null?'—':numberFormat(village.survival)+'%';
      var planted=village.hasPlanted?numberFormat(village.planted):'—';
      var aria=village.label+', '+planted+' bibit tertanam, '+numberFormat(village.alive)+' tanaman hidup, '+numberFormat(village.dead)+' mati atau rusak, kondisi hidup '+survival;
      return'<button type="button" class="village-chart-row" data-village-chart-key="'+esc(village.key)+'" aria-label="'+esc(aria)+'. Saring objek desa ini">'+
        '<span class="village-chart-name"><strong>'+esc(village.label)+'</strong><small>'+village.objects+' objek · '+village.reports+' laporan</small></span>'+
        '<span class="village-bar-line"><span class="village-bar-track" role="img" aria-label="'+esc(aria)+'"><i class="village-bar-alive" style="width:'+aliveWidth.toFixed(2)+'%"></i><i class="village-bar-dead" style="width:'+deadWidth.toFixed(2)+'%"></i></span><b>'+esc(survival)+'</b></span>'+
        '<span class="village-chart-stats"><span class="village-planted-total"><b>'+esc(planted)+'</b>bibit tertanam</span><span><b>'+esc(numberFormat(village.alive))+'</b>hidup</span><span><b>'+esc(numberFormat(village.dead))+'</b>mati/rusak</span><span><b>'+esc(numberFormat(village.area))+' ha</b>terpantau</span></span>'+
      '</button>';
    }).join('');
  }

  function applyMasterObjectData(data){
    var groups=data&&data.groups||[],summary=data.summary||{};
    groups.forEach(function(group){
      var original=group.objectCode||group.key||'';
      var canonical=OBJECT_ALIASES[original]||original;
      var master=OBJECT_MASTER_OVERRIDES[canonical];
      if(!master)return;
      group.key=canonical;group.objectCode=canonical;
      function update(record){if(!record)return;record.objectId=canonical;record.masterObjectId=canonical;record.plantedCount=master.plantedCount;record.metrics=record.metrics||{};record.metrics.monitoredAreaHa=master.areaHa;var correction=REPORT_METRIC_OVERRIDES[String(record.id||'')];if(correction){record.metrics.aliveCount=correction.aliveCount;record.metrics.deadOrDamagedCount=correction.deadOrDamagedCount;record.metrics.survivalPercent=100;}}
      (group.history||[]).forEach(update);update(group.latest);
    });
    var alive=0,dead=0,area=0,planted=0,plantedObjects=0;
    groups.forEach(function(group){
      var latest=group.latest||{},metrics=latest.metrics||{};
      var live=metricValue(metrics,metricDefs[0]),lost=metricValue(metrics,metricDefs[1]),size=metricValue(metrics,metricDefs[6]);
      if(live!==null)alive+=live;if(lost!==null)dead+=lost;if(size!==null)area+=size;
      if(latest.plantedCount!==null&&latest.plantedCount!==undefined){planted+=Number(latest.plantedCount)||0;plantedObjects+=1;}
    });
    summary.area=area;summary.alive=alive;summary.dead=dead;summary.planted=plantedObjects===groups.length?planted:null;summary.totalPlants=summary.planted;summary.condition=alive+dead?Math.round(alive/(alive+dead)*100):0;
    data.summary=summary;
  }

  function clusterDimension(group,keyField,labelField,missingKey,missingLabel){
    var records=(group&&group.history||[]).slice();
    if(group&&group.latest)records.unshift(group.latest);
    for(var i=0;i<records.length;i+=1){
      var key=String(records[i][keyField]||'').trim();
      if(key)return{key:key,label:String(records[i][labelField]||key).trim()};
    }
    return{key:missingKey,label:missingLabel};
  }
  function clusterDimensions(group){
    return{
      donor:clusterDimension(group,'donorKey','donor','donor-belum-ditautkan','Donor belum ditautkan'),
      village:clusterDimension(group,'villageKey','village','desa-belum-ditautkan','Desa belum ditautkan'),
      phase:clusterDimension(group,'phaseKey','phase','fase-belum-ditautkan','Fase belum ditautkan')
    };
  }
  function normalizeMasterMangrove(feature,index){
    var p=feature&&feature.properties||{},objectCode=String(p.Object_ID||p.OBJECT_ID||'').trim();
    objectCode=OBJECT_ALIASES[objectCode]||objectCode;
    if(!objectCode||!feature.geometry)return null;
    var donor=firstText(p,['Donor','Donor_Cluster','Nama_Donor','Funding_Source','donor'])||legacyMangroveDonor(objectCode);
    var phase=phaseOf(p),village=canonicalVillage(p.Desa||p.WADMKD||p.village||'');
    var area=publishedAreaNumber(p.Luas_Ha||p.Luas||p.areaHa),planted=publishedNumber(p.Jumlah_Bib||p.Jumlah_Tanam||p.plantedCount);
    var record={id:'master-'+index,objectId:objectCode,masterObjectId:objectCode,title:p.Nama_Objek||'Area penanaman mangrove',type:'Penanaman Mangrove',date:'',village:village,villageKey:keyText(village),location:village,reporter:'',reporterKey:'',donor:donor,donorKey:keyText(donor),phase:phase,phaseKey:keyText(phase),plantedCount:planted,metrics:{monitoredAreaHa:area},status:{key:'belum',label:'Belum dimonitor'},geometry:feature.geometry};
    return{key:objectCode,label:record.title,history:[record],latest:record,objectCode:objectCode,unmonitored:true};
  }
  function clusterMapGroups(data){
    var groups=(data&&data.groups||[]).slice(),known={};
    groups.forEach(function(group){known[OBJECT_ALIASES[group.key]||group.key]=1;});
    masterMangroveGroups.forEach(function(group){if(!known[group.key])groups.push(group);});
    return groups;
  }
  function mapGeometry(group){
    var records=(group&&group.history||[]).slice().sort(function(a,b){return dateValue(b.date)-dateValue(a.date);});
    for(var i=0;i<records.length;i+=1)if(records[i].geometry&&records[i].geometry.coordinates)return records[i].geometry;
    return null;
  }
  function geometryFingerprint(geometry){
    if(!geometry||!geometry.type||!geometry.coordinates)return'';
    function rounded(value){if(Array.isArray(value))return value.map(rounded);return typeof value==='number'?Number(value.toFixed(6)):value;}
    return geometry.type+'|'+JSON.stringify(rounded(geometry.coordinates));
  }
  function spatialReportGroups(records){
    var map={};records.forEach(function(record){var key=geometryFingerprint(record.geometry);if(!key)return;if(!map[key])map[key]={geometry:record.geometry,records:[]};map[key].records.push(record);});return Object.keys(map).map(function(key){return map[key];});
  }
  function reportObjectIds(records){var ids={};records.forEach(function(record){ids[record.masterObjectId||record.objectId||record.sourceObjectId||record.id]=1;});return Object.keys(ids);}
  function selectedReportRecords(data){
    var reporter=clusterMapReporter&&clusterMapReporter.value||'',submitted=clusterMapSubmitted&&clusterMapSubmitted.value||'',donor=clusterMapDonor&&clusterMapDonor.value||'',village=clusterMapVillage&&clusterMapVillage.value||'',phase=clusterMapPhase&&clusterMapPhase.value||'',records=[];
    (data&&data.groups||[]).forEach(function(group){(group.history||[]).forEach(function(record){if((!reporter||record.reporterKey===reporter)&&(!submitted||submitDateKey(record.submittedAt)===submitted)&&(!donor||record.donorKey===donor)&&(!village||record.villageKey===village)&&(!phase||record.phaseKey===phase))records.push(record);});});
    return records;
  }
  function reportClusterPopup(item,index){var ids=reportObjectIds(item.records),overlap=ids.length>1?'<b>Klaster tumpang tindih · '+ids.length+' ID objek</b>':'<b>Polygon laporan '+(index+1)+'</b>';return'<div class="cluster-map-popup"><strong>'+esc(item.records[0].title||'Objek monitoring')+'</strong><div class="cluster-monitoring-result">'+overlap+'<br>'+ids.map(function(id){return'<small>'+esc(id)+'</small>';}).join('<br>')+'<p>'+item.records.length+' laporan terpilih</p>'+item.records.map(function(record){return'<small>'+esc(record.id)+' · '+esc(fmtSubmitDateTime(record.submittedAt))+'</small>';}).join('<br>')+'</div></div>';}
  function fillClusterMapSelect(select,values,allLabel){
    if(!select)return;
    var current=select.value;
    select.innerHTML='<option value="">'+esc(allLabel)+'</option>'+Object.keys(values).sort(function(a,b){return values[a].localeCompare(values[b],'id');}).map(function(key){return'<option value="'+esc(key)+'">'+esc(values[key])+'</option>';}).join('');
    if(current&&values[current])select.value=current;
  }
  function ensureClusterMap(){
    if(clusterMapReady||!window.L||!document.getElementById('cluster-map'))return;
    clusterMap=L.map('cluster-map',{preferCanvas:true}).setView([1.45,102.05],10);
    var satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:17,maxZoom:20,attribution:'Tiles &copy; Esri'}).addTo(clusterMap);
    var streets=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,attribution:'&copy; OpenStreetMap contributors'});
    L.control.layers({'Satelit':satellite,'Peta jalan':streets},null,{collapsed:true,position:'topright'}).addTo(clusterMap);
    clusterMapLayer=L.layerGroup().addTo(clusterMap);clusterMapReady=true;
  }
  function phaseColor(label){var key=keyText(label);if(/fase 1/.test(key))return'#e6a817';if(/fase 2/.test(key))return'#1591a3';if(/fase 3/.test(key))return'#0b7a53';return'#7b61a8';}
  function monitoringResultHtml(group){
    if(group.unmonitored)return'<div class="cluster-monitoring-result"><b>Belum dimonitor</b><br><small>Belum ada laporan hasil monitoring untuk polygon ini.</small></div>';
    var latest=group.latest||{},metrics=latest.metrics||{},survival=metricValue(metrics,metricDefs[2]),alive=metricValue(metrics,metricDefs[0]),dead=metricValue(metrics,metricDefs[1]),area=metricValue(metrics,metricDefs[6]);
    var rows=[['Tanggal terbaru',fmtDate(latest.date)],['Kondisi',latest.status&&latest.status.label||'—'],['Survival',survival===null?'—':numberFormat(survival)+'%'],['Hidup',alive===null?'—':numberFormat(alive)],['Mati/rusak',dead===null?'—':numberFormat(dead)],['Luas terpantau',area===null?'—':numberFormat(area)+' ha']];
    return'<div class="cluster-monitoring-result"><b>Hasil monitoring terbaru</b><table>'+rows.map(function(row){return'<tr><th>'+esc(row[0])+'</th><td>'+esc(row[1])+'</td></tr>';}).join('')+'</table><small>'+group.history.length+' laporan monitoring</small></div>';
  }
  function renderClusterResultSummary(groups,selected,pending){
    if(!clusterResultSummary)return;
    var monitoredGroups=groups.filter(function(group){return!group.unmonitored;}),alive=0,dead=0,area=0,planted=0,reports=0;
    monitoredGroups.forEach(function(group){var latest=group.latest||{},metrics=latest.metrics||{},live=metricValue(metrics,metricDefs[0]),lost=metricValue(metrics,metricDefs[1]),size=metricValue(metrics,metricDefs[6]);if(live!==null)alive+=live;if(lost!==null)dead+=lost;if(size!==null)area+=size;if(latest.plantedCount!==null&&latest.plantedCount!==undefined)planted+=Number(latest.plantedCount)||0;reports+=(group.history||[]).length;});
    var total=alive+dead,rate=total?alive/total*100:0,aliveWidth=total?alive/total*100:0,deadWidth=total?dead/total*100:0,title=selected.length?selected.join(' · '):'Semua donor, desa, dan fase';
    clusterResultSummary.innerHTML='<div class="cluster-result-head"><div><span class="eyebrow">RINGKASAN HASIL KLASTER</span><h3>Kondisi tanaman pada klaster terpilih</h3><p>Hanya laporan terbaru setiap objek yang dihitung agar histori tidak dijumlahkan berulang.</p></div></div><div class="cluster-result-row"><div class="cluster-result-name"><b>'+esc(title)+'</b><small>'+monitoredGroups.length+' objek dimonitor · '+reports+' laporan'+(pending?' · '+pending+' belum dimonitor':'')+'</small></div><div class="cluster-result-bar" role="img" aria-label="'+esc(numberFormat(rate))+' persen hidup"><span class="alive" style="width:'+aliveWidth+'%"></span><span class="dead" style="width:'+deadWidth+'%"></span></div><div class="cluster-result-rate">'+esc(numberFormat(rate))+'%</div><div class="cluster-result-stats"><span><b>'+esc(numberFormat(planted))+'</b><small>bibit pada objek dimonitor</small></span><span><b>'+esc(numberFormat(alive))+'</b><small>hidup</small></span><span><b>'+esc(numberFormat(dead))+'</b><small>mati/rusak</small></span><span><b>'+esc(numberFormat(area))+' ha</b><small>terpantau</small></span></div></div>';
  }
  function renderClusterMap(data){
    var panel=document.getElementById('cluster-map-panel');
    if(!panel)return;
    if(data&&data.type&&data.type!=='Penanaman Mangrove'){panel.hidden=true;return;}panel.hidden=false;
    var groups=clusterMapGroups(data),donors={},villages={},phases={},reporterValues={},submitValues={},combinations={};
    (data&&data.groups||[]).forEach(function(group){(group.history||[]).forEach(function(record){if(record.reporterKey)reporterValues[record.reporterKey]=record.reporter||record.reporterKey;var day=submitDateKey(record.submittedAt);if(day)submitValues[day]=record.submittedAt;});});
    groups.forEach(function(group){var d=clusterDimensions(group);donors[d.donor.key]=d.donor.label;villages[d.village.key]=d.village.label;phases[d.phase.key]=d.phase.label;var key=[d.donor.key,d.village.key,d.phase.key].join('|');if(!combinations[key])combinations[key]={donor:d.donor,village:d.village,phase:d.phase,count:0};combinations[key].count+=1;});
    fillClusterMapSelect(clusterMapReporter,reporterValues,'Semua pelapor');fillClusterMapSelect(clusterMapDonor,donors,'Semua donor');fillClusterMapSelect(clusterMapVillage,villages,'Semua desa');fillClusterMapSelect(clusterMapPhase,phases,'Semua fase');
    if(clusterMapSubmitted){var currentDate=clusterMapSubmitted.value;clusterMapSubmitted.innerHTML='<option value="">Semua tanggal</option>'+Object.keys(submitValues).sort().reverse().map(function(key){return'<option value="'+esc(key)+'">'+esc(fmtSubmitDay(submitValues[key]))+'</option>';}).join('');if(currentDate&&submitValues[currentDate])clusterMapSubmitted.value=currentDate;}
    if(!renderClusterMap.presetApplied){var params=new URLSearchParams(location.search),reporterPreset=keyText(params.get('reporter')||''),submittedPreset=params.get('submitted')||'';if(reporterValues[reporterPreset])clusterMapReporter.value=reporterPreset;if(submitValues[submittedPreset])clusterMapSubmitted.value=submittedPreset;renderClusterMap.presetApplied=true;}
    if(clusterMapChips)clusterMapChips.innerHTML=Object.keys(combinations).sort(function(a,b){var x=combinations[a],y=combinations[b];return x.donor.label.localeCompare(y.donor.label,'id')||x.village.label.localeCompare(y.village.label,'id')||x.phase.label.localeCompare(y.phase.label,'id');}).map(function(key){var item=combinations[key];return'<button type="button" class="cluster-map-chip" data-map-donor="'+esc(item.donor.key)+'" data-map-village="'+esc(item.village.key)+'" data-map-phase="'+esc(item.phase.key)+'"><b>'+esc(item.donor.label)+'</b> · '+esc(item.village.label)+' · '+esc(item.phase.label)+' ('+item.count+')</button>';}).join('');
    updateClusterMap(data);
  }
  function usesMangroveFilters(data){
    return Boolean(data && (!data.type || data.type==='Penanaman Mangrove'));
  }

  function matchesProgramFilters(group){
    var dimensions=clusterDimensions(group);
    return (!clusterMapDonor.value||dimensions.donor.key===clusterMapDonor.value)
      && (!clusterMapVillage.value||dimensions.village.key===clusterMapVillage.value)
      && (!clusterMapPhase.value||dimensions.phase.key===clusterMapPhase.value);
  }

  function hasReportFilters(){
    return Boolean(clusterMapReporter.value||clusterMapSubmitted.value);
  }

  function updateClusterMap(data){
    ensureClusterMap();if(!clusterMapReady)return;
    var reportMode=hasReportFilters();
    if(reportMode){
      var reports=selectedReportRecords(data),spatial=spatialReportGroups(reports),overlaps=0,reportBounds=L.latLngBounds([]);clusterMapLayer.clearLayers();
      spatial.forEach(function(item,index){var ids=reportObjectIds(item.records),overlapping=ids.length>1;if(overlapping)overlaps+=1;var layer=L.geoJSON({type:'Feature',geometry:item.geometry,properties:{}},{style:{color:overlapping?'#a5411f':'#087653',weight:overlapping?4:3,fillColor:overlapping?'#e97743':'#14a978',fillOpacity:.3}}).bindPopup(reportClusterPopup(item,index));layer.addTo(clusterMapLayer);var layerBounds=layer.getBounds();if(layerBounds.isValid())reportBounds.extend(layerBounds);if(overlapping){L.marker(layerBounds.getCenter(),{icon:L.divIcon({className:'monitor-map-cluster-label',html:String(ids.length),iconSize:[28,28]})}).bindPopup(reportClusterPopup(item,index)).addTo(clusterMapLayer);}});
      if(reportBounds.isValid())clusterMap.fitBounds(reportBounds.pad(.12),{maxZoom:17});else clusterMap.setView([1.45,102.05],10);setTimeout(function(){clusterMap.invalidateSize();},0);
      var labels=[clusterMapReporter,clusterMapSubmitted,clusterMapDonor,clusterMapVillage,clusterMapPhase].map(function(select){return select&&select.options[select.selectedIndex]&&select.options[select.selectedIndex].text||'';}).filter(function(label){return label&&!/^Semua /.test(label);});
      if(clusterMapSummary)clusterMapSummary.innerHTML='<strong>'+reports.length+' laporan · '+spatial.length+' polygon spasial</strong><p>'+esc(labels.join(' · '))+(overlaps?'<br>'+overlaps+' klaster tumpang tindih':'')+'</p><div class="cluster-map-summary-list">'+spatial.map(function(item,index){var ids=reportObjectIds(item.records);return'<a href="#cluster-map"><b>'+(ids.length>1?'Klaster tumpang tindih':'Polygon '+(index+1))+'</b>'+esc(ids.join(' · '))+'<br>'+item.records.length+' laporan</a>';}).join('')+'</div>';
      renderClusterResultSummary((data&&data.groups||[]).filter(function(group){return(group.history||[]).some(function(record){return reports.indexOf(record)>-1;});}),labels,0);return;
    }
    var groups=clusterMapGroups(data).filter(matchesProgramFilters);
    clusterMapLayer.clearLayers();var bounds=L.latLngBounds([]),mapped=0,monitored=0,pending=0,totalArea=0,totalPlanted=0;
    groups.forEach(function(group){var geometry=mapGeometry(group),latest=group.latest||{},d=clusterDimensions(group);if(!geometry)return;var feature={type:'Feature',geometry:geometry,properties:{}},detailHref=group.unmonitored?'webgis.html?layer=area_mangrove&object='+encodeURIComponent(group.key):'monitoring-detail.html?object='+encodeURIComponent(group.key)+'&title='+encodeURIComponent(group.label||latest.title||'Objek monitoring'),detailLabel=group.unmonitored?'Buka objek pada peta →':'Buka seluruh histori monitoring →';var layer=L.geoJSON(feature,{style:{color:phaseColor(d.phase.label),weight:3,dashArray:group.unmonitored?'7 6':null,fillColor:phaseColor(d.phase.label),fillOpacity:group.unmonitored?0.12:0.3}}).bindPopup('<div class="cluster-map-popup"><strong>'+esc(group.label||latest.title||'Objek monitoring')+'</strong><p>'+esc(d.donor.label)+'<br>'+esc(d.village.label)+' · '+esc(d.phase.label)+'</p>'+monitoringResultHtml(group)+'<a href="'+detailHref+'">'+detailLabel+'</a></div>',{maxWidth:330});layer.addTo(clusterMapLayer);var layerBounds=layer.getBounds();if(layerBounds.isValid())bounds.extend(layerBounds);mapped+=1;if(group.unmonitored)pending+=1;else monitored+=1;var area=metricValue(latest.metrics||{},metricDefs[6]);if(area!==null)totalArea+=area;if(latest.plantedCount!==null&&latest.plantedCount!==undefined)totalPlanted+=Number(latest.plantedCount)||0;});
    if(bounds.isValid())clusterMap.fitBounds(bounds.pad(.12),{maxZoom:17});else clusterMap.setView([1.45,102.05],10);setTimeout(function(){clusterMap.invalidateSize()},0);
    var selected=[clusterMapDonor&&clusterMapDonor.options[clusterMapDonor.selectedIndex].text,clusterMapVillage&&clusterMapVillage.options[clusterMapVillage.selectedIndex].text,clusterMapPhase&&clusterMapPhase.options[clusterMapPhase.selectedIndex].text].filter(function(label){return label&&!/^Semua /.test(label);});
    renderClusterResultSummary(groups,selected,pending);
    if(clusterMapSummary)clusterMapSummary.innerHTML='<strong>'+mapped+' polygon program</strong><p>'+(selected.length?esc(selected.join(' · ')):'Semua donor, desa, dan fase')+'<br>'+monitored+' sudah dimonitor · '+pending+' belum dimonitor<br>'+esc(numberFormat(totalArea))+' ha area program · '+esc(numberFormat(totalPlanted))+' bibit tertanam.</p><div class="cluster-map-summary-list">'+groups.slice(0,12).map(function(group){var d=clusterDimensions(group),latest=group.latest||{},href=group.unmonitored?'webgis.html?layer=area_mangrove&object='+encodeURIComponent(group.key):'monitoring-detail.html?object='+encodeURIComponent(group.key)+'&title='+encodeURIComponent(group.label||latest.title||'Objek monitoring'),result=group.unmonitored?'Belum dimonitor':fmtDate(latest.date)+' · '+(latest.status&&latest.status.label||'Sudah dimonitor');return'<a href="'+href+'"><b>'+esc(group.label||latest.title||'Objek monitoring')+'</b>'+esc(d.village.label)+' · '+esc(d.phase.label)+'<br>'+esc(result)+'</a>';}).join('')+'</div>';
  }

  function loadMasterMangrove(){
    if(typeof fetch!=='function')return;
    fetch('data/area_mangrove.geojson?v=20260909-cluster-map1',{cache:'default'}).then(function(response){if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).then(function(payload){masterMangroveGroups=(payload.features||[]).map(normalizeMasterMangrove).filter(Boolean);if(activeData)renderClusterMap(activeData);}).catch(function(){});
  }

  function render(data){
    applyMasterObjectData(data);
    normalizeCompiledVillages(data.groups);
    activeData=data;
    var sharedFilters=usesMangroveFilters(data);
    for (var id of ['compilation-group-label','compilation-group-value-label']) document.getElementById(id).hidden=sharedFilters;
    renderClusterMap(data);
    var matchedReports=sharedFilters&&hasReportFilters()?new Set(selectedReportRecords(data)):null;
    var summary=data.summary||{};
    var kpiItems=[
      ['Objek dipantau',summary.objects,'objek'],['Laporan masuk',summary.reports,'laporan'],
      ['Pelapor aktif',summary.reporters,'orang'],['Luas terpantau',summary.area,'ha'],
      ['Tanaman hidup',summary.alive,'pohon'],['Tanaman mati/rusak',summary.dead,'pohon'],
      ['Bibit tertanam',summary.planted,'bibit'],['Kondisi hidup',summary.condition,'%']
    ];
    kpis.innerHTML=kpiItems.map(function(item){return'<article><span>'+esc(item[0])+'</span><strong>'+esc(item[1]==null?'—':numberFormat(item[1]))+'</strong><small>'+esc(item[2])+'</small></article>';}).join('');
    reporters.innerHTML=(data.reporters||[]).map(function(item){return'<button type="button" class="reporter-pill" data-reporter-key="'+esc(item.key||keyText(item.name))+'"><b>'+esc(item.name)+'</b> · '+item.reports+' laporan · '+Object.keys(item.objects||{}).length+' objek</button>';}).join('')||'<span class="muted">Belum ada nama pelapor.</span>';
    var groups=(data.groups||[]).filter(function(group){
      var value=clusterValue&&clusterValue.value||'';
      var mode=cluster&&cluster.value||'object';
      var latest=group.latest||{};
      var query=String(search&&search.value||'').toLowerCase();
      var matchesValue=!value||
        (mode==='village'&&group.villageKeys&&group.villageKeys[value])||
        (mode==='reporter'&&group.reporterKeys&&group.reporterKeys[value])||
        (mode==='donor'&&group.donorKeys&&group.donorKeys[value])||
        (mode==='phase'&&group.phaseKeys&&group.phaseKeys[value]);
      var hay=[group.label,latest.title,latest.location,latest.village,latest.reporter,latest.donor,latest.phase,group.objectCode].join(' ').toLowerCase();
      if(sharedFilters){
        matchesValue=matchedReports
          ? (group.history||[]).some(function(record){return matchedReports.has(record);})
          : matchesProgramFilters(group);
      }
      return matchesValue&&(!query||hay.indexOf(query)>-1);
    });
    count.textContent=groups.length+' objek';
    renderVillageChart(groups);
    objects.innerHTML=groups.map(function(group){
      var latest=group.latest||{};
      var quick=latestMetrics(group).map(function(item){return'<span><small>'+esc(item.definition.label)+'</small><b>'+esc(numberFormat(item.value))+' '+esc(item.definition.unit)+'</b></span>';}).join('');
      var href='monitoring-detail.html?object='+encodeURIComponent(group.key)+'&title='+encodeURIComponent(group.label||latest.title||'Objek monitoring');
      return'<article class="compilation-object">'+
        '<div class="compilation-object-head"><div><span class="type-label">'+esc(String(latest.type||'Monitoring').toUpperCase())+'</span><h3>'+esc(group.label||latest.title||'Objek monitoring')+'</h3><span class="compilation-object-meta">'+esc(latest.location||'Lokasi belum dicantumkan')+(latest.reporter?' · Pelapor terakhir: '+esc(latest.reporter):'')+'</span></div><span class="status '+esc(latest.status&&latest.status.key||'baik')+'">'+esc(latest.status&&latest.status.label||'')+'</span></div>'+
        (quick?'<div class="object-quick-metrics">'+quick+'</div>':'')+
        trendSVG(group)+
        '<div class="compilation-object-actions"><small>'+group.history.length+' laporan · terakhir '+esc(fmtDate(latest.date))+'</small><a href="'+href+'" data-object-key="'+esc(group.key)+'">Buka detail objek →</a></div>'+
      '</article>';
    }).join('')||'<div class="empty">Belum ada objek dalam kompilasi ini.</div>';
    renderClusterMap(data);
  }

  function refreshClusterValues(){
    if(!activeData||!clusterValue||usesMangroveFilters(activeData))return;
    var mode=cluster.value;
    var values={};
    (activeData.groups||[]).forEach(function(group){
      var latest=group.latest||{};
      if(mode==='village'&&latest.villageKey)values[latest.villageKey]=latest.village||latest.location||latest.villageKey;
      if(mode==='reporter'){
        (group.history||[]).forEach(function(record){
          if(record.reporterKey)values[record.reporterKey]=record.reporter||record.reporterKey;
        });
      }
      if(mode==='donor'&&latest.donorKey)values[latest.donorKey]=latest.donor||latest.donorKey;
      if(mode==='phase'&&latest.phaseKey)values[latest.phaseKey]=latest.phase||latest.phaseKey;
    });
    clusterValue.parentElement.style.display=mode==='object'?'none':'';
    clusterValue.innerHTML='<option value="">Semua</option>'+Object.keys(values).sort().map(function(key){
      return'<option value="'+esc(key)+'">'+esc(values[key])+'</option>';
    }).join('');
    render(activeData);
  }

  if(cluster)cluster.addEventListener('change',refreshClusterValues);
  if(clusterValue)clusterValue.addEventListener('change',function(){render(activeData);});
  if(search)search.addEventListener('input',function(){render(activeData);});
  [clusterMapReporter,clusterMapSubmitted,clusterMapDonor,clusterMapVillage,clusterMapPhase].forEach(function(select){if(select)select.addEventListener('change',function(){if(activeData)render(activeData);});});
  var clusterMapReset=document.getElementById('cluster-map-reset');if(clusterMapReset)clusterMapReset.addEventListener('click',function(){clusterMapReporter.value='';clusterMapSubmitted.value='';clusterMapDonor.value='';clusterMapVillage.value='';clusterMapPhase.value='';if(activeData)render(activeData);});
  if(clusterMapChips)clusterMapChips.addEventListener('click',function(event){var button=event.target.closest('[data-map-donor]');if(!button)return;clusterMapDonor.value=button.getAttribute('data-map-donor');clusterMapVillage.value=button.getAttribute('data-map-village');clusterMapPhase.value=button.getAttribute('data-map-phase');if(activeData)render(activeData);document.getElementById('cluster-map').scrollIntoView({behavior:'smooth',block:'center'});});

  if(villageChart)villageChart.addEventListener('click',function(event){
    var row=event.target.closest('[data-village-chart-key]');
    if(!row||!cluster||!clusterValue)return;
    if(usesMangroveFilters(activeData)){
      clusterMapVillage.value=row.getAttribute('data-village-chart-key');
      render(activeData);
      clusterMapVillage.focus();
      return;
    }
    cluster.value='village';
    refreshClusterValues();
    clusterValue.value=row.getAttribute('data-village-chart-key');
    render(activeData);
    clusterValue.focus();
  });

  if(reporters)reporters.addEventListener('click',function(event){
    var button=event.target.closest('[data-reporter-key]');
    if(!button||!cluster||!clusterValue)return;
    if(usesMangroveFilters(activeData)){
      clusterMapReporter.value=button.getAttribute('data-reporter-key');
      render(activeData);
      clusterMapReporter.focus();
      return;
    }
    cluster.value='reporter';
    refreshClusterValues();
    clusterValue.value=button.getAttribute('data-reporter-key');
    render(activeData);
    clusterValue.focus();
    if(objects)objects.scrollIntoView({behavior:'smooth',block:'start'});
  });

  document.addEventListener('click',function(event){
    var link=event.target.closest('[data-object-key]');
    if(!link)return;
    var key=link.getAttribute('data-object-key');
    var group=activeData&&activeData.groups&&activeData.groups.find(function(item){return item.key===key;});
    if(group){
      try{sessionStorage.setItem('monitoring-detail',JSON.stringify({objectKey:group.key,objectId:group.objectCode||'',generatedAt:Date.now(),group:group}));}catch(e){}
    }
  });

  var saved=null;
  var requestedTypeParam=new URLSearchParams(location.search).get('type')||'';
  var requestedType=requestedTypeParam?reportType({},{monitoringType:requestedTypeParam}):'';
  var storageKey=requestedType?'monitoring-compilation:'+String(requestedType).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim():'monitoring-compilation';
  try{saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch(e){}
  if(requestedType){
    var heading=document.querySelector('.compilation-hero h1');
    if(heading)heading.textContent='Monitoring '+requestedType;
  }
  if(saved&&saved.groups&&saved.identityVersion===2){
    render(saved);
    refreshClusterValues();
  }else{
    objects.innerHTML='<div class="loading">Memuat laporan monitoring terpublikasi…</div>';
    kpis.innerHTML='';
    reporters.innerHTML='<span class="muted">Menghubungkan ke sumber data publik…</span>';
    if(villageChart)villageChart.innerHTML='<div class="village-chart-empty">Menghubungkan ke sumber data publik…</div>';
  }
  loadPublished(requestedType,storageKey);
  loadMasterMangrove();
})();
