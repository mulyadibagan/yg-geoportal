(function(){
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbxUe4QyBvSiL9UJsL-nsJ5XrohDabwqhYYR9q5CTgLYiW1ZCfVy429iMlpU-lCDUSvvRg/exec';
  var params = new URLSearchParams(window.location.search);
  var sessionId = params.get('session') || '';
  var phase = (params.get('phase') || 'pre').toLowerCase();
  var sessionDetail = null;
  var answers = {};

  var qaUrl = sessionId === 'QA-D1-281226-B' ? 'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/live' : '';
  var isProdD1=/^D1P-[a-f0-9-]{36}$/.test(sessionId);
  var trainingQA=/^(?:QA3|D1P)-[a-f0-9-]{36}$/.test(sessionId);
  if(trainingQA) qaUrl=(isProdD1?'https://yg-prepost-prod.yg-webgis-public-data-worker.workers.dev/v1/training':'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/training')+'?id='+sessionId+'';
  async function qaRequest(body){
    if(trainingQA){
      if(!['pre','post'].includes(phase))throw Error('Tahap tidak valid');
      var result=await fetch(qaUrl+'&phase='+phase,{method:body?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
      if(result.status===410){const err=Error('Sesi ditutup');err.closed=true;throw err;}
      if(!result.ok)throw Error('D1 '+result.status);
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

  function jsonp(url,prefix){
    return new Promise(function(resolve,reject){
      var callbackName = (prefix || 'ygPrepost_') + Date.now() + Math.floor(Math.random() * 1000);
      var script = document.createElement('script');
      var timer = setTimeout(function(){ cleanup(); reject(new Error('Timeout')); },30000);

      function cleanup(){
        clearTimeout(timer);
        try{ delete window[callbackName]; }catch(e){ window[callbackName] = undefined; }
        if(script.parentNode) script.parentNode.removeChild(script);
      }

      window[callbackName] = function(data){ cleanup(); resolve(data); };
      script.onerror = function(){ cleanup(); reject(new Error('Gagal memuat data')); };
      script.src = url + (url.indexOf('?') === -1 ? '?' : '&') + 'callback=' + callbackName + '&t=' + Date.now();
      script.async = true;
      document.head.appendChild(script);
    });
  }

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
      sessionDetail=await qaRequest();
      if(trainingQA){var mail=document.getElementById('participant-email');mail.required=true;mail.placeholder='Wajib · gunakan email yang sama di kedua tes';mail.insertAdjacentHTML('beforebegin','<p>Email wajib diisi untuk memasangkan nilai. Identitas dan jawaban tersimpan di D1 dan dapat dilihat staf YG.'+(isProdD1?'':' Gunakan data rekaan selama uji coba.')+'</p>');}
      renderMeta();renderQuestions();return;
    }
    var live = jsonp(
      API + '?page=prepost-questionnaire&sessionId=' + encodeURIComponent(sessionId),
      'ygPrepostSession_'
    );
    var embedded = document.getElementById('published-questionnaire');
    if(embedded && embedded.dataset.session === sessionId && (phase === 'pre' || phase === 'post')){
      var published = JSON.parse(embedded.textContent);
      var timer;
      try {
        sessionDetail = await Promise.race([
          live.catch(function(){ return published; }),
          new Promise(function(resolve){ timer = setTimeout(function(){ resolve(published); }, 2000); })
        ]);
      } finally { clearTimeout(timer); }
    }else{
      sessionDetail = await live;
    }
    renderMeta();
    renderQuestions();
  }

  async function submitAnswers(){
    var name = text(document.getElementById('participant-name').value);
    var email = text(document.getElementById('participant-email').value);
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
      participantGender: gender,
      participantAgeCategory: ageCategory,
      participantDelegate: delegate,
      sourceChannel: 'web',
      answers: sentAnswers
    };

    button.disabled = true;
    status.textContent = 'Mengirim jawaban...';

    try{
      if(qaUrl){
        if(trainingQA&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){button.disabled=false;status.textContent='Isi email yang sama pada kedua tes.';return;}
        var saved=await qaRequest(trainingQA?payload:{phase:phase,answers:sentAnswers});
        status.textContent=saved.duplicate?'Respons uji sudah ada.':'Respons diterima. Hanya jawaban pertama per email untuk tahap ini yang disimpan.';
        return;
      }
      var body = new URLSearchParams();
      body.set('action','prepost-submit-response');
      body.set('payload',JSON.stringify(payload));
      await fetch(API,{
        method:'POST',
        mode:'no-cors',
        headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
        body:body.toString()
      });
      status.textContent = 'Jawaban terkirim. Terima kasih atas partisipasi Anda.';
      button.disabled = true;
    }catch(error){
      if(error.closed){button.disabled=true;status.textContent='Sesi sudah ditutup. Jawaban ini tidak disimpan.';return;}
      button.disabled = false;
      status.textContent = 'Gagal mengirim jawaban. Coba lagi.';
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
        if(error.closed){document.getElementById('session-title').textContent='Sesi sudah ditutup';document.getElementById('session-meta').textContent='Hubungi fasilitator jika perlu dibuka kembali.';document.getElementById('submit-test').disabled=true;document.getElementById('question-list').textContent='Penerimaan jawaban telah berakhir.';return;}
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
