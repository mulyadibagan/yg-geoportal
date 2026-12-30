(function () {
  'use strict';
  const migrated = Object.freeze([
    'SESS-20261227-004526-901', 'SESS-20261129-151604-954',
    'SESS-20261113-220555-969', 'SESS-20261017-021844-243',
    'SESS-20260827-135540-314', 'SESS-20260725-100054-986'
  ]);
  const production = 'https://yg-prepost-prod.yg-webgis-public-data-worker.workers.dev/v1/training';
  const simulation = 'https://yg-prepost-qa.yg-webgis-public-data-worker.workers.dev/qa/training';
  const isNative = id => /^D1P-[a-f0-9-]{36}$/.test(id);
  const isSimulation = id => /^QA3-[a-f0-9-]{36}$/.test(id);
  const isTrial = id => id === 'D1P-315c0e5c-7510-43f2-8639-57d4da01cb77';
  const isHistory = id => migrated.includes(id);
  const closed = session => isHistory(session.sessionId || session.id) ||
    /^(closed|archived)$/i.test(session.status || session.sessionStatus);
  function download(name, rows) {
    function cell(value) {
      let s = String(value ?? '').replace(/[\r\n\t]/g, ' ');
      if (typeof value === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    const csv = '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    link.download = name + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  // A shared address or a missing score is not a reliable match.
  function cleanCode(value) {
    const raw = String(value || '').trim();
    return /^[A-HJ-NP-Z2-9]{5}[- ]?[A-HJ-NP-Z2-9]{5}$/i.test(raw)
      ? raw.toUpperCase().replace(/[- ]/g,'') : '';
  }
  function newCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(10)), n => alphabet[n % 32]).join('');
  }
  function pairs(rows, allowCodes = false) {
    function index(phase) {
      const byEmail = new Map();
      for (const row of rows[phase]) {
        const email = String(row.participantEmail || '').trim().toLowerCase();
        const code = allowCodes && !email && cleanCode(row.participantCode);
        if (code || (allowCodes && !email && /^[a-f0-9-]{36}$/.test(row.pairRef))) {
          const key = code ? 'code:' + code : 'ref:' + row.pairRef;
          byEmail.set(key, byEmail.has(key) ? null : row);
          continue;
        }
        if (!/^[^@\s*]+@[^@\s*]+\.[^@\s*]+$/.test(email)) continue;
        byEmail.set(email, byEmail.has(email) ? null : row);
      }
      return byEmail;
    }
    function valid(row) {
      return row && row.hasScore !== false &&
        /^(?:\d+\.?\d*|\.\d+)$/.test(String(row.scorePercent).trim()) &&
        Number(row.scorePercent) <= 100;
    }
    const pre = index('pre'), post = index('post');
    const delta = new Map();
    let before = 0, after = 0, up = 0, down = 0;
    for (const [key, r] of post) {
      const p = pre.get(key);
      if (!valid(r) || !valid(p)) continue;
      const diff = Number((r.scorePercent - p.scorePercent).toFixed(6));
      delta.set(r, diff);
      before += Number(p.scorePercent);
      after += Number(r.scorePercent);
      if (diff > 0) up++;
      if (diff < 0) down++;
    }
    const n = delta.size;
    return {n, delta, up, down, same:n-up-down, pre:n ? before/n : null,
      post:n ? after/n : null, gain:n ? (after-before)/n : null};
  }
  window.YGLiveD1 = Object.freeze({production, simulation, migrated, isHistory, isTrial,
    isNative, isSimulation, closed, download, pairs, cleanCode, newCode});
})();
