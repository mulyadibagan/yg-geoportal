(function(){
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbxUe4QyBvSiL9UJsL-nsJ5XrohDabwqhYYR9q5CTgLYiW1ZCfVy429iMlpU-lCDUSvvRg/exec';
  var dayId='SESS-20261227-004526-901';
  var params = new URLSearchParams(window.location.search);
  var sessionId = params.get('session') || '';
  var staffSession = window.YG_AUTH && window.YG_AUTH.readStoredSession();

  function loginUrl(){
    return 'staff-login.html?return=' + encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
  }

  var qaUrl = sessionId === 'QA-D1-281226-B' ? 'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/live' : '';
  var isProdD1=/^D1P-[a-f0-9-]{36}$/.test(sessionId);
  var trainingQA=/^(?:QA3|D1P)-[a-f0-9-]{36}$/.test(sessionId);
  if(trainingQA) qaUrl=(isProdD1?'https://yg-prepost-prod.yg-webgis-public-data-worker.workers.dev/v1/training':'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/training')+'?id='+sessionId+'&report=1';
  async function qaRequest(body){
    if(!window.YG_AUTH){
      await new Promise(function(resolve,reject){
        var script=document.createElement('script');
        script.src='js/auth.js?v=20260915-logout3';
        script.onload=resolve; script.onerror=reject; document.head.appendChild(script);
      });
    }
    var user=window.YG_AUTH.readStoredSession();
    if(!user || !user.token) throw Error('Login staf diperlukan');
    var response=await fetch(qaUrl,{method:body?'POST':'GET',redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error('QA '+response.status);
    var data=await response.json();
    if(!data.ok || data.session.sessionId!==sessionId) throw Error('Sesi QA tidak cocok');
    return data;
  }
  function text(v){ return v === null || v === undefined ? '' : String(v).trim(); }
  function esc(v){ return text(v).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function num(v){ var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function pct(v){ return num(v).toLocaleString('id-ID',{maximumFractionDigits:1}) + '%'; }
  function maskParticipantName(value,index){
    var name = text(value).replace(/\s+/g,' ');
    if(!name) return 'Peserta ' + (index + 1);
    if(name.length <= 4) return name.charAt(0) + '***' + name.charAt(name.length - 1);
    return name.slice(0,2) + '***' + name.slice(-2);
  }
  function maskParticipantEmail(value){
    var email = text(value);
    var at = email.lastIndexOf('@');
    if(at < 1) return '-';
    var local = email.slice(0,at);
    var domain = email.slice(at + 1);
    var visible = local.length > 1 ? local.slice(0,2) : local.charAt(0);
    return visible + '***@' + domain;
  }
  function parseLegacyDateTime(v){
    var m = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if(!m) return null;
    var day = Number(m[1]);
    var month = Number(m[2]);
    var year = Number(m[3]);
    var hour = Number(m[4] || 0);
    var minute = Number(m[5] || 0);
    var second = Number(m[6] || 0);
    if(!day || !month || !year) return null;
    return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, second));
  }
  function formatDateTime(v){
    var value = text(v);
    if(!value) return '-';
    var dt = new Date(value);
    if(isNaN(dt.getTime())){
      dt = parseLegacyDateTime(value);
    }
    return dt && !isNaN(dt.getTime())
      ? dt.toLocaleString('id-ID',{ timeZone:'Asia/Jakarta', hour12:false })
      : value;
  }

  function jsonp(url,prefix){
    return new Promise(function(resolve,reject){
      var cb = (prefix || 'ygLive_') + Date.now() + Math.floor(Math.random() * 1000);
      var script = document.createElement('script');
      var timer = setTimeout(function(){ cleanup(); reject(new Error('timeout')); },30000);

      function cleanup(){
        clearTimeout(timer);
        try{ delete window[cb]; } catch(e){ window[cb] = undefined; }
        if(script.parentNode) script.parentNode.removeChild(script);
      }

      window[cb] = function(data){ cleanup(); resolve(data); };
      script.onerror = function(){ cleanup(); reject(new Error('API')); };
      script.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'callback=' + cb + '&t=' + Date.now();
      script.async = true;
      document.head.appendChild(script);
    });
  }

  function breakdownHtml(source,total){
    var obj = source && typeof source === 'object' ? source : {};
    var keys = Object.keys(obj).filter(function(key){ return text(key) && num(obj[key]) > 0; });
    if(!keys.length) return '<span>Belum ada data.</span>';
    return keys.sort(function(a,b){ return num(obj[b]) - num(obj[a]); }).map(function(key){
      return '<span>' + esc(key) + ': ' + num(obj[key]).toLocaleString('id-ID') + (total ? ' (' + pct(num(obj[key])*100/total) + ')' : '') + '</span>';
    }).join('');
  }

  function optionMarkup(option){
    var label = text(option && (option.label || option.value));
    var score = num(option && option.score);
    var cls = score === 1 ? 'question-option correct' : 'question-option';
    var prefix = score === 1 ? '[JAWABAN BENAR] ' : '';
    return '<span class="' + cls + '">' + esc(prefix + label) + '</span>';
  }

  function questionMarkup(rows){
    if(!rows.length) return '<p class="question-empty">Belum ada soal.</p>';
    return rows.map(function(item,index){
      var options = Array.isArray(item.options) ? item.options : [];
      return '<article class="question-item">' +
        '<h4>' + (index + 1) + '. ' + esc(item.questionText || '-') + '</h4>' +
        options.map(optionMarkup).join('') +
      '</article>';
    }).join('');
  }

  function applyMeta(detail){
    if(sessionId===dayId && staffSession?.token && !document.getElementById('day-report-source')){
      const nav=document.createElement('nav');
      nav.id='day-report-source';
      nav.setAttribute('aria-label','Sumber laporan Dayun');
      nav.className='live-links';
      const currentD1=params.get('d1')==='1';
      for(const [isD1,label] of [[false,'Tampilan standar'],[true,'Salinan D1 · 28 Des 19.42 WIB']]){
        const link=document.createElement('a');
        link.href='?session='+encodeURIComponent(dayId)+(isD1?'&d1=1':'');
        link.textContent=label;
        if(isD1===currentD1)link.setAttribute('aria-current','page');
        if(isD1)link.id='day-copy';
        nav.appendChild(link);
      }
      document.getElementById('live-title').after(nav);
    }
    var titleNode = document.getElementById('live-title');
    var metaNode = document.getElementById('live-meta');
    var generatedNode = document.getElementById('live-generated');

    if(!detail || detail.ok === false){
      if(titleNode) titleNode.textContent = 'Sesi tidak ditemukan';
      if(metaNode) metaNode.textContent = 'Periksa parameter session pada URL.';
      if(generatedNode) generatedNode.textContent = '-';
      return;
    }

    var session = detail.session || {};
    if(titleNode) titleNode.textContent = session.title || session.sessionId || 'Live Session';
    if(metaNode) metaNode.textContent = [session.activityDate, session.location || session.village, session.facilitator].filter(Boolean).join(' | ');
    if(generatedNode) generatedNode.textContent = 'Data dibuat: ' + (detail.generatedAt
      ? new Date(detail.generatedAt).toLocaleString('id-ID',{ timeZone:'Asia/Jakarta', hour12:false })
      : '-');
  }

  var archiveSummary;
  function applySummary(detail){
    if(archiveSummary) detail = Object.assign({},detail,{summary:Object.assign({},detail.summary,archiveSummary)});
    var summary = detail && detail.summary ? detail.summary : {};
    var session = detail && detail.session ? detail.session : {};
    var pre = num(summary.preRespondents);
    var post = num(summary.postRespondents);
    var target = num(session.targetParticipants);
    document.getElementById('target-value').textContent = target + ' orang';
    if (detail.authorized === true) {
      var edit = document.getElementById('edit-target');
      edit.hidden = false;
      edit.onclick = function(){
        document.getElementById('target-input').value = target;
        document.getElementById('target-dialog').showModal();
      };
    }

    var links = document.getElementById('live-links');
    if(links) links.innerHTML = ['pre','post'].map(function(phase){
      var url = 'prepost-test.html?session=' + encodeURIComponent(sessionId) + '&phase=' + phase;
      var qr = session[phase + 'QrUrl'];
      return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Link ' + phase + '-test</a>' +
        (qr ? '<a href="' + esc(qr) + '" target="_blank" rel="noopener noreferrer">QR ' + phase + '-test</a>' : '');
    }).join('');

    var preNode = document.getElementById('live-pre');
    var postNode = document.getElementById('live-post');
    var prePctNode = document.getElementById('live-pre-pct');
    var postPctNode = document.getElementById('live-post-pct');
    var gainPctNode = document.getElementById('live-gain-pct');
    var completionNode = document.getElementById('live-completion');

    if(preNode) preNode.textContent = pre.toLocaleString('id-ID');
    if(postNode) postNode.textContent = post.toLocaleString('id-ID');
    if(prePctNode) prePctNode.textContent = pct(summary.preAvgPercent);
    if(postPctNode) postPctNode.textContent = pct(summary.postAvgPercent);
    if(gainPctNode) gainPctNode.textContent = '—';
    if(completionNode) completionNode.textContent = target > 0 ? pct((pre / target) * 100) : '—';
    var postCoverage = document.getElementById('post-coverage');
    if(postCoverage) postCoverage.textContent = target > 0 ? 'Post-test: ' + pct((post / target) * 100) : 'Target belum ditetapkan';

    renderDemographics(detail);
  }

  var participants = {};
  var currentDetail;
  var selectedPhase;

  function uniqueParticipants(rows){
    var people = new Map();
    rows.slice().sort(function(a,b){ return new Date(a.submittedAt) - new Date(b.submittedAt); }).forEach(function(row,index){
      var identity = text(row.participantEmail || row.participantName || row.participantCode).toLowerCase().replace(/\s+/g,' ');
      people.set(identity || Symbol(index),row);
    });
    return people;
  }

  function renderDemographics(detail){
    currentDetail = detail;
    var selector = document.getElementById('demographic-phase');
    if(!selector) return;
    var summary = detail.summary || {};
    var session = detail.session || {};
    var phase = selectedPhase || (/closed|completed|selesai|ditutup/i.test(session.status || session.sessionStatus) ? 'post' : 'pre');
    selector.value = phase;
    selector.onchange = function(){ selectedPhase = selector.value; renderDemographics(currentDetail); };
    Array.from(selector.options).forEach(function(option){
      var key = option.value;
      var total = participants[key] ? participants[key].size : summary[key + 'Respondents'];
      option.textContent = (key === 'pre' ? 'Pre-test' : 'Post-test') + (total == null ? '' : ' (' + total + ')');
    });
    var people = participants[phase];
    var aggregate = summary[phase + 'Demographics'] || {};
    [['gender','gender','participantGender'],['age','ageCategory','participantAgeCategory'],['delegate','delegate','participantDelegate']].forEach(function(fields){
      var counts = Object.create(null);
      var total = people ? people.size : num(summary[phase + 'Respondents']);
      var hasField = people && Array.from(people.values()).some(function(row){ return text(row[fields[2]] || row[fields[1]]); });
      if(hasField){
        people.forEach(function(row){
          var label = text(row[fields[2]] || row[fields[1]]) || 'Belum diisi';
          counts[label] = (counts[label] || 0) + 1;
        });
      } else {
        counts = aggregate[fields[1]] || {};
        total = num(summary[phase + 'Respondents']);
      }
      document.getElementById('live-' + fields[0]).innerHTML = breakdownHtml(counts,total);
    });
    var differences = [], paired = [];
    if(participants.pre && participants.post){
      participants.post.forEach(function(post,key){
        var pre = participants.pre.get(key);
        if(pre && [pre.scorePercent,post.scorePercent].every(function(value){return text(value) !== '' && Number.isFinite(Number(value));})){
          differences.push(Number(post.scorePercent) - Number(pre.scorePercent));
          paired.push('<tr><td>' + esc(post.participantName || post.participantCode || ('Peserta ' + differences.length)) +
            '</td><td>' + pct(pre.scorePercent) + '</td><td>' + pct(post.scorePercent) + '</td><td>' +
            differences[differences.length-1].toLocaleString('id-ID',{maximumFractionDigits:2}) + '</td></tr>');
        }
      });
    }
    document.getElementById('live-gain-pct').textContent = differences.length ? (differences.reduce(function(a,b){return a+b;},0)/differences.length).toLocaleString('id-ID',{maximumFractionDigits:2}) : '—';
    var comparison = document.getElementById('paired-results');
    if(comparison) comparison.innerHTML = paired.length ?
      '<h2>Perbandingan nilai peserta</h2><table style="width:100%;text-align:left"><thead><tr><th>Peserta</th><th>Pre</th><th>Post</th><th>Selisih (poin)</th></tr></thead><tbody>' +
      paired.join('') + '</tbody></table>' : '';
    var note = document.getElementById('gain-basis');
    if(note) note.textContent = participants.pre && participants.post ? differences.length + ' peserta dengan nilai pada kedua tes' : 'Buka kedua daftar pengisi untuk menghitung perubahan nilai berpasangan.';

  }

  function applyQuestions(detail){
    var questions = Array.isArray(detail && detail.questions) ? detail.questions : [];
    ['pre','post'].forEach(function(phase){
      var rows = questions.filter(function(q){ return text(q.phase).toLowerCase() === phase; });
      var count = rows.length || num(detail.questionCount && detail.questionCount[phase]) ||
        num(detail.summary && detail.summary[phase + 'QuestionCount']);
      var title = document.getElementById('live-' + phase + '-title');
      var list = document.getElementById('live-' + phase + '-questions');
      title.textContent = (phase === 'pre' ? 'Pre-test' : 'Post-test') + ' (' + count + ' soal)';
      if(!staffSession){
        list.innerHTML = '<a class="participant-access-login" href="' + esc(loginUrl()) + '">Login staf untuk melihat soal</a>';
      } else if(detail.source === 'snapshot' || (!rows.length && count)){
        list.innerHTML = '<a href="posttest-builder.html?session=' + encodeURIComponent(sessionId) + '&amp;phase=' + phase + '">Lihat soal di halaman penyusunan</a>';
      } else {
        list.innerHTML = questionMarkup(rows);
      }
    });
  }

  async function loadSnapshotDetail(){
    var controller = new AbortController();
    var timeout = setTimeout(function(){ controller.abort(); },10000);
    try {
      var url = 'data/prepost-sessions/' + encodeURIComponent(sessionId) + '.json';
      var response = await fetch(url,{cache:'no-cache',signal:controller.signal});
      if(!response.ok) return null;
      var detail = await response.json();
      return detail && detail.session && detail.session.sessionId === sessionId ? detail : null;
    } finally {
      clearTimeout(timeout);
    }
  }

  function applyError(message){
    var titleNode = document.getElementById('live-title');
    var metaNode = document.getElementById('live-meta');
    var cards = document.querySelectorAll('.live-card');
    if(titleNode) titleNode.textContent = 'Gagal memuat live session';
    if(metaNode) metaNode.textContent = text(message) || 'Terjadi kesalahan saat mengambil data sesi.';
    cards.forEach(function(card){
      card.innerHTML = '<div class="error-box">Data live session tidak tersedia. Silakan kembali ke halaman monitoring dan coba lagi.</div>';
    });
  }

  // The authenticated D1 report returns numeric scores but does not include
  // the presentation flag expected by responseTableMarkup. Scope it to Dayun.
  function dayunD1ReportRows(rows, detail){
    const authorized=!!staffSession?.token && detail.authorized!==false;
    const validScore=(value,max)=>text(value)!=='' &&
      (typeof value==='number'||typeof value==='string') &&
      Number.isFinite(Number(value)) && Number(value)>=0 && Number(value)<=max;
    return rows.map(row=>Object.assign({},row,{
      hasScore:authorized && validScore(row.totalScore,15) && validScore(row.scorePercent,100)
    }));
  }

  function responseTableMarkup(rows, phase, canDelete){
    if(!rows.length){
      return '<p class="question-empty">Belum ada peserta ' + phase + '-test yang mengisi.</p>';
    }
    return '<table class="live-table">' +
      '<thead><tr>' +
        '<th>No</th>' +
        '<th>Peserta</th>' +
        '' +
        '<th>Gender</th>' +
        '<th>Nilai</th>' + (canDelete ? '<th>Tindakan</th>' : '') +
      '</tr></thead>' +
      '<tbody>' + rows.map(function(item,index){
        return '<tr>' +
          '<td>' + (index + 1) + '</td>' +
          '<td data-label="Peserta"><strong>' + esc(item.participantCode || ('Peserta ' + (index + 1))) + '</strong>' +
          (item.participantEmail ? '<small class="participant-email">' + esc(item.participantEmail) + '</small>' : '') + '</td>' +
          '<td data-label="Gender">' + esc(item.participantGender || '-') + '</td>' +
          '<td data-label="Nilai">' + (item.hasScore ? num(item.totalScore).toLocaleString('id-ID') + ' (' + pct(item.scorePercent) + ')' : '-') + '</td>' +
        (canDelete ? '<td><button class="response-remove" type="button" data-response-id="' + esc(item.responseId) + '">Hapus respons</button></td>' : '') +
        '</tr>';
      }).join('') + '</tbody>' +
    '</table>';
  }

  var pendingWorker = Object.create(null);
  async function fetchWorkerPhase(phase){
    try {
      var url = 'https://webgis-api.yayasangambut.org/api/prepost/session-responses?sessionId=' +
        encodeURIComponent(sessionId) + '&phase=' + phase;
      var response = await fetch(url, {
        headers:{Authorization:'Bearer ' + staffSession.token},
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
      });
      if(!response.ok) return null;
      var data = await response.json();
      if(data.session && data.session.sessionId !== sessionId) return null;
      return data;
    } catch(error){ return null; }
  }

  async function loadParticipantNames(phase){
    var table = document.getElementById('live-' + phase + '-participants');
    var count = document.getElementById('live-' + phase + '-count');
    table.textContent = 'Memuat daftar pengisi…';
    try {
      var url = API + '?page=prepost-session-responses&sessionId=' + encodeURIComponent(sessionId) + '&phase=' + phase;
      if(staffSession && staffSession.token) url += '&sessionToken=' + encodeURIComponent(staffSession.token);
      var result;
      if(staffSession && staffSession.token){
        result = await (pendingWorker[phase] || fetchWorkerPhase(phase));
        delete pendingWorker[phase];
      }
      if(!result) result = await jsonp(url, 'ygLiveResponses_' + phase);
      if(!result || result.ok !== true || !Array.isArray(result.responses)) throw new Error('unavailable');
      if(result.authorized === true){
        participants[phase] = uniqueParticipants(result.responses);
        if(currentDetail) renderDemographics(currentDetail);
      }
      var rows = result.responses.map(function(item,index){
        return {
          responseId: text(item.responseId),
          submittedAt: item.submittedAt,
          participantCode: text(item.participantName || item.participantCode) || 'Peserta ' + (index + 1),
          participantEmail: text(item.participantEmail),
          participantGender: result.authorized ? text(item.participantGender) : '',
          totalScore: num(item.totalScore),
          scorePercent: num(item.scorePercent),
          hasScore: result.authorized === true && item.totalScore != null
        };
      });
      var isArchive = result.source === 'cloudflare-d1';
      count.textContent = rows.length + ' pengisi' + (isArchive ? ' · arsip D1' : '');
      var canDelete = result.authorized === true && staffSession &&
        text(staffSession.email).toLowerCase() === 'mulyadi@yayasangambut.org' &&
        (staffSession.username === 'mulyadi' || staffSession.scope === 'webgis-staff');
      table.innerHTML = responseTableMarkup(rows,phase,canDelete);
      if (canDelete) table.onclick = function(event){
        var button = event.target.closest('[data-response-id]');
        if (!button) return;
        var row = rows.find(function(item){return item.responseId === button.dataset.responseId;});
        if (!row) return;
        var dialog = document.getElementById('response-confirm');
        document.getElementById('response-identity').textContent = row.participantCode;
        document.getElementById('response-context').textContent = [phase === 'pre' ? 'Pre-test' : 'Post-test',
          result.session.title || sessionId, row.submittedAt ? formatDateTime(row.submittedAt) : ''].filter(Boolean).join(' · ');
        dialog.returnValue = 'cancel';
        dialog.onclose = function(){
          if (dialog.returnValue === 'delete') removeResponse(row, phase, button, isArchive);
        };
        dialog.showModal();
      };
      return true;
    } catch(error){
      table.textContent = 'Daftar peserta gagal dimuat. Tutup lalu buka kembali panel untuk mencoba lagi.';
      return false;
    }
  }

  async function removeResponse(row,phase,button,isArchive){
    var status = document.getElementById('response-action-status');
    button.disabled = true;
    status.textContent = 'Menghapus respons…';
    try {
      var staff = window.YG_AUTH.readStoredSession();
      if (!staff) throw new Error('login');
      if (isArchive) {
        var endpoint = 'https://webgis-api.yayasangambut.org/api/prepost/remove-response?sessionId=' +
          encodeURIComponent(sessionId) + '&phase=' + encodeURIComponent(phase);
        var response = await fetch(endpoint, {
          method:'POST',
          headers:{Authorization:'Bearer ' + staff.token, 'Content-Type':'application/json'},
          body:JSON.stringify({responseId:row.responseId}),
          signal:AbortSignal.timeout(12000)
        });
        var outcome = await response.json();
        if (!response.ok || outcome.ok !== true || outcome.responseId !== row.responseId) throw new Error('unconfirmed');
        location.reload();
        return;
      }
      var body = new URLSearchParams();
      body.set('action','prepost-delete-response');
      body.set('payload',JSON.stringify({sessionToken:staff.token,sessionId:sessionId,phase:phase,
        responseId:row.responseId,confirmedName:row.participantCode}));
      await fetch(API,{method:'POST',mode:'no-cors',body:body});
      var check = await jsonp(API + '?page=prepost-session-responses&sessionId=' + encodeURIComponent(sessionId) +
        '&phase=' + phase + '&sessionToken=' + encodeURIComponent(staff.token),'ygVerifyResponse_');
      if (!check || check.ok !== true || check.authorized !== true || !Array.isArray(check.responses) ||
          check.responses.some(function(item){return item.responseId === row.responseId;})) throw new Error('unconfirmed');
      location.reload();
    } catch(error){
      status.textContent = 'Penghapusan belum terkonfirmasi. Muat ulang halaman untuk memeriksa daftar.';
      button.disabled = false;
    }
  }

  async function saveTarget(event){
    event.preventDefault();
    var input = document.getElementById('target-input');
    var value = input.valueAsNumber;
    if (!input.reportValidity() || !Number.isSafeInteger(value)) return;
    var save = document.getElementById('target-save');
    var status = document.getElementById('target-status');
    save.disabled = true;
    status.textContent = 'Menyimpan…';
    try{
      var body = new URLSearchParams({action:'prepost-update-target',payload:JSON.stringify({
        sessionId:sessionId, sessionToken:staffSession.token,targetParticipants:value
      })});
      await fetch(API,{method:'POST',mode:'no-cors',body:body});
      var detail = await jsonp(API + '?page=prepost-session-detail&sessionId=' + encodeURIComponent(sessionId) + '&sessionToken=' + encodeURIComponent(staffSession.token),'ygTarget_');
      if (!detail.authorized || !detail.session || Number(detail.session.targetParticipants) !== value) throw new Error('unconfirmed');
      applySummary(detail);
      status.textContent = '';
      document.getElementById('target-dialog').close();
    }catch(error){status.textContent = 'Target belum terkonfirmasi. Periksa koneksi dan coba lagi.';}
    finally{save.disabled = false;}
  }

  function toolsD1(data){
    const panel=document.createElement('section');
    document.getElementById('live-links').after(panel);
    const exportBtn=document.createElement('button');
    exportBtn.textContent='Ekspor laporan CSV';
    exportBtn.onclick=function(){
      const rows=[['Sesi','Tanggal','Tahap','Nama','Email','Gender','Umur','Utusan','Benar','Nilai (%)','Selisih (poin)','Waktu UTC']];
      const before=new Map(data.rows.pre.map(r=>[r.participantEmail,r.scorePercent]));
      for(const phase of ['pre','post'])for(const r of data.rows[phase]){
        const delta=phase==='post'&&before.has(r.participantEmail)?Number((r.scorePercent-before.get(r.participantEmail)).toFixed(2)):'';
        rows.push([data.session.title,data.session.activityDate,phase,r.participantName,r.participantEmail,r.participantGender,r.participantAgeCategory,r.participantDelegate,r.totalScore,r.scorePercent,delta,r.submittedAt]);
      }
      const cell=v=>{let t=String(v??'').replace(/[\r\n\t]/g,' ');if(typeof v==='string'&&/^\s*[=+@-]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
      const csv='\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='Laporan-'+sessionId+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    panel.append(exportBtn);
    const back=document.createElement('a');back.href='training-d1.html';back.textContent=' Daftar sesi D1';panel.append(back);
    const grid=document.createElement('div');grid.style='display:flex;flex-wrap:wrap;gap:12px;margin:16px 0';panel.append(grid);
    const script=document.createElement('script');script.src='js/vendor/yg-qrcode-1.4.4.js';
    script.onerror=()=>grid.textContent='QR gagal dimuat. Gunakan tautan tes di atas.';
    script.onload=()=>{for(const p of ['pre','post']){
      const url=new URL('prepost-test.html',location.href);url.searchParams.set('session',sessionId);url.searchParams.set('phase',p);
      const qr=qrcode(0,'M');qr.addData(url.href);qr.make();
      const link=document.createElement('a');link.download=p+'-'+sessionId+'.gif';const imageData=qr.createDataURL(8,32);
      const bytes=Uint8Array.from(atob(imageData.split(',')[1]),c=>c.charCodeAt(0));
      link.href=URL.createObjectURL(new Blob([bytes],{type:'image/gif'}));
      const img=new Image();img.src=link.href;img.alt='QR '+p+'-test';img.width=196;img.style='display:block;max-width:100%';
      link.append(img,'Unduh QR '+p+'-test');grid.append(link);
    }};document.head.append(script);
  }
  async function init(){
    document.getElementById('target-form').onsubmit = saveTarget;
    document.getElementById('target-cancel').onclick = function(){document.getElementById('target-dialog').close();};
    if(!sessionId){
      applyError('Session ID tidak ditemukan di URL.');
      return;
    }

    var dayCopy=sessionId===dayId&&params.get('d1')==='1';
    var archivedD1=(dayCopy||['SESS-20261129-151604-954','SESS-20260725-100054-986','SESS-20260827-135540-314','SESS-20261017-021844-243','SESS-20261113-220555-969'].includes(sessionId))&&staffSession?.token;
    if(archivedD1)qaUrl='https://yg-prepost-prod.yg-webgis-public-data-worker.workers.dev/v1/training?id='+sessionId+'&report=1';
    if(qaUrl){
      try{
        var qa=await qaRequest();
        if(trainingQA||archivedD1)qa.questions.forEach(q=>q.options.forEach(o=>o.score=Number(o.isCorrect)));
        applyMeta(qa);applySummary(qa);applyQuestions(qa);
        ['pre','post'].forEach(function(p){
          participants[p]=uniqueParticipants(qa.rows[p]);
          document.getElementById('live-'+p+'-participants').innerHTML=responseTableMarkup(dayCopy?dayunD1ReportRows(qa.rows[p],qa):qa.rows[p],p,false);
          document.getElementById('live-'+p+'-count').textContent=qa.rows[p].length;
        });
        renderDemographics(qa);if(trainingQA)toolsD1(qa);
        if(archivedD1){document.getElementById('live-links').textContent=dayCopy?'Salinan D1 · 28 Des 19.42 WIB · '+qa.detailCount+' detail jawaban': 'Arsip D1 · Sesi ditutup · '+qa.rows.post.length+' respons post-test'+(qa.detailCount?' · '+qa.detailCount+' detail jawaban · '+qa.archiveCount+' arsip terpisah':'');}
        return;
      }catch(e){if(dayCopy||!archivedD1){applyError('D1 tidak tersedia. Periksa login staf.');return;}}
    }
    var detailUrl = API + '?page=prepost-session-detail&sessionId=' + encodeURIComponent(sessionId);
    if(staffSession && staffSession.token) detailUrl += '&sessionToken=' + encodeURIComponent(staffSession.token);
    var loginLink = document.getElementById('participant-access-login');
    if(loginLink) loginLink.href = loginUrl();

    if(sessionId === 'SESS-20261129-151604-954'){
      fetch('https://webgis-api.yayasangambut.org/api/prepost/archive-summary?sessionId=' + encodeURIComponent(sessionId),
        {signal:AbortSignal.timeout(8000)})
        .then(function(response){ return response.ok ? response.json() : null; })
        .then(function(data){
          if(!data || !data.ok || !data.summary) return;
          archiveSummary = data.summary;
          if(currentDetail) applySummary(currentDetail);
        }).catch(function(){});
    }
    var liveRendered = false;
    function render(detail){
      applyMeta(detail);
      applySummary(detail);
      applyQuestions(detail);
    }

    var livePromise = jsonp(detailUrl, 'ygLiveSession_').then(function(detail){
      if(!detail || detail.ok === false || !detail.session || detail.session.sessionId !== sessionId) return false;
      render(detail);
      liveRendered = true;
      return true;
    }).catch(function(){ return false; });

    var snapshotPromise = loadSnapshotDetail().then(function(snapshot){
      if(!snapshot || snapshot.ok === false || liveRendered) return false;
      render(snapshot);
      var generatedNode = document.getElementById('live-generated');
      if(generatedNode) generatedNode.textContent += ' · ringkasan snapshot';
      return true;
    }).catch(function(){ return false; });

    var requests = Object.create(null);
    function requestPhase(phase){
      if(!requests[phase]){
        requests[phase] = loadParticipantNames(phase).then(function(ok){
          if(!ok) delete requests[phase];
          return ok;
        }, function(){ delete requests[phase]; return false; });
      }
      return requests[phase];
    }
    ['pre','post'].forEach(function(phase){
      var panel = document.getElementById('live-' + phase + '-participants').closest('details');
      panel.addEventListener('toggle',function(){
        if(panel.open) requestPhase(phase);
      });
    });
    var sources = [livePromise,snapshotPromise];
    if(params.get('compare') === '1' && staffSession && staffSession.token){
      // Overlap authorized Worker reads with the detail request. Render only after validation.
      if(/^SESS-[0-9-]+$/.test(sessionId)){
        ['pre','post'].forEach(function(phase){ pendingWorker[phase] = fetchWorkerPhase(phase); });
      }
      var started = false;
      function compareOnce(ready){
        if(!ready || started) return;
        started = true;
        var comparison = document.createElement('section');
        comparison.id = 'paired-results';
        comparison.style.overflowX = 'auto';
        document.getElementById('live-gain-pct').closest('article').parentElement.after(comparison);
        Promise.all(['pre','post'].map(requestPhase)).then(function(){
          if(currentDetail) renderDemographics(currentDetail);
          if(!participants.pre || !participants.post) document.getElementById('gain-basis').textContent = 'Nilai berpasangan belum tersedia. Periksa akses staf dan kedua daftar pengisi.';
        });
      }
      sources.forEach(function(source){ source.then(compareOnce); });
    }
    var rendered = await Promise.all(sources);
    if(!rendered.some(Boolean)) applyError('Tidak dapat memuat data dari server maupun snapshot.');
  }

  init();
})();
