(function(){
  'use strict';

  const d1 = window.YGLiveD1;
  var params = new URLSearchParams(window.location.search);
  var sessionId = params.get('session') || '';
  var phase = (params.get('phase') || 'pre').toLowerCase();
  var sessionDetail = null;
  var answers = {};

  var qaUrl = sessionId === 'QA-D1-281226-B' ? 'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/live' : '';
  var isProdD1 = d1.isNative(sessionId);
  var trainingQA = isProdD1 || d1.isSimulation(sessionId);
  if (trainingQA) qaUrl = (isProdD1 ? d1.production : d1.simulation) + '?id=' + sessionId;
  const draftPrefix = 'yg.draft.v1.' + sessionId + '.';
  const draftKey = draftPrefix + phase;
  const byId = id => document.getElementById(id);
  let pendingDraft = false, draftBox;
  function clearDraft(all = false) {
    try {
      for (const part of all ? ['pre','post'] : [phase]) localStorage.removeItem(draftPrefix + part);
    } catch {}
  }
  function setupDraft() {
    if (!document.createElement || document.querySelector('main').inert) return;
    try {
      for (const key of Object.keys(localStorage).filter(k=>k.startsWith('yg.draft.v1.'))) {
        if (JSON.parse(localStorage.getItem(key))?.until <= Date.now()) localStorage.removeItem(key);
      }
    } catch {}
    const fields = ['name','email','gender','age-category','delegate','delegate-custom'];
    const radios = () => [...byId('question-list').querySelectorAll('input[type=radio]')];
    const signature = () => JSON.stringify([byId('question-list').textContent,radios().map(r=>[r.name,r.value])])
      .split('').reduce((h,c)=>Math.imul(h ^ c.charCodeAt(0),16777619)>>>0,2166136261);
    draftBox = document.createElement('section');
    draftBox.className = 'test-card';
    draftBox.innerHTML = '<label style="display:block"><input style="width:auto" type="checkbox"> Simpan otomatis di perangkat pribadi ini</label><small role="status">Hindari di HP bersama. Draf berlaku 2 jam sejak perubahan terakhir. Kode peserta tidak disimpan.</small>';
    document.querySelector('.test-card').before(draftBox);
    const opt = draftBox.querySelector('input'), note = draftBox.querySelector('small');
    let restoring = false;
    function save() {
      if (restoring || pendingDraft || !opt.checked || !fresh() || savedOnce) return;
      const values = fields.map(k=>byId('participant-'+k).value);
      if (mode.value !== 'email') values[1] = '';
      const checked = radios().flatMap((r,i)=>r.checked?[i]:[]);
      try {
        localStorage.setItem(draftKey, JSON.stringify({until:Date.now()+7200000,values,method:mode.value,checked,signature:signature()}));
        note.textContent = 'Draf tersimpan selama 2 jam di perangkat ini. Kode tidak disimpan. Hilangkan centang untuk menghapus draf.';
      } catch { note.textContent = 'Draf gagal disimpan. Jangan tutup halaman.'; }
    }
    opt.onchange = () => {
      if (opt.checked) save();
      else { clearDraft(); note.textContent = 'Penyimpanan otomatis dimatikan. Draf lokal dihapus.'; }
    };
    for (const event of ['input','change']) document.addEventListener(event,e=>{
      if (e.target.closest('.test-card') && !draftBox.contains(e.target)) save();
    });
    let draft;
    try { draft = JSON.parse(localStorage.getItem(draftKey)); }
    catch { note.textContent = 'Penyimpanan lokal tidak tersedia.'; return; }
    if (!draft) return;
    if (!(draft.until > Date.now()) || !Array.isArray(draft.values) || !Array.isArray(draft.checked)) return clearDraft();
    pendingDraft = true;
    const prompt = document.createElement('div');
    prompt.innerHTML = '<p>Ada draf '+phase+'-test di perangkat ini. Lanjutkan hanya jika draf ini milik Anda.</p><button type="button">Lanjutkan draf</button> <button type="button">Buang draf dan mulai baru</button>';
    draftBox.prepend(prompt);
    opt.disabled = true;
    const [resume,discard] = prompt.querySelectorAll('button');
    const finish = () => { pendingDraft=false; opt.disabled=false; prompt.remove(); syncAccess(); };
    discard.onclick = () => { clearDraft(); finish(); };
    resume.onclick = () => {
      if (!fresh() || ended) return;
      try { draft=JSON.parse(localStorage.getItem(draftKey)); } catch { return; }
      if (!draft || !(draft.until>Date.now())) { discard.click(); note.textContent='Draf sudah tidak tersedia.'; return; }
      restoring=true;
      mode.value=draft.method==='email'?'email':phase==='pre'?'reuse':'code';
      mode.onchange();
      fields.forEach((k,i)=>{byId('participant-'+k).value=draft.values[i] || '';});
      syncDelegateCustomField();
      const same=draft.signature===signature();
      if (same) for (const [index,r] of radios().entries()) {
        if (draft.checked.includes(index)) {
          r.checked=true;
          r.dispatchEvent(new Event('change',{bubbles:true}));
        }
      }
      restoring=false;
      opt.checked=true;
      finish();
      note.textContent=(same?'Draf dipulihkan. ':'Soal berubah. Silakan jawab kembali. ')+(mode.value==='email'?'':'Ketik ulang kode yang Anda catat. ');
    };
  }

  function unavailable(closed) {
    if (closed && isProdD1) clearDraft(true);
    document.getElementById('session-title').textContent = closed ? 'Sesi sudah ditutup' : 'Sesi tidak ditemukan';
    document.getElementById('session-meta').textContent = closed ?
      'Penerimaan jawaban telah berakhir.' : 'Periksa tautan tes dengan fasilitator.';
    document.getElementById('submit-test').disabled = true;
    document.getElementById('retry-questions').hidden = true;
    document.getElementById('question-jump').hidden = true;
    document.querySelectorAll('.test-card').forEach(card => card.remove());
  }
  if (!qaUrl || !['pre','post'].includes(phase)) {
    unavailable(d1.isHistory(sessionId));
    return;
  }
  async function qaRequest(body){
    if(trainingQA){
      if(!['pre','post'].includes(phase))throw Error('Tahap tidak valid');
      var result=await fetch(qaUrl+'&phase='+phase,{method:body?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
      if(result.status===422 && body?.participantCode && phase==='post'){
        const err=Error('Kode belum cocok');err.unmatched=true;throw err;
      }
      if(result.status===410){const err=Error('Sesi ditutup');err.closed=true;throw err;}
      if (!result.ok) {
        const failure = new Error('D1 ' + result.status);
        failure.httpStatus = result.status;
        if (isProdD1 && phase === 'pre' && body?.participantCode) {
          const detail = await result.json().catch(() => null);
          failure.codeConflict = detail?.code === 'YG_PRE_CODE_CONFLICT' ||
            detail?.error === 'YG_PRE_CODE_CONFLICT' || detail?.error?.code === 'YG_PRE_CODE_CONFLICT';
        }
        throw failure;
      }
      var answer=await result.json();
      if(!answer.ok||answer.session.sessionId!==sessionId)throw Error('Sesi tidak cocok');
      return answer;
    }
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

  function renderMeta(){
    var titleNode = document.getElementById('session-title');
    var metaNode = document.getElementById('session-meta');
    if(!sessionDetail || sessionDetail.ok === false){
      titleNode.textContent = 'Sesi tidak ditemukan';
      metaNode.textContent = 'Periksa kembali link pre/post test yang Anda gunakan.';
      return;
    }
    var session = sessionDetail.session || {};
    titleNode.textContent = (phase === 'post' ? 'Post-test: ' : 'Pre-test: ') + (session.title || session.sessionId || 'Sesi');
    metaNode.textContent = [session.activityDate,session.location || session.village,session.facilitator].filter(Boolean).join(' | ');
  }

  function renderQuestions(){
    var node = document.getElementById('question-list');
    if(!sessionDetail || sessionDetail.ok === false){
      node.innerHTML = '<p class="loading">Pertanyaan belum tersedia.</p>';
      return;
    }

    var rows = (sessionDetail.questions || []).filter(function(item){
      return text(item.phase).toLowerCase() === phase;
    });

    if(!rows.length){
      node.innerHTML = '<p class="loading">Belum ada pertanyaan untuk fase ini.</p>';
      return;
    }

    var jump = document.getElementById('question-jump');
    jump.textContent = 'Lihat ' + rows.length + ' soal ' + phase + '-test';
    jump.hidden = false;
    document.getElementById('submit-test').disabled = false;
    node.innerHTML = rows.map(function(question,index){
      var options = Array.isArray(question.options) ? question.options : [];
      var optionMarkup = options.map(function(option){
        var label = text(option.label || option.value);
        var value = text(option.value || option.label);
        return '<label><input type="radio" name="q-' + esc(question.questionId) + '" value="' + esc(value) + '"><span>' + esc(label) + '</span></label>';
      }).join('');
      return '<article class="question-item" data-question-id="' + esc(question.questionId) + '">' +
        '<h3>' + (index + 1) + '. ' + esc(question.questionText) + '</h3>' +
        '<div class="question-options">' + optionMarkup + '</div>' +
      '</article>';
    }).join('');

    rows.forEach(function(question){
      var radios = node.querySelectorAll('input[name="q-' + question.questionId + '"]');
      radios.forEach(function(radio){
        radio.addEventListener('change',function(){
          var option = (question.options || []).find(function(item){
            return text(item.value || item.label) === text(radio.value);
          }) || null;
          answers[question.questionId] = {
            questionId: question.questionId,
            value: radio.value
          };
        });
      });
    });
  }

  function collectAnswers(){
    return Object.keys(answers).map(function(key){ return answers[key]; });
  }

  async function loadSession(){
    if(!sessionId){
      sessionDetail = {ok:false};
      renderMeta();
      renderQuestions();
      return;
    }
    if(qaUrl){
      const started = Date.now();
      sessionDetail=await qaRequest();
      if(d1.closed(sessionDetail.session)){ unavailable(true); return; }
      if (trainingQA) setupIdentity();
      renderMeta();renderQuestions();
      if (isProdD1 && !document.getElementById('submit-test').disabled) { setupDraft(); watchSession(started); }
      return;
    }
  }

  // Expire from request start so delayed responses cannot extend access.
  let deadline = 0, expiry, poll, ended = false, sending = false, savedOnce = false;
  const fresh = () => !isProdD1 || (!ended && Date.now() < deadline);
  function syncAccess() {
    if (!isProdD1) return;
    const locked = !fresh();
    document.querySelectorAll('.test-card:not(.test-actions), #question-jump').forEach(el => {
      el.style.display = locked || (pendingDraft && el !== draftBox) ? 'none' : '';
    });
    const button = document.getElementById('submit-test');
    button.disabled = pendingDraft || locked || sending || savedOnce;
    button.style.display = locked ? 'none' : '';
    if (locked) {
      document.getElementById('session-title').textContent = ended ? 'Sesi sudah ditutup' : 'Memeriksa status sesi…';
      document.getElementById('session-meta').textContent = ended ?
        'Penerimaan jawaban telah berakhir.' : 'Soal disembunyikan sementara hingga sesi terkonfirmasi aktif.';
      if (!sending && !savedOnce && (ended || !byId('submit-status').dataset?.uncertain)) byId('submit-status').textContent = '';
    } else renderMeta();
  }
  function stopTest() {
    ended = true;
    clearDraft(true);
    draftBox?.remove();
    clearInterval(poll);
    clearTimeout(expiry);
    syncAccess();
    document.getElementById('question-list').replaceChildren();
  }
  function renew(start) {
    deadline = start + 9500;
    clearTimeout(expiry);
    syncAccess();
    if (fresh()) expiry = setTimeout(syncAccess, Math.max(0, deadline - Date.now()));
  }
  async function checkSession() {
    if (ended) return;
    const start = Date.now();
    try {
      const data = await qaRequest();
      if (d1.closed(data.session)) return stopTest();
      const state = data.session.status || data.session.sessionStatus;
      if (!ended && (!state || /^active$/i.test(state)) && start + 9500 > deadline) renew(start);
    } catch (error) {
      if (error.closed) stopTest();
      // Transport errors never renew the independent deadline.
    }
  }
  function watchSession(start) {
    renew(start);
    poll = setInterval(checkSession, 4000);
    function resume() {
      if (ended) return;
      syncAccess();
      if (!document.hidden) checkSession();
    }
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', resume);
  }

  let mode, codeField, savedCode;
  function setupIdentity() {
    const mail = document.getElementById('participant-email');
    mail.required = true;
    mail.placeholder = 'Email yang sama untuk tes';
    if (!isProdD1 || mode) return;
    const label = mail.closest('label');
    label.insertAdjacentHTML('beforebegin',
      '<label>Identitas untuk memasangkan nilai<select id="identity-mode"><option value="email">Email pribadi</option><option value="code">Kode peserta tanpa email</option>' +
      (phase === 'pre' ? '<option value="reuse">Pakai kode pre-test lama</option>' : '') +
      '</select></label>');
    label.insertAdjacentHTML('afterend',
      '<label id="code-wrap" style="display:none">Kode peserta<input id="pair-code" autocomplete="off" autocapitalize="characters" maxlength="11" placeholder="Kode dari pre-test"><small id="code-help"></small></label>');
    mode = document.getElementById('identity-mode');
    codeField = document.getElementById('pair-code');
    document.getElementById('code-wrap').insertAdjacentHTML('afterend',
        '<label id="confirm-wrap" style="display:none">Ketik ulang kode peserta<input id="confirm-code" autocomplete="off" autocapitalize="characters" maxlength="11" placeholder="Ulangi kode pre-test"></label>');
    mode.onchange = () => {
      const reuse = mode.value === 'reuse';
      const useCode = reuse || mode.value === 'code';
      label.style.display = useCode ? 'none' : '';
      mail.disabled = useCode;
      mail.required = !useCode;
      document.getElementById('code-wrap').style.display = useCode ? '' : 'none';
      codeField.disabled = !useCode;
      const confirm = useCode && (reuse || phase === 'post');
      document.getElementById('confirm-wrap').style.display = confirm ? '' : 'none';
      document.getElementById('confirm-code').disabled = !confirm;
      if (phase === 'pre') {
        codeField.readOnly = !reuse;
        codeField.value = '';
        document.getElementById('confirm-code').value = '';
      }
      if (useCode && !reuse && phase === 'pre') {
        savedCode ||= d1.newCode();
        codeField.value = savedCode.slice(0,5) + '-' + savedCode.slice(5);
        codeField.readOnly = true;
      }
      document.getElementById('code-help').textContent = reuse
        ? 'Ketik kode yang Anda catat untuk sesi ini dua kali. Jawaban pertama tetap berlaku. Jika kode hilang, hubungi fasilitator.'
        : phase === 'pre'
        ? 'Jika sudah mengikuti pre-test, gunakan kembali kode pertama. Catat atau foto kode ini sebelum mengirim. Gunakan lagi saat post-test. Jangan bagikan kepada orang lain.'
        : 'Masukkan kode dari pre-test sesi ini. Jika hilang, hubungi fasilitator.';
    };
    if (phase === 'pre') {
      document.getElementById('code-wrap').insertAdjacentHTML('beforeend',
        '<small> Untuk mencegah pengiriman ganda, browser menyimpan penanda lokal dari nama dan kode per sesi. Gunakan nama lengkap yang sama saat mencoba ulang.</small>');
    }
    mode.onchange();
    mode.parentElement.insertAdjacentHTML('afterend','<p>Gunakan cara yang sama untuk kedua tes. Data dan jawaban tersimpan di D1 dan dapat dilihat staf YG.</p>');
  }
  // Reserve before POST so a lost acknowledgement cannot lead to a second code.
  async function reservePreCode(name, code) {
    const digest = async value => {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
      return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    };
    const normalized = name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    const key = 'yg.pre.v1.' + await digest(JSON.stringify([sessionId, normalized]));
    const tag = await digest(JSON.stringify([key, code]));
    const reserve = () => {
      const storage = window.localStorage;
      const previous = storage.getItem(key);
      if (previous !== null) return previous === tag;
      storage.setItem(key, tag);
      return storage.getItem(key) === tag;
    };
    return window.navigator?.locks ? window.navigator.locks.request(key, reserve) : reserve();
  }
  async function submitAnswers(){
    if (pendingDraft || !fresh() || sending || savedOnce) return syncAccess();
    var name = text(document.getElementById('participant-name').value);
    const useCode = mode?.value === 'code' || mode?.value === 'reuse';
    const confirmCode = useCode && (phase === 'post' || mode.value === 'reuse');
    const code = useCode ? d1.cleanCode(codeField.value) : '';
    var email = useCode ? '' : text(document.getElementById('participant-email').value);
    if (useCode && !code) {
      document.getElementById('submit-status').textContent = 'Periksa kode 10 karakter dari pre-test.';
      return;
    }
    if (confirmCode && d1.cleanCode(document.getElementById('confirm-code').value) !== code) {
      document.getElementById('submit-status').textContent = 'Kedua kode belum sama. Periksa catatan pre-test lalu ketik ulang kode.';
      document.getElementById('confirm-code').focus();
      return;
    }
    var gender = text(document.getElementById('participant-gender') && document.getElementById('participant-gender').value);
    var ageCategory = text(document.getElementById('participant-age-category') && document.getElementById('participant-age-category').value);
    var delegateChoice = text(document.getElementById('participant-delegate') && document.getElementById('participant-delegate').value);
    var delegateCustom = text(document.getElementById('participant-delegate-custom') && document.getElementById('participant-delegate-custom').value);
    var delegate = delegateChoice === 'Lainnya' ? delegateCustom : delegateChoice;
    var status = document.getElementById('submit-status');
    var button = document.getElementById('submit-test');

    if(!name){
      status.textContent = 'Nama peserta wajib diisi.';
      return;
    }

    if(!gender){
      status.textContent = 'Jenis kelamin wajib diisi.';
      return;
    }

    if(!ageCategory){
      status.textContent = 'Kategori umur wajib diisi.';
      return;
    }

    if(!delegate){
      status.textContent = 'Utusan lembaga wajib diisi.';
      return;
    }

    if(delegateChoice === 'Lainnya' && !delegateCustom){
      status.textContent = 'Isi utusan lembaga manual jika memilih "Lainnya".';
      return;
    }

    var rows = (sessionDetail && sessionDetail.questions || []).filter(function(item){
      return text(item.phase).toLowerCase() === phase;
    });
    var sentAnswers = collectAnswers();
    if(!rows.length || sentAnswers.length < rows.length){
      status.textContent = 'Lengkapi semua jawaban sebelum mengirim.';
      return;
    }

    var payload = {
      sessionId: sessionId,
      phase: phase,
      participantName: name,
      participantEmail: email,
      ...(useCode ? {participantCode:code} : {}),
      participantGender: gender,
      participantAgeCategory: ageCategory,
      participantDelegate: delegate,
      sourceChannel: 'web',
      answers: sentAnswers
    };

    sending = true;
    button.disabled = true;
    if (status.dataset) delete status.dataset.uncertain;
    status.textContent = 'Mengirim jawaban...';

    try{
      if(qaUrl){
        if(trainingQA&&!useCode&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){button.disabled=false;status.textContent='Isi email yang sama pada kedua tes.';return;}
        if(mode) mode.disabled = true;
        if (isProdD1 && useCode && phase === 'pre') {
          let allowed;
          try {
            allowed = await reservePreCode(name, code);
          } catch {
            status.textContent = 'Jawaban belum dikirim. Aktifkan penyimpanan situs agar kode dapat diperiksa atau hubungi fasilitator.';
            button.disabled = mode.disabled = false;
            return;
          }
          if (!allowed) {
            status.textContent = 'Jawaban belum dikirim. Nama ini sudah memakai kode lain untuk sesi ini di browser ini. Jika sudah selesai, gunakan kode pertama untuk post-test. Untuk mencoba ulang pre-test, pilih “Gunakan kembali kode pre-test” dan masukkan kode pertama. Jika nama Anda sama dengan peserta lain atau kode hilang, hubungi fasilitator.';
            button.disabled = mode.disabled = false;
            return;
          }
        }
        if (!fresh()) return;
        var saved=await qaRequest(trainingQA?payload:{phase:phase,answers:sentAnswers});
        savedOnce = true;
        if (isProdD1) { clearDraft(); draftBox?.remove(); }
        if(useCode){
          codeField.readOnly = true;
          if (confirmCode) document.getElementById('confirm-code').readOnly = true;
          status.textContent = 'Pengiriman selesai. Hanya jawaban pertama per kode per tahap yang disimpan.' +
            (phase === 'pre' ? ' Simpan kode untuk post-test: ' + codeField.value : '');
          return;
        }
        status.textContent=saved.duplicate?'Respons uji sudah ada.':'Respons diterima. Hanya jawaban pertama per email untuk tahap ini yang disimpan.';
        return;
      }
    }catch(error){
      if(error.closed){if(isProdD1) stopTest();button.disabled=true;status.textContent='Sesi sudah ditutup. Jawaban ini tidak disimpan.';return;}
      if(mode) mode.disabled = false;
      button.disabled = false;
      if (error.unmatched) {
        status.textContent = 'Jawaban belum disimpan. Periksa kode pre-test dan tautan sesi. Jika sudah benar, hubungi fasilitator.';
        codeField.focus();
        return;
      }
      if (isProdD1 && !error.codeConflict && (!error.httpStatus || error.httpStatus >= 500 || error.httpStatus === 408)) {
        if (status.dataset) status.dataset.uncertain = 'yes';
        const identity = useCode ? 'kode peserta yang sama' : 'email yang sama';
        status.textContent = 'Konfirmasi belum diterima. Jawaban Anda mungkin sudah tersimpan. ' +
          'Saat koneksi pulih, aman untuk mengirim ulang dengan ' + identity +
          '. Hanya jawaban pertama untuk tes ini yang disimpan.' +
          (useCode ? ' Jangan membuat kode baru. Jika penyimpanan belum dapat dipastikan, hubungi fasilitator.' : '');
        return;
      }
      if (useCode && phase === 'pre') {
        const advice = 'Jika sudah mengisi pre-test di perangkat lain, gunakan kode pertama untuk post-test. Jika kode hilang atau Anda belum pernah mengisi, hubungi fasilitator.';
        status.textContent = error.codeConflict
          ? 'Kode baru ditolak karena data peserta cocok dengan pre-test yang sudah tercatat di sesi ini. ' + advice
          : 'Penyimpanan jawaban belum dapat dipastikan. Periksa koneksi dan coba lagi dengan kode yang sama. Jangan membuat kode baru. ' + advice;
        return;
      }
      status.textContent = 'Gagal mengirim jawaban. Coba lagi.';
    } finally {
      sending = false;
      if (!fresh()) syncAccess();
    }
  }

  function syncDelegateCustomField(){
    var select = document.getElementById('participant-delegate');
    var wrap = document.getElementById('participant-delegate-custom-wrap');
    var input = document.getElementById('participant-delegate-custom');
    if(!select || !wrap) return;
    var isManual = text(select.value) === 'Lainnya';
    wrap.style.display = isManual ? 'block' : 'none';
    if(!isManual && input) input.value = '';
  }

  document.getElementById('submit-test').addEventListener('click',submitAnswers);
  var delegateSelect = document.getElementById('participant-delegate');
  if(delegateSelect) delegateSelect.addEventListener('change',syncDelegateCustomField);
  syncDelegateCustomField();
  async function loadWithRetry(){
    var retry = document.getElementById('retry-questions');
    retry.hidden = true;
    for(var attempt = 0; attempt < 2; attempt++){
      try{
        await loadSession();
        return;
      }catch(error){
        if(error.closed){ unavailable(true); return; }
        document.getElementById('session-meta').textContent = 'Koneksi lambat. Sedang mencoba memuat soal kembali…';
      }
    }
    document.getElementById('session-title').textContent = 'Soal belum berhasil dimuat';
    document.getElementById('session-meta').textContent = 'Periksa koneksi lalu tekan Muat ulang soal.';
    document.getElementById('question-list').textContent = 'Menunggu koneksi ke server soal.';
    retry.hidden = false;
  }
  document.getElementById('retry-questions').addEventListener('click',loadWithRetry);
  loadWithRetry();
})();
