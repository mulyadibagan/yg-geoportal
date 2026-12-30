(function () {
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbxUe4QyBvSiL9UJsL-nsJ5XrohDabwqhYYR9q5CTgLYiW1ZCfVy429iMlpU-lCDUSvvRg/exec';
  var SNAPSHOT_URL = 'https://yg-webgis-public-data-staging.yg-webgis-public-data-worker.workers.dev/snapshots/current/dashboard.json';
  var all = [];
  var sourceCounts = { baseline: 0, publishedTraining: 0, publishedEngagement: 0, latestPublished: '' };
  var evidenceById = {};

  function text(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function parse(v) { if (!v) return {}; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return {}; } }
  function esc(v) { return text(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(v) { var url = text(v); return /^https?:\/\//i.test(url) ? url : ''; }
  function driveId(v) {
    var url = text(v);
    var patterns = [
      /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i,
      /drive\.google\.com\/open\?id=([A-Za-z0-9_-]+)/i,
      /drive\.google\.com\/uc\?(?:[^#]*&)?id=([A-Za-z0-9_-]+)/i,
      /[?&]id=([A-Za-z0-9_-]+)/i
    ];
    for (var i = 0; i < patterns.length; i += 1) {
      var match = url.match(patterns[i]);
      if (match && match[1]) return match[1];
    }
    return '';
  }
  function photoUrl(v) {
    var url = safeUrl(v);
    var id = driveId(url);
    return id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1200' : url;
  }

  function documentUrls(v) {
    var values = [];
    if (Array.isArray(v)) {
      values = v;
    } else if (v && typeof v === 'object') {
      values = [v.url || v.webViewLink || v.fileUrl];
    } else {
      var raw = text(v);
      if (raw.charAt(0) === '[') {
        try { values = JSON.parse(raw); } catch (e) { values = []; }
      }
      if (!values.length && raw) values = raw.split(/\r?\n|\s*,\s*|\s+(?=https?:\/\/)/);
    }
    var seen = {};
    return values.map(function (item) {
      return safeUrl(typeof item === 'object' ? (item.url || item.webViewLink || item.fileUrl) : item);
    }).filter(function (url) {
      if (!url || seen[url]) return false;
      seen[url] = 1;
      return true;
    });
  }

  function jsonp(url) {
    return new Promise(function (resolve, reject) {
      var cb = 'ygCapacity' + Date.now() + Math.floor(Math.random() * 1000);
      var s = document.createElement('script');
      var timer;
      window[cb] = function (data) {
        clearTimeout(timer);
        delete window[cb];
        s.remove();
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (error) {}
        }
        resolve(data);
      };
      s.onerror = function () {
        clearTimeout(timer);
        delete window[cb];
        s.remove();
        reject(new Error('API'));
      };
      s.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'callback=' + cb;
      document.head.appendChild(s);
      timer = setTimeout(function () {
        if (window[cb]) {
          delete window[cb];
          s.remove();
          reject(new Error('timeout'));
        }
      }, 15000);
    });
  }

  function dateValue(v) {
    var value = text(v);
    if (!value) return null;
    var local = value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\D.*)?$/);
    if (local) {
      var d = new Date(Date.UTC(Number(local[3]), Number(local[2]) - 1, Number(local[1])));
      return isNaN(d.getTime()) ? null : d;
    }
    var parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  function yearOf(v) { var d = dateValue(v); return d ? String(d.getUTCFullYear()) : ''; }
  function formatDate(v) { if (!v) return '-'; var d = dateValue(v); return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : v; }
  function buildLiveSessionDetailUrl(sessionId) {
    return 'prepost-live-session.html?session=' + encodeURIComponent(text(sessionId));
  }

  function liveRecord(feature) {
    var p = feature.properties || {};
    var info = parse(p.proposedInformation);
    var changes = parse(p.proposedChanges);
    var c = capacityPayload(p);
    var administrativeLocation = [p.village, p.district, p.regency].map(text).filter(Boolean).join(', ');
    var metadata = p.targetFeatureProperties || {};
    var id = text(p.reportId || p.Source_Report_ID);
    var title = text(p.title);
    var hasNarrativeTitle = id === 'YG-20261029-201453-584' &&
      title.startsWith('Kegiatan Pelatihan Teknik Panen dan Pasca Panen Kopi Liberika ini');
    return {
      kind: 'training',
      id: id,
      name: hasNarrativeTitle ? 'Pelatihan Teknik Panen dan Pascapanen Kopi Liberika di Desa Temiang' :
        title || 'Kegiatan peningkatan kapasitas',
      reportNarrative: hasNarrativeTitle ? title : '',
      date: text(p.activityDate) || text(p.publishedAt),
      location: text(p.locationName) || administrativeLocation,
      regency: text(p.regency),
      male: num(c.maleParticipants),
      female: num(c.femaleParticipants),
      totalParticipants: num(c.totalParticipants) || undefined,
      youth: num(c.youthTotal),
      target: text(c.participantTarget),
      donor: text(c.donor || metadata.Donor || metadata.Donor_Cluster || metadata.Nama_Donor),
      partner: text(c.partnerOrResourcePerson),
      topic: text(c.topic),
      group: text(c.communityGroup),
      supportSessionId: text(c.supportSessionId),
      supportTestSummary: c.supportTestSummary && typeof c.supportTestSummary === 'object'
        ? c.supportTestSummary : parse(c.supportTestSummary),
      documents: documentUrls(p.documentUrls).concat(documentUrls(p.documents), documentUrls(p.documentUrl), documentUrls(c.documentUrls), documentUrls(c.documentUrl)),
      photos: Array.isArray(p.photos) ? p.photos : []
    };
  }

  function reconcileDonor(record) {
    if (text(record.donor)) return record;
    var haystack = [record.name, record.location, record.regency, record.target, record.partner, record.topic, record.group]
      .map(text).join(' ').toLowerCase();
    var donor = '';

    // Only infer from programme/location combinations recorded in data/donors.json.
    if (/buruk bakul|kelapa pati|sepahat/.test(haystack) &&
        /mangrove|bakau|nipah|pesisir|ekowisata|produk kreatif|digital communication/.test(haystack)) {
      donor = 'Aramco Asia Singapore';
    } else if (/pedekik|dayun|temiang|tanjung kuras|siak/.test(haystack) &&
        /kopi|coffee|liberica|nursery|agroforestr|gambut|peat|zero[ -]?burning|rspo/.test(haystack)) {
      donor = 'Global Environment Centre';
    } else if (/siarang[ -]?arang/.test(haystack)) {
      donor = 'Pertamina Foundation';
    } else if (/pematang duku/.test(haystack) &&
        /gambut|peat|zero[ -]?burning|restor|rehabilit|pertanian/.test(haystack)) {
      donor = 'Pan Pacific Conservation Foundation (PPCF)';
    }

    if (donor) {
      record.donor = donor;
      record.donorSource = 'programme';
    }
    return record;
  }

  function capacityPayload(properties) {
    var p=properties||{};
    var info=parse(p.proposedInformation);
    var changes=parse(p.proposedChanges);
    var capacity=changes.capacityBuilding||info.capacityBuilding||{};
    if(!Object.keys(capacity).length&&(
      info.maleParticipants!==undefined||info.femaleParticipants!==undefined||
      info.participantTarget!==undefined||info.topic!==undefined
    ))capacity=info;
    return capacity;
  }

  function isCapacityFeature(feature) {
    var p=feature&&feature.properties||{};
    var status = text(p.status).toLowerCase();
    if (status && !/^(sudah dipublikasikan|published)$/.test(status)) return false;
    return /^(capacity building|pelatihan)$/i.test(text(p.reportType || p.Kategori))||Object.keys(capacityPayload(p)).length>0;
  }

  function activityEngagementRecord(feature) {
    var p = feature.properties || {};
    var metadata = p.targetFeatureProperties || {};
    var participants = num(metadata.Jumlah_Peserta || metadata.Peserta);
    var female = num(metadata.Peserta_Perempuan || metadata.Perempuan);
    if (!participants) return null;
    return {
      kind: 'activity-engagement',
      activityType: text(metadata.Jenis_Kegiatan || metadata.Kategori || metadata.Program) || 'Kegiatan lapangan',
      id: text(p.reportId),
      name: text(p.title) || 'Kegiatan pelibatan masyarakat',
      date: text(p.activityDate) || text(p.publishedAt),
      location: text(p.locationName) || [p.village, p.district, p.regency].map(text).filter(Boolean).join(', '),
      regency: text(p.regency),
      male: Math.max(0, participants - female),
      female: female,
      youth: num(metadata.Peserta_Pemuda),
      target: text(metadata.Kelompok_Terlibat),
      donor: text(metadata.Donor || metadata.Donor_Cluster || metadata.Nama_Donor),
      partner: text(metadata.Kelompok_Terlibat),
      topic: text(metadata.Jenis_Kegiatan) || 'Pelibatan masyarakat dalam kegiatan lapangan',
      group: text(metadata.Kelompok_Terlibat),
      documents: [],
      photos: Array.isArray(p.photos) ? p.photos : []
    };
  }

  function populateFilters() {
    ['year', 'regency'].forEach(function (key) {
      var select = document.getElementById('capacity-' + key);
      if (!select) return;
      select.innerHTML = key === 'year'
        ? '<option value="">Semua tahun</option>'
        : '<option value="">Semua kabupaten</option>';
      var vals = {};
      all.forEach(function (r) {
        var v = key === 'year' ? yearOf(r.date) : text(r.regency);
        if (v) vals[v] = 1;
      });
      Object.keys(vals).sort().forEach(function (v) {
        var o = document.createElement('option');
        o.value = v;
        o.textContent = v;
        select.appendChild(o);
      });
    });
  }

  function renderCapacity() {
    var searchNode = document.getElementById('capacity-search');
    var yearNode = document.getElementById('capacity-year');
    var regencyNode = document.getElementById('capacity-regency');
    var box = document.getElementById('capacity-list');
    if (!searchNode || !yearNode || !regencyNode || !box) return;

    var q = text(searchNode.value).toLowerCase();
    var year = yearNode.value;
    var reg = regencyNode.value;
    var rows = all.filter(function (r) {
      var hay = [r.name, r.location, r.target, r.partner, r.topic, r.group].join(' ').toLowerCase();
      return (!q || hay.indexOf(q) > -1) && (!year || yearOf(r.date) === year) && (!reg || r.regency === reg);
    });

    var total = rows.reduce(function (n, r) { return n + participantCount(r); }, 0);
    var women = rows.reduce(function (n, r) { return n + num(r.female); }, 0);
    var youth = rows.reduce(function (n, r) { return n + num(r.youth); }, 0);

    var activitiesNode = document.getElementById('capacity-stat-activities');
    var participantsNode = document.getElementById('capacity-stat-participants');
    var womenNode = document.getElementById('capacity-stat-women');
    var youthNode = document.getElementById('capacity-stat-youth');
    if (activitiesNode) activitiesNode.textContent = rows.length.toLocaleString('id-ID');
    if (participantsNode) participantsNode.textContent = total.toLocaleString('id-ID');
    if (womenNode) womenNode.textContent = women.toLocaleString('id-ID');
    if (youthNode) youthNode.textContent = youth ? youth.toLocaleString('id-ID') : '-';
    var sourceNode = document.getElementById('capacity-source-status');
    if(sourceNode){
      var scope=text(document.body.getAttribute('data-capacity-scope')).toLowerCase();
      var sourceText=scope==='community'
        ? sourceCounts.publishedEngagement.toLocaleString('id-ID')+' laporan pelibatan terpublikasi'
        : sourceCounts.baseline.toLocaleString('id-ID')+' arsip tervalidasi + '+
          sourceCounts.publishedTraining.toLocaleString('id-ID')+' laporan pelatihan terpublikasi';
      sourceNode.textContent=sourceText+' · setiap kegiatan dihitung satu kali'+
        (sourceCounts.latestPublished?' · aktivitas terbaru '+formatDate(sourceCounts.latestPublished):'')+'.';
    }

    if (!rows.length) {
      box.innerHTML = '<div class="capacity-empty">Belum ada kegiatan yang sesuai dengan filter.</div>';
      return;
    }

    box.innerHTML = rows
      .sort(function (a, b) {
        var ad = dateValue(a.date);
        var bd = dateValue(b.date);
        return (bd ? bd.getTime() : 0) - (ad ? ad.getTime() : 0);
      })
      .map(function (r) {
        var photos = (r.photos || []).slice(0, 5).map(function (u) {
          return '<img src="' + esc(photoUrl(u)) + '" alt="Dokumentasi ' + esc(r.name) + '" loading="lazy">';
        }).join('');
        var documents = evidenceLinks(r).map(function (item) {
          return '<a class="capacity-document" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">' + esc(item.label) + '</a>';
        }).join('');
        var testSummary = r.supportTestSummary || {};
        var posttest = r.supportSessionId
          ? '<div class="capacity-posttest-summary"><div><span>POST-TEST SESSION</span>' +
            '<strong>' + num(testSummary.postRespondents).toLocaleString('id-ID') +
            ' responden post-test</strong><small>Skor rata-rata ' +
            num(testSummary.postAvgScore).toLocaleString('id-ID', { maximumFractionDigits: 2 }) +
            (num(testSummary.completionRate) ? ' · completion ' +
              num(testSummary.completionRate).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + '%' : '') +
            '</small></div><a href="' + esc(buildLiveSessionDetailUrl(r.supportSessionId)) +
            '">Buka detail post-test →</a></div>'
          : '';
        return '' +
          '<article class="capacity-card" data-capacity-report-id="' + esc(r.id || '') + '">' +
            '<div class="capacity-card__head">' +
              '<div><span class="type-label">' + (r.kind === 'activity-engagement' ? 'PELAPORAN PELIBATAN · ' + esc(r.activityType || 'KEGIATAN LAPANGAN') : 'PELATIHAN / CAPACITY BUILDING') + '</span><h3>' + esc(r.name) + '</h3><p class="capacity-card__location">Lokasi: ' + esc(r.location || '-') + '</p></div>' +
              '<time>' + esc(formatDate(r.date)) + (r.endDate ? ' – ' + esc(formatDate(r.endDate)) : '') + '</time>' +
            '</div>' +
            '<div class="capacity-card__metrics">' +
              '<span>' + participantCount(r).toLocaleString('id-ID') + ' peserta</span>' +
              (r.male !== undefined && r.male !== null ? '<span>' + num(r.male) + ' laki-laki</span>' : '') +
              (r.female !== undefined && r.female !== null ? '<span>' + num(r.female) + ' perempuan</span>' : '') +
              (num(r.youth) ? '<span>' + num(r.youth) + ' pemuda</span>' : '') +
            '</div>' +
            '<div class="capacity-card__details">' +
              '<p><strong>Sasaran peserta</strong>' + esc(r.target || r.group || '-') + '</p>' +
              '<p><strong>Donor</strong>' + esc(r.donor || '-') +
                (r.donorSource === 'programme' ? '<small style="display:block;color:#547064;margin-top:4px">Diselaraskan dari program donor terverifikasi</small>' : '') + '</p>' +
              '<p><strong>Mitra/Narasumber</strong>' + esc(r.partner || '-') + '</p>' +
              '<p><strong>Topik/Materi</strong>' + esc(r.topic || '-') + '</p>' +
            '</div>' +
            (r.summary ? '<p class="capacity-card__summary">' + esc(r.summary) + '</p>' : '') +
            (r.reportNarrative ? '<details><summary>Uraian kegiatan</summary><p class="capacity-card__summary">' +
              esc(r.reportNarrative) + '</p></details>' : '') +
            (r.evaluation ? '<p class="capacity-card__evaluation"><strong>Hasil evaluasi: </strong>' + esc(r.evaluation) + '</p>' : '') +
            (documents ? '<div class="capacity-documents">' + documents + '</div>' : '') +
            posttest +
            (photos ? '<div class="capacity-photos">' + photos + '</div>' : '') +
          '</article>';
      }).join('');

    var requestedReport = new URLSearchParams(window.location.search).get('report');
    if (requestedReport) {
      var requestedCard = Array.prototype.find.call(
        box.querySelectorAll('[data-capacity-report-id]'),
        function (card) { return card.dataset.capacityReportId === requestedReport; }
      );
      if (requestedCard) {
        requestedCard.classList.add('is-requested-report');
        window.requestAnimationFrame(function () {
          requestedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          requestedCard.focus({ preventScroll: true });
        });
        requestedCard.tabIndex = -1;
      }
    }
  }

  function participantCount(record) {
    return num(record.totalParticipants) || num(record.male) + num(record.female);
  }

  function evidenceLinks(record) {
    var seen = {};
    var links = (record.evidenceLinks || []).concat(documentUrls(record.documents).map(function (url, index) {
      return { label: 'Materi ' + (index + 1), url: url };
    }), documentUrls(record.documentUrl).map(function (url) {
      return { label: 'Dokumen kegiatan', url: url };
    }));
    return links.filter(function (item) {
      var url = safeUrl(item && item.url);
      if (!url || seen[url]) return false;
      seen[url] = true;
      return true;
    }).map(function (item) { return { label: text(item.label) || 'Dokumen kegiatan', url: safeUrl(item.url) }; });
  }

  function mergeCapacityRecords(records) {
    var result = [], byId = {}, byEvent = {};
    records.forEach(function (record) {
      var row = Object.assign({}, record);
      var id = text(row.id);
      var eventKey = [text(row.name).toLowerCase(), dateValue(row.date) && dateValue(row.date).toISOString().slice(0, 10), text(row.location).toLowerCase()].join('|');
      var index = id ? byId[id] : undefined;
      if (index === undefined && row.name && row.date && row.location) index = byEvent[eventKey];
      if (index !== undefined) {
        var previous = result[index];
        var merged = Object.assign({}, previous);
        Object.keys(row).forEach(function (key) {
          if (row[key] !== undefined && row[key] !== null && row[key] !== '') merged[key] = row[key];
        });
        merged.documents = documentUrls(previous.documents).concat(documentUrls(row.documents));
        merged.evidenceLinks = (previous.evidenceLinks || []).concat(row.evidenceLinks || []);
        merged.photos = Array.from(new Set((previous.photos || []).concat(row.photos || [])));
        result[index] = merged;
      } else {
        index = result.length;
        result.push(row);
      }
      if (id) byId[id] = index;
      if (row.name && row.date && row.location) byEvent[eventKey] = index;
    });
    return result;
  }

  async function capacityJson(url) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;
    try {
      var response = await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function publishedFeatures(data) {
    var reports = data && data.capacitySources && data.capacitySources.reports;
    var features = reports ? reports.features : data && data.features;
    if (!Array.isArray(features)) throw new Error('Format laporan tidak valid');
    return features.filter(function (feature) {
      var status = text(feature && feature.properties && feature.properties.status).toLowerCase();
      return !status || /^(sudah dipublikasikan|published)$/.test(status);
    });
  }

  async function loadCapacity() {
    var historical = [], published = [];
    function refreshCapacity() {
      var live = published.filter(isCapacityFeature).map(liveRecord);
      sourceCounts.baseline = historical.length;
      sourceCounts.publishedTraining = live.length;
      var engagement = published.filter(function (feature) {
        var metadata = feature.properties && feature.properties.targetFeatureProperties || {};
        return !isCapacityFeature(feature) && num(metadata.Jumlah_Peserta || metadata.Peserta || metadata.participants) > 0;
      }).map(activityEngagementRecord).filter(Boolean);
      sourceCounts.publishedEngagement = engagement.length;
      all = mergeCapacityRecords(historical.concat(live, engagement)).map(function (row) {
        var evidence = evidenceById[row.id] || {};
        var enriched = Object.assign({}, row, evidence);
        enriched.documents = documentUrls(row.documents).concat(documentUrls(evidence.documents));
        enriched.evidenceLinks = (row.evidenceLinks || []).concat(evidence.evidenceLinks || []);
        enriched.photos = Array.from(new Set((row.photos || []).concat(evidence.photos || [])));
        return reconcileDonor(enriched);
      });
      var scope = text(document.body.getAttribute('data-capacity-scope')).toLowerCase();
      if (scope === 'community') all = all.filter(function (row) { return row.kind === 'activity-engagement'; });
      if (scope === 'training') all = all.filter(function (row) { return row.kind === 'training'; });
      sourceCounts.latestPublished = all.map(function (row) { return row.date; }).filter(Boolean).sort(function (a, b) {
        return (dateValue(b) || new Date(0)) - (dateValue(a) || new Date(0));
      })[0] || '';
      var selections = {};
      ['year', 'regency'].forEach(function (key) {
        var node = document.getElementById('capacity-' + key);
        if (node) selections[key] = node.value;
      });
      populateFilters();
      Object.keys(selections).forEach(function (key) {
        var node = document.getElementById('capacity-' + key);
        if (node && Array.prototype.some.call(node.options, function (option) { return option.value === selections[key]; })) node.value = selections[key];
      });
      renderCapacity();
    }
    function acceptReports(data) {
      var incoming = publishedFeatures(data);
      // Merge sources instead of replacing the archive with an empty or partial response.
      var byId = {};
      published.concat(incoming).forEach(function (feature) {
        var p = feature.properties || {};
        var id = text(p.reportId || p.Source_Report_ID);
        if (!id) return;
        var previous = byId[id];
        byId[id] = previous ? Object.assign({}, previous, feature, {
          properties: Object.assign({}, previous.properties, p, {
            photos: Array.from(new Set((previous.properties.photos || []).concat(p.photos || []))),
            documentUrls: documentUrls(previous.properties.documentUrls).concat(documentUrls(previous.properties.documentUrl), documentUrls(p.documentUrls), documentUrls(p.documentUrl))
          })
        }) : feature;
      });
      published = Object.keys(byId).map(function (id) { return byId[id]; });
      refreshCapacity();
    }
    await Promise.all([
      capacityJson('data/capacity-building.json?v=20261008-restore1').then(function (rows) {
        if (!Array.isArray(rows)) throw new Error('Format arsip tidak valid');
        historical = rows.map(function (row) { return Object.assign({ kind: 'training' }, row); });
        refreshCapacity();
      }).catch(function () {}),
      capacityJson('data/capacity-building-evidence.json?v=20261008-restore1').then(function (data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Format bukti tidak valid');
        evidenceById = data;
        refreshCapacity();
      }).catch(function () {})
    ]);
    // The same-origin snapshot preserves published training when the external services are slow.
    // Always check the live feed even if Cloudflare returns HTTP 200 with incomplete data.
    await Promise.all([
      capacityJson('data/dashboard-summary-snapshot.json').then(acceptReports).catch(function () {}),
      capacityJson(SNAPSHOT_URL).then(acceptReports).catch(function () {}),
      jsonp(API + '?page=public-reports&t=' + Date.now()).then(acceptReports).catch(function () {})
    ]);
    if (!all.length) {
      var statusNode = document.getElementById('capacity-source-status');
      if (statusNode) statusNode.textContent = 'Sumber kegiatan belum berhasil dimuat. Silakan muat ulang halaman.';
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    ['capacity-search', 'capacity-year', 'capacity-regency'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) node.addEventListener(id === 'capacity-search' ? 'input' : 'change', renderCapacity);
    });
    if (document.getElementById('capacity-list')) loadCapacity();
  });
})();
