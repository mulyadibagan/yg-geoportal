(function(){
  'use strict';

  const d1 = window.YGLiveD1;
  var params = new URLSearchParams(window.location.search);
  var sessionId = params.get('session') || '';
  var staffSession = window.YG_AUTH && window.YG_AUTH.readStoredSession();

  function loginUrl(){
    return 'staff-login.html?return=' + encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
  }

  var qaUrl = sessionId === 'QA-D1-281226-B' ? 'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/live' : '';
  const archive = d1.isHistory(sessionId);
  const trainingQA = d1.isNative(sessionId) || d1.isSimulation(sessionId);
  if (archive || trainingQA) {
    const endpoint = d1.isSimulation(sessionId) ? d1.simulation : d1.production;
    qaUrl = endpoint + '?id=' + sessionId + '&report=1';
  }
  let preview=d1.isNative(sessionId)&&params.get('view')==='staff';
  if(preview)qaUrl+='&view=staff';
  // Count network time against the facilitator's display window.
  const codeWindowMs=4500;
  async function readReport(){
    const started=Date.now();
    var user=window.YG_AUTH.readStoredSession();
    if(!user || !user.token) throw Error('Login staf diperlukan');
    var response=await fetch(qaUrl,{method:'GET',redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error('D1 '+response.status);
    var data=await response.json();
    if(!data.ok || data.session.sessionId!==sessionId) throw Error('Sesi D1 tidak cocok');
    if (d1.isNative(sessionId) && (preview || data.canRecoverCode!==true)) {
      data.canRecoverCode=false;
      for(const phase of ['pre','post'])for(const row of data.rows?.[phase]||[])delete row.participantCode;
    }
    if (d1.closed(data.session)) retireQR();
    data.codeDeadline=started+codeWindowMs;
    return data;
  }
  let permissionEpoch=0,maskCodes=()=>{},onVerified=()=>{};
  async function verifiedReport(){
    const epoch=permissionEpoch;
    try{
      const fresh=await readReport();
      if(document.hidden || (epoch!==permissionEpoch && fresh.canRecoverCode===true))throw Error();
      if(fresh.authorized===false)throw Error();
      if(fresh.canRecoverCode!==true){if(epoch===permissionEpoch)maskCodes();}
      else onVerified(fresh);
      return fresh;
    }catch(error){
      if(epoch===permissionEpoch)maskCodes();
      throw error;
    }
  }
  function monitorCodes(data,recovery){
    const limited=data.canManageFacilitators!==true;
    let masked=false,running=false,expiryTimer,deadline=0;
    function render(rows){
      for(const phase of ['pre','post']){
        document.getElementById('live-'+phase+'-participants').innerHTML=responseTableMarkup(rows[phase],phase);
      }
    }
    maskCodes=()=>{
      clearTimeout(expiryTimer);
      deadline=0;
      permissionEpoch++;
      recovery.clear();
      recovery.box.hidden=true;
      for(const phase of ['pre','post'])for(const row of data.rows[phase])delete row.participantCode;
      render(data.rows);
      masked=true;
    };
    onVerified=fresh=>{
      if(limited){
        if(fresh.codeDeadline<=Date.now()||document.hidden||preview){maskCodes();throw Error('Izin kedaluwarsa')}
        if(fresh.codeDeadline>deadline){
          deadline=fresh.codeDeadline;
          clearTimeout(expiryTimer);
          expiryTimer=setTimeout(maskCodes,Math.max(0,deadline-Date.now()));
        }
      }
      if(masked && !preview){
        render(fresh.rows);
        recovery.box.hidden=false;
        masked=false;
      }
    };
    async function refresh(){
      if(document.hidden||running||preview)return;
      running=true;
      try{await verifiedReport()}catch{}finally{running=false}
    }
    window.addEventListener('pagehide',maskCodes);
    window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
    document.addEventListener('visibilitychange',()=>document.hidden?maskCodes():refresh());
    window.addEventListener('offline',maskCodes);
    window.addEventListener('online',refresh);
    if(limited){
      if(document.hidden||data.codeDeadline<=Date.now())maskCodes();
      else onVerified(data);
    }
    setInterval(refresh,limited?2000:15000);
  }
  function text(v){ return v === null || v === undefined ? '' : String(v).trim(); }
  function esc(v){ return text(v).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function num(v){ var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function pct(v){ return num(v).toLocaleString('id-ID',{maximumFractionDigits:1}) + '%'; }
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

  function applySummary(detail){
    var summary = detail && detail.summary ? detail.summary : {};
    var session = detail && detail.session ? detail.session : {};
    var pre = detail.rows.pre.length;
    var post = detail.rows.post.length;
    var target = num(session.targetParticipants);
    document.getElementById('target-value').textContent = target + ' orang';
    var links = document.getElementById('live-links');
    if(links && !d1.closed(session)) links.innerHTML = ['pre','post'].map(function(phase){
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
    if(prePctNode) prePctNode.textContent = pre && summary.preAvgPercent != null ? pct(summary.preAvgPercent) : '—';
    if(postPctNode) postPctNode.textContent = post && summary.postAvgPercent != null ? pct(summary.postAvgPercent) : '—';
    if(gainPctNode) gainPctNode.textContent = '—';
    if(completionNode) completionNode.textContent = target > 0 ? pct((pre / target) * 100) : '—';
    var postCoverage = document.getElementById('post-coverage');
    if(postCoverage) postCoverage.textContent = target > 0 ? 'Post-test: ' + pct((post / target) * 100) : 'Target belum ditetapkan';


  }

  var participants = {};
  var currentDetail;
  var selectedPhase;

  function renderDemographics(detail){
    currentDetail = detail;
    var selector = document.getElementById('demographic-phase');
    if(!selector) return;
    var summary = detail.summary || {};
    var session = detail.session || {};
    var phase = selectedPhase || (d1.closed(session) && participants.post.size ? 'post' : 'pre');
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
      list.innerHTML = questionMarkup(rows);
    });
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

  function archivedScoreRow(row, maxQuestions) {
    function validNumber(value, max) {
      return (typeof value === 'number' ||
        (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()))) &&
        Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= max;
    }
    const hasScore = Number.isInteger(maxQuestions) && maxQuestions > 0 &&
      (row.hasScore === undefined || row.hasScore === true) &&
      validNumber(row.totalScore, maxQuestions) && Number.isInteger(Number(row.totalScore)) &&
      validNumber(row.scorePercent, 100);
    return Object.assign({}, row, {hasScore});
  }

  function responseTableMarkup(rows, phase){
    if(!rows.length){
      return '<p class="question-empty">Belum ada peserta ' + phase + '-test yang mengisi.</p>';
    }
    return '<table class="live-table">' +
      '<thead><tr>' +
        '<th>No</th>' +
        '<th>Peserta</th>' +
        '' +
        '<th>Gender</th>' +
        '<th>Nilai</th>' +
      '</tr></thead>' +
      '<tbody>' + rows.map(function(item,index){
        return '<tr>' +
          '<td>' + (index + 1) + '</td>' +
          '<td data-label="Peserta"><strong>' + esc(item.participantCode || ('Peserta ' + (index + 1))) + '</strong>' +
          (item.participantEmail ? '<small class="participant-email">' + esc(item.participantEmail) + '</small>' : '') + '</td>' +
          '<td data-label="Gender">' + esc(item.participantGender || '-') + '</td>' +
          '<td data-label="Nilai">' + (item.hasScore ? num(item.totalScore).toLocaleString('id-ID') + ' (' + pct(item.scorePercent) + ')' : '-') + '</td>' +
        '</tr>';
      }).join('') + '</tbody>' +
    '</table>';
  }

  function showAnalysis(data, pairs) {
    const byId = id => document.getElementById(id);
    const round = n => n == null ? '' : Number(n.toFixed(2));
    const label = n => round(n).toLocaleString('id-ID');
    const rows = data.rows, summary = data.summary || {};
    const basis = d1.isNative(sessionId) ? 'email atau kode peserta' : 'email';
    const withoutPre = !rows.pre.length;
    const note = withoutPre ? 'Belum ada pre-test untuk perbandingan.' :
      !rows.post.length ? 'Menunggu respons post-test.' :
      'Tidak ada pasangan nilai dengan ' + basis + ' unik pada kedua tes.';
    byId('live-gain-pct').textContent = pairs.n ? label(pairs.gain) : '—';
    byId('gain-basis').textContent = pairs.n ? pairs.n + ' pasangan nilai' : note;
    const actions = byId('report-actions');
    if (!actions) return;
    if (pairs.n) {
      byId('progress-summary').hidden = byId('progress-counts').hidden = false;
      byId('progress-note').textContent = 'Rata-rata ' + pairs.n + ' peserta berpasangan berubah dari ' +
        label(pairs.pre) + '% menjadi ' + label(pairs.post) +
        '%. Hanya ' + basis + ' yang muncul satu kali pada tiap tes dihitung. Untuk seluruh respons, lihat rata-rata di atas.';
      ['up','same','down'].forEach(key => byId('progress-' + key).textContent = pairs[key]);
    }
    actions.hidden = false;
    byId('report-print').onclick = () => window.print();
    byId('report-summary').onclick = async () => {
      try{
        await verifiedReport();
        await auditRequest('summary');
        if(archive && !(text(window.YG_AUTH.readStoredSession()?.email).toLowerCase()==='mulyadi@yayasangambut.org'))throw Error();
      }catch{window.alert('Izin laporan belum terverifikasi. Ekspor dibatalkan.');return}
      const values = [
        ['Indikator','Hasil'],['ID sesi',sessionId],['Pelatihan',data.session.title],
        ['Tanggal',data.session.activityDate],['Target',data.session.targetParticipants],
        ['Respons pre-test',rows.pre.length],['Respons post-test',rows.post.length],
        ['Rata-rata seluruh pre-test (%)',rows.pre.length ? summary.preAvgPercent : ''],
        ['Rata-rata seluruh post-test (%)',rows.post.length ? summary.postAvgPercent : ''],
        ['Pasangan valid',pairs.n],['Rata-rata pre berpasangan (%)',round(pairs.pre)],
        ['Rata-rata post berpasangan (%)',round(pairs.post)],
        ['Perubahan berpasangan (poin persentase)',round(pairs.gain)],
        ['Meningkat',pairs.n ? pairs.up : ''],['Tetap',pairs.n ? pairs.same : ''],
        ['Menurun',pairs.n ? pairs.down : ''],
        ['Dasar perbandingan',pairs.n ? basis + ' unik pada setiap tahap dengan dua nilai valid' : note]
      ];
      d1.download('Ringkasan-' + sessionId, values);
    };
  }
  async function auditRequest(action,withCodes=false,before=0){
    if(!d1.isNative(sessionId))return;
    const user=window.YG_AUTH.readStoredSession(), epoch=permissionEpoch;
    try{
      if(!user?.token || (!action&&preview))throw Error();
      const url=d1.production+'?id='+encodeURIComponent(sessionId)+'&audit=1'+(before?'&before='+before:'')+(preview?'&view=staff':'');
      const res=await fetch(url,{method:action?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},
        body:action?JSON.stringify({action,withCodes}):undefined,signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw Error();
      const result=await res.json();
      if(!result.ok||result.sessionId!==sessionId||document.hidden||((withCodes||!action)&&epoch!==permissionEpoch))throw Error();
      return result;
    }catch(error){if(withCodes)maskCodes();throw error}
  }
  function auditPanel(panel){
    const box=document.createElement('details');
    box.style.cssText='width:100%;margin:12px 0;padding:14px;box-sizing:border-box;text-align:left;border:1px solid #bdd8ce;border-radius:12px';
    box.innerHTML=`<summary style="font-weight:700;cursor:pointer">Riwayat audit · Direktur</summary>
      <p></p><button type="button">Perbarui riwayat</button>
      <p role="status"></p><div style="overflow:auto"><table class="live-table"><thead><tr><th>Waktu (WIB)</th><th>Tindakan</th><th>Pelaksana</th><th>Peran</th><th>Fasilitator terkait</th></tr></thead><tbody></tbody></table></div>
      <button type="button" hidden>Lebih lama</button>`;
    box.querySelector('p').textContent='Sesi '+sessionId+' · Waktu persetujuan server untuk pemulihan dan ekspor. Riwayat dimulai sejak fitur diaktifkan.';
    const [reload,more]=box.querySelectorAll('button'),body=box.querySelector('tbody'),status=box.querySelector('[role=status]');
    const labels={grant:'Penunjukan',revoke:'Pencabutan',recover:'Pemulihan kode',csv:'CSV peserta',summary:'CSV ringkasan'};
    const when=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'medium'});
    let cursor=0,revision=0;
    function clear(){revision++;body.replaceChildren();cursor=0;more.hidden=true;status.textContent=''}
    async function load(older=false){
      if(!older)clear();
      const request=++revision;
      more.hidden=true;status.textContent='Memeriksa akses Direktur…';
      try{
        const data=await auditRequest(null,false,cursor);
        if(request!==revision||!box.open||preview)return;
        for(const item of data.events){
          if(item.session_id!==sessionId)throw Error();
          const tr=document.createElement('tr');
          [when.format(new Date(item.at_utc)),labels[item.action],item.actor,({director:'Direktur',staff:'Staf',facilitator:'Fasilitator'})[item.actor_role],item.target||'—'].forEach((value,i)=>{
            const td=document.createElement('td');td.textContent=value;td.dataset.label=box.querySelectorAll('th')[i].textContent;tr.append(td);
          });
          body.append(tr);cursor=item.seq;
        }
        more.hidden=!data.more;
        status.textContent=cursor?body.children.length+' catatan · terbaru dahulu':'Belum ada catatan.';
      }catch{if(request===revision){clear();status.textContent='Riwayat tidak tersedia. Periksa akses Direktur.'}}
    }
    reload.onclick=()=>load();more.onclick=()=>load(true);
    box.ontoggle=()=>box.open?load():clear();
    window.addEventListener('pagehide',clear);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();else if(box.open&&!preview)load()});
    panel.append(box);
  }
  function manageFacilitators(panel) {
    const box=document.createElement('details');
    box.style.cssText='width:100%;margin:16px 0;text-align:left;background:#f1f8f5;border:1px solid #bdd8ce;border-radius:12px;padding:14px;box-sizing:border-box';
    box.innerHTML=`<summary style="font-weight:700;cursor:pointer">Kelola fasilitator · Direktur</summary>
      <p>Akses hanya untuk sesi ini. Staf yang ditunjuk dapat memulihkan kode serta melihatnya di tabel dan CSV. Pencabutan berlaku pada permintaan berikutnya. Salinan yang sudah diunduh tetap ada.</p>
      <label>Email staf YG <input type="email" autocomplete="off" placeholder="nama@yayasangambut.org" style="width:min(300px,100%);box-sizing:border-box;font:inherit;padding:10px;border:1px solid #87aa9b;border-radius:6px"></label>
      <button type="button">Tunjuk fasilitator</button>
      <p role="status" aria-live="polite"></p><ul></ul>`;
    const input=box.querySelector('input'),add=box.querySelector('button'),status=box.querySelector('p[role]'),list=box.querySelector('ul');
    let busy=false;
    async function sync(action,email) {
      if(busy)return;
      busy=true;add.disabled=input.disabled=true;
      list.replaceChildren();
      status.textContent='Memeriksa izin sesi…';
      try {
        const user=window.YG_AUTH.readStoredSession();
        if(!user?.token)throw Error();
        const res=await fetch(d1.production+'?id='+encodeURIComponent(sessionId)+'&facilitators=1',{
          method:action?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',
          headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},
          body:action?JSON.stringify({action,email}):undefined,signal:AbortSignal.timeout(15000)});
        if(!res.ok)throw Error();
        const result=await res.json();
        if(!result.ok||result.sessionId!==sessionId||!Array.isArray(result.list))throw Error();
        if(action&&result.list.includes(email)!==(action==='grant'))throw Error();
        if(action)input.value='';
        status.textContent=(action==='grant'?'Penunjukan tersimpan. ':action==='revoke'?'Akses dicabut. ':'')+
          (result.list.length?'Fasilitator aktif ('+result.list.length+')':'Belum ada fasilitator yang ditunjuk.');
        for(const account of result.list){
          const li=document.createElement('li'),remove=document.createElement('button');
          remove.type='button';remove.textContent='Cabut akses';
          remove.onclick=()=>{if(confirm('Cabut akses '+account+' untuk sesi ini?'))sync('revoke',account)};
          li.append(account+' ',remove);list.append(li);
        }
      }catch{
        status.textContent='Daftar belum terverifikasi. Periksa email dan akses Direktur, lalu buka ulang menu untuk memeriksa status.';
      }finally{busy=false;add.disabled=input.disabled=false}
    }
    add.onclick=()=>{
      const email=input.value.trim().toLowerCase();
      if(!email||!input.checkValidity()){status.textContent='Masukkan email yang valid.';return}
      if(confirm('Izinkan '+email+' mengakses kode peserta hanya untuk sesi ini?'))sync('grant',email);
    };
    box.ontoggle=()=>{if(box.open)sync()};
    panel.append(box);
  }
  function recoveryPanel(panel) {
    const box=document.createElement('details');
    box.style.cssText='margin-top:16px;width:100%;text-align:left';
    box.innerHTML = `<summary style="cursor:pointer;font-weight:700">Pulihkan kode peserta</summary>
      <p>Fasilitator, cocokkan data pre-test secara langsung dengan peserta. Tunjukkan kode hanya kepada peserta tersebut. Kode otomatis disembunyikan setelah 30 detik.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px"></div>
      <p><button type="button">Tampilkan kode pertama</button> <button type="button">Bersihkan</button></p>
      <strong role="status" style="font-size:1.2rem"></strong>`;
    const [show,reset]=box.querySelectorAll('button');
    const result=box.querySelector('strong');
    const fields=['participantName','participantGender','participantAgeCategory','participantDelegate'];
    const inputs=['Nama lengkap','Jenis kelamin','Kategori umur','Utusan lembaga'].map(title=>{
      const label=document.createElement('label'),input=document.createElement('input');
      input.autocomplete='off';
      input.style.cssText='display:block;box-sizing:border-box;width:100%;font:inherit;padding:10px;border:1px solid #87aa9b;border-radius:6px;margin-top:5px';
      label.append(title,input);
      box.querySelector('div').append(label);
      return input;
    });
    const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    let revision=0,timer;
    function hide(){
      revision++;
      clearTimeout(timer);
      result.textContent='';
      show.disabled=false;
    }
    function clear(){
      hide();
      inputs.forEach(input=>input.value='');
    }
    box.oninput=hide;
    reset.onclick=clear;
    box.ontoggle=()=>{if(!box.open)clear()};
    window.addEventListener('pagehide',clear);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
    show.onclick=async()=>{
      hide();
      const version=revision,values=inputs.map(input=>norm(input.value));
      if(values.includes('')){result.textContent='Lengkapi empat data pre-test.';return}
      show.disabled=true;
      try {
        const fresh=await verifiedReport();
        if(version!==revision || !box.open || document.hidden)return;
        if(fresh.canRecoverCode!==true || fresh.authorized===false || !Array.isArray(fresh.rows?.pre))throw Error();
        const rows=fresh.rows.pre;
        const matches=rows.filter(r=>fields.every((key,i)=>norm(r[key])===values[i]));
        const row=matches.length===1?matches[0]:null;
        const code=row && !text(row.participantEmail) && d1.cleanCode(row.participantCode);
        if(!code || rows.filter(r=>d1.cleanCode(r.participantCode)===code).length!==1){
          result.textContent='Tidak ada satu kode yang dapat dipastikan. Periksa data bersama peserta atau hubungi Direktur.';
          return;
        }
        await auditRequest('recover',true);
        if(version!==revision||!box.open||document.hidden)return;
        result.textContent='Kode pre-test '+code.slice(0,5)+'-'+code.slice(5);
        timer=setTimeout(clear,30000);
      } catch {
        if(version===revision)result.textContent='Akses laporan belum terverifikasi. Periksa login staf.';
      } finally {
        if(version===revision)show.disabled=false;
      }
    };
    panel.append(box);
    return {box,clear};
  }
  function toolsD1(data, pairs){
    const panel=document.createElement('section');
    panel.id='native-tools';
    panel.className='live-participant-toggle';
    document.getElementById('live-links').after(panel);
    const exportBtn=document.createElement('button');
    exportBtn.textContent='Ekspor laporan CSV per peserta';
    exportBtn.onclick=async function(){
      exportBtn.disabled=true;
      try{
      const data=await verifiedReport();
      const pairs=d1.pairs(data.rows,d1.isNative(sessionId));
      const rows=[['Sesi','Tanggal','Tahap','Nama','Email','Kode peserta','Gender','Umur','Utusan','Benar','Nilai (%)','Selisih (poin)','Waktu UTC']];
      for(const phase of ['pre','post'])for(const r of data.rows[phase]){
        const delta = pairs.delta.get(r);
        rows.push([data.session.title,data.session.activityDate,phase,r.participantName,r.participantEmail,r.participantCode,r.participantGender,r.participantAgeCategory,r.participantDelegate,r.totalScore,r.scorePercent,delta == null ? '' : Number(delta.toFixed(2)),r.submittedAt]);
      }
      if(data.canRecoverCode!==true)for(const cells of rows)cells.splice(5,1);
      await auditRequest('csv',data.canRecoverCode===true);
      d1.download('Laporan-' + sessionId,rows);
      }catch{window.alert('Izin laporan belum terverifikasi. Ekspor dibatalkan.')}
      finally{exportBtn.disabled=false}
    };
    panel.append(exportBtn);
    if (d1.isNative(sessionId) && data.authorized !== false && data.canRecoverCode===true) {
      if (!preview && data.canManageFacilitators===true){manageFacilitators(panel);auditPanel(panel);}
      monitorCodes(data,recoveryPanel(panel));
      const link=document.createElement('a');
      link.href='prepost-live-session.html?session='+encodeURIComponent(sessionId)+'&view=staff';
      link.textContent='Pratinjau staf tanpa akses kode';
      link.onclick=async event=>{
        event.preventDefault();
        preview=true;
        qaUrl+='&view=staff';
        window.history.replaceState(null,'',link.href);
        maskCodes();
        panel.querySelectorAll('details').forEach(el=>el.hidden=true);
        link.replaceWith('Pratinjau staf tanpa akses kode');
        try{await verifiedReport()}catch{}
      };
      panel.append(link);
    } else if(preview) panel.append('Pratinjau staf tanpa akses kode');
    if (d1.closed(data.session)) return;
    const grid=document.createElement('div');grid.id='qr-grid';grid.style='display:flex;flex-wrap:wrap;gap:12px;margin:16px 0';panel.append(grid);
    const script=document.createElement('script');script.src='js/vendor/yg-qrcode-1.4.4.js';
    script.onerror=()=>grid.textContent='QR gagal dimuat. Gunakan tautan tes di atas.';
    script.onload=()=>{if(!grid.isConnected)return;for(const p of ['pre','post']){
      const url=new URL('prepost-test.html',location.href);url.searchParams.set('session',sessionId);url.searchParams.set('phase',p);
      const qr=qrcode(0,'M');qr.addData(url.href);qr.make();
      const link=document.createElement('a');link.download=p+'-'+sessionId+'.gif';const imageData=qr.createDataURL(8,32);
      const bytes=Uint8Array.from(atob(imageData.split(',')[1]),c=>c.charCodeAt(0));
      link.href=URL.createObjectURL(new Blob([bytes],{type:'image/gif'}));
      const img=new Image();img.src=link.href;img.alt='QR '+p+'-test';img.width=196;img.style='display:block;max-width:100%';
      link.append(img,'Unduh QR '+p+'-test');
      const card=document.createElement('div');
      card.className='qr-card';
      const expand=document.createElement('button');
      expand.type='button';
      expand.textContent='Layar penuh · '+p+'-test';
      expand.setAttribute('aria-haspopup','dialog');
      expand.onclick=()=>window.YGPresentQR(grid,p,sessionId,retireQR);
      card.append(link,expand);
      grid.append(card);
    }};document.head.append(script);
  }
  function retireQR(){
    const grid=document.getElementById('qr-grid');
    if(!grid || !grid.isConnected) return;
    const dialog=document.getElementById('qr-view');
    if(dialog.open)dialog.close();
    dialog.querySelector('img').removeAttribute('src');
    grid.querySelectorAll('a[download]').forEach(a=>URL.revokeObjectURL(a.href));
    grid.remove();
    document.getElementById('live-links').textContent='D1 · Sesi ditutup';
  }
  function presentQR(grid,phase){
    const dialog=document.getElementById('qr-view');
    const image=dialog.querySelector('img');
    const change=document.getElementById('qr-switch');
    function display(p){
      phase=p;
      const label=p==='pre'?'Pre-test':'Post-test';
      image.src=grid.querySelector('a[download^="'+p+'-"] img').src;
      image.alt='QR '+label;
      document.getElementById('qr-heading').textContent='Pindai untuk '+label;
      change.textContent=p==='pre'?'Tampilkan post-test':'Tampilkan pre-test';
    }
    display(phase);
    change.onclick=()=>display(phase==='pre'?'post':'pre');
    document.getElementById('qr-close').onclick=()=>dialog.close();
    const root=document.documentElement;
    const native=window.top===window && document.fullscreenEnabled && !document.fullscreenElement;
    let busy=false;
    async function checkSession(){
      if(!dialog.open || busy || !grid.isConnected)return;
      busy=true;
      try{
        const base=d1.isNative(sessionId)?d1.production:d1.simulation;
        const res=await fetch(base+'?id='+encodeURIComponent(sessionId)+'&phase='+phase,
          {credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
        if(res.status===410)retireQR();
        else if(res.ok){
          const payload=await res.json();
          if(payload.ok && payload.session?.sessionId===sessionId && d1.closed(payload.session))retireQR();
        }
      }catch{/* A network failure does not confirm closure. */}
      finally{busy=false}
    }
    const timer=setInterval(checkSession,5000);
    dialog.onclose=()=>{
      clearInterval(timer);
      if(native && document.fullscreenElement===root) document.exitFullscreen().catch(()=>{});
    };
    dialog.showModal();
    checkSession();
    if(native && root.requestFullscreen) root.requestFullscreen().catch(()=>{});
  }
  async function init(){
    if (!qaUrl) {
      applyError('Sesi tidak ditemukan di D1. Periksa tautan laporan.');
      return;
    }
    if (!staffSession?.token) {
      applyError('Login staf diperlukan untuk membuka laporan D1.');
      const login = document.createElement('a');
      login.href = loginUrl();
      login.textContent = 'Login staf';
      document.getElementById('live-meta').after(login);
      return;
    }
    try {
      const data = await readReport();
      if (data.authorized === false) {
        applyError('Akses laporan D1 tidak tersedia untuk akun ini.');
        return;
      }
      const directorView = text(staffSession.email).toLowerCase() === 'mulyadi@yayasangambut.org' &&
        (staffSession.username === 'mulyadi' || staffSession.scope === 'webgis-staff');
      if (trainingQA || archive) data.questions.forEach(q =>
        q.options.forEach(o => o.score = Number(o.isCorrect)));
      applyMeta(data);
      applySummary(data);
      applyQuestions(data);
      const rows = {};
      for (const phase of ['pre','post']) {
        const original = data.rows[phase];
        const count = data.questions.filter(q => text(q.phase).toLowerCase() === phase).length;
        rows[phase] = archive ? original.map(row => directorView ?
          archivedScoreRow(row,count) : {...row,hasScore:false}) : original;
        // Demographics count responses, including distinct people sharing an address.
        participants[phase] = new Map(original.map((r,i) => [i,r]));
        document.getElementById('live-'+phase+'-participants').innerHTML = responseTableMarkup(rows[phase],phase);
        document.getElementById('live-'+phase+'-count').textContent = original.length;
      }
      renderDemographics(data);
      const pairs = d1.pairs(rows, d1.isNative(sessionId));
      if (!archive || directorView) showAnalysis(data,pairs);
      else document.getElementById('gain-basis').textContent = 'Perbandingan arsip tersedia untuk Direktur.';
      if (trainingQA) toolsD1(data,pairs);
      if (d1.closed(data.session)) {
        document.getElementById('live-links').textContent =
          (archive ? 'Arsip D1' : 'D1') + ' · Sesi ditutup' +
          (data.detailCount != null ? ' · ' + data.detailCount + ' detail jawaban' : '');
      }
    } catch (_) {
      applyError('Laporan D1 belum tersedia. Periksa login staf dan muat ulang.');
    }
  }

  init();
})();
