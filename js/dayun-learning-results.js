(function () {
  'use strict';
 if (!window.YG_AUTH?.readStoredSession()?.token) return;
  var host = document.querySelector('[data-dayun-learning-session]');
  if (!host) return;
  var sessionId = host.getAttribute('data-dayun-learning-session');
  var endpoint = 'https://webgis-api.yayasangambut.org/api/prepost/archive-summary?sessionId=' + encodeURIComponent(sessionId);
  function render(summary) {
    if (!summary) return false;
    var pre = summary.preRespondents, post = summary.postRespondents;
    var preAvg = summary.preAvgPercent, postAvg = summary.postAvgPercent;
    if (![pre, post].every(function (n) { return Number.isSafeInteger(n) && n >= 0; }) ||
        ![preAvg, postAvg].every(function (n) { return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100; })) return false;
    var nf = new Intl.NumberFormat(window.YG_I18N && window.YG_I18N.language === 'en' ? 'en-US' : 'id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    function set(key, value) { var node = host.querySelector('[data-learning="' + key + '"]'); if (node) node.replaceChildren(document.createTextNode(value)); }
    set('pre-count', pre.toLocaleString('id-ID') + ' orang');
    set('post-count', post.toLocaleString('id-ID') + ' orang');
    set('pre-average', pre ? nf.format(preAvg) + '%' : 'Belum tersedia');
    set('post-average', post ? nf.format(postAvg) + '%' : 'Belum tersedia');
    var difference = postAvg - preAvg;
    set('gain', !pre || !post ? 'Perbandingan menunggu hasil kedua tahap.' : difference === 0 ? 'Rata-rata kedua tahap sama.' :
      'Rata-rata post-test ' + (difference > 0 ? 'lebih tinggi ' : 'lebih rendah ') + nf.format(Math.abs(difference)) + ' poin persentase.');
    set('source', 'Terhubung dengan ringkasan hasil sesi evaluasi.');
    if (window.YG_I18N) window.YG_I18N.translateElement(host);
    return true;
  }
  var latestSummary = null;
  window.addEventListener('yg:languagechange', function () { if (latestSummary) render(latestSummary); });
  var options = { credentials: 'omit', cache: 'no-store' };
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) options.signal = AbortSignal.timeout(10000);
  fetch(endpoint, options).then(function (response) {
    if (!response.ok) throw new Error('Summary unavailable');
    return response.json();
  }).then(function (data) {
    if (data && data.ok === true) { latestSummary = data.summary; render(latestSummary); }
  }).catch(function () { /* Retain the checked aggregate when the summary service is unavailable. */ });
})();
