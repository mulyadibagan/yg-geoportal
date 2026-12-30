(function () {
  'use strict';
  const d1 = window.YGLiveD1;
  // This production test was explicitly recorded as a non-program activity.
  // Match only its ID. Keep its original API and Director controls.
  const isTest = row => row.qa || d1.isTrial(row.id);
  const el = id => document.getElementById(id);
  const nav = el('session-groups'), list = el('d1-list'), msg = el('d1-message');
  const meta = el('prepost-live-meta'), refreshButton = el('prepost-refresh');
  const tests = el('include-tests');
  const staff = () => window.YG_AUTH?.readStoredSession()?.token;
  if (!staff()) {
    location.replace('staff-login.html?return=' + encodeURIComponent('capacity-sessions.html' + location.search));
    return;
  }
  document.querySelector('[data-staff-protected]').hidden = false;
  let mode = 'active', busy = false, data, history, historyPending, revision = 0;
  const reportUrl = id => 'prepost-live-session.html?session=' + encodeURIComponent(id);
  async function api(url, body) {
    const token = staff();
    if (!token) throw Error('Login staf diperlukan.');
    const response = await fetch(url, {method:body ? 'POST' : 'GET',
      headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
      body:body && JSON.stringify(body), cache:'no-store', redirect:'error',
      signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('D1 tidak tersedia. Periksa login staf lalu muat ulang.');
    const result = await response.json();
    if (result.ok === false || result.authorized === false) throw Error('Periksa akses staf ke D1.');
    return result;
  }
  function element(tag, label) {
    const node = document.createElement(tag);
    node.textContent = label;
    return node;
  }
  function button(label, click) {
    const b = element('button', label);
    b.type = 'button';
    b.onclick = click;
    return b;
  }
  function statusControl(card, row, closed) {
    const action = button(closed ? 'Buka kembali' : 'Tutup sesi', () => {
      const cancel = button('Batal', render);
      const confirm = button(closed ? 'Ya, buka sesi' : 'Ya, tutup sesi', async () => {
        if (busy || !(row.qa ? d1.isSimulation(row.id) : d1.isNative(row.id))) return;
        busy = tests.disabled = true;
        refreshButton.disabled = confirm.disabled = cancel.disabled = true;
        const status = closed ? 'open' : 'closed';
        msg.textContent = 'Memeriksa status D1…';
        try {
          await api((row.qa ? d1.simulation : d1.production) + '?id=' + row.id, {action:'status', status});
          await load();
          if (!data.list.some(s => s.id === row.id && s.status === status))
            throw Error('Status belum terkonfirmasi. Muat ulang daftar.');
          msg.textContent = row.title + (closed ? ' dibuka kembali.' : ' ditutup.');
        } catch (err) {
          data = null;
          msg.textContent = 'Perubahan belum terkonfirmasi. Muat ulang untuk memeriksa status.';
        } finally {
          busy = refreshButton.disabled = false;
          render();
        }
      });
      action.replaceWith(confirm, cancel);
    });
    card.append(action);
  }
  async function load() {
    revision++;
    history = historyPending = null;
    const [primary, qa] = await Promise.all([api(d1.production), tests.checked ? api(d1.simulation).catch(() => null) : null]);
    if (!Array.isArray(primary.list)) throw Error('Daftar sesi D1 belum tersedia.');
    const list = primary.list.filter(s => d1.isNative(s.id)).map(s => ({...s,qa:false}));
    if (Array.isArray(qa?.list)) {
      for (const s of qa.list) if (d1.isSimulation(s.id)) list.push({...s,qa:true});
    }
    data = {list, director:primary.director, qaDirector:qa?.director, qaUnavailable:tests.checked && !Array.isArray(qa?.list)};
  }
  // The list endpoint can omit migrated sessions. Read the authorized reports
  // only when history is opened, retaining only aggregate counts on this page.
  async function loadHistory(version) {
    const result = [];
    for (let i = 0; i < d1.migrated.length; i += 2) {
      if (version !== revision) return;
      const batch = await Promise.all(d1.migrated.slice(i,i+2).map(async id => {
        try {
          const r = await api(d1.production + '?id=' + id + '&report=1');
          if (!r.ok || r.session?.sessionId !== id || !Array.isArray(r.rows?.pre) ||
              !Array.isArray(r.rows?.post)) throw Error('Laporan D1 tidak valid.');
          return {id, title:r.session.title || id, activity_date:r.session.activityDate,
            status:r.session.status === 'closed' ? 'closed' : 'archived', target:r.session.targetParticipants,
            pre:r.rows.pre.length, post:r.rows.post.length};
        } catch (_) { return {id, unavailable:true}; }
      }));
      result.push(...batch);
    }
    if (version === revision) { history = result; render(); }
  }
  function render() {
    tests.disabled = busy;
    list.replaceChildren();
    el('session-stats').hidden = true;
    el('session-export').disabled = true;
    el('history-import').hidden = !data?.director;
    if (!data) { meta.textContent = busy ? 'Memuat daftar D1…' : 'Daftar D1 belum tersedia.'; return; }
    const closed = mode === 'closed';
    const rows = data.list.filter(s => (tests.checked || !isTest(s)) && (closed ? d1.closed(s) : s.status === 'open'));
    if (closed && !history) {
      meta.textContent = 'Memeriksa enam laporan historis di D1…';
      historyPending ||= loadHistory(revision);
      return;
    }
    if (closed) rows.push(...history);
    rows.sort((a,b) => Number(isTest(a)) - Number(isTest(b)) ||
      String(b.activity_date || '').localeCompare(String(a.activity_date || '')));
    const real = rows.filter(s => !isTest(s) && !s.unavailable);
    const failed = rows.filter(s => s.unavailable).length;
    const sum = field => real.reduce((n,s) => n + (Number(s[field]) || 0), 0);
    const stats = [real.length, sum('target'), sum('pre'), sum('post')];
    ['sessions','target','pre','post'].forEach((key,i) => {
      el('prepost-stat-' + key).textContent = stats[i].toLocaleString('id-ID');
    });
    el('session-count-label').textContent = closed ? 'Sesi selesai' : 'Sesi aktif';
    el('session-stats').hidden = false;
    meta.textContent = [failed ? 'Data parsial. ' + failed + ' laporan belum terbaca. Tekan Perbarui.' : 'D1 · ' + (closed ? 'Riwayat pelatihan' : 'Sesi aktif'),
      rows.some(isTest) ? 'Sesi uji tidak dihitung' : '', data.qaUnavailable ? 'Simulasi tidak tersedia' : ''].filter(Boolean).join(' · ');
    el('session-export').disabled = !!failed || !real.length;
    el('session-export').onclick = () => d1.download('Ringkasan-D1-' + mode,
      [['ID sesi','Tanggal','Pelatihan','Status','Target','Pre-test','Post-test'],
        ...real.map(s => [s.id,s.activity_date,s.title,s.status,s.target,s.pre,s.post])]);
    if (!rows.length) {
      const empty = element('div','');
      empty.className = 'empty';
      empty.append(element('strong',closed ? 'Belum ada riwayat pelatihan' : 'Belum ada sesi aktif'));
      if (!closed) {
        const create = element('a','Buat sesi baru');
        create.className = 'action primary';
        create.href = 'training-d1.html';
        empty.append(element('p','Buat sesi untuk membagikan tautan dan QR tes kepada peserta.'), create);
      }
      list.append(empty);
    }
    for (const row of rows) {
      const card = document.createElement('article');
      const link = element('a',(row.qa ? '[Simulasi] ' : '') + (row.title || row.id));
      link.href = reportUrl(row.id);
      card.append(link);
      if (row.unavailable) {
        card.append(element('p','Laporan D1 belum terbaca.'));
      } else {
        card.append(element('p',[row.activity_date,'Target ' + (row.target ?? '—'),
          'Pre-test ' + row.pre,'Post-test ' + row.post].filter(Boolean).join(' · ')));
        if (!closed) {
          const share = element('a','Buka laporan dan QR');
          share.href = link.href;
          share.className = 'action primary';
          card.append(share);
        }
        if (isTest(row)) card.append(element('small','Di luar rekap program'));
        if (d1.isHistory(row.id)) card.append(element('small','Arsip D1 · Hanya baca'));
        else if (row.qa ? data.qaDirector : data.director) statusControl(card,row,closed);
      }
      list.append(card);
    }
  }
  async function refresh() {
    if (busy) return;
    busy = refreshButton.disabled = true;
    data = null;
    msg.textContent = '';
    render();
    try { await load(); }
    catch (err) { msg.textContent = err.message; }
    finally { busy = refreshButton.disabled = false; render(); }
  }
  nav.onclick = e => {
    const selected = e.target.closest('[data-group]');
    if (!selected || busy || selected.dataset.group === mode) return;
    mode = selected.dataset.group;
    nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === selected)));
    msg.textContent = '';
    render();
  };
  tests.checked = false;
  tests.onchange = refresh;
  refreshButton.onclick = refresh;
  refresh();
})();
