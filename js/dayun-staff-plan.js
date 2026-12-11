(() => {
  'use strict';

  const panel = document.getElementById('dayun-staff-plan');
  if (!panel) return;

  const status = document.getElementById('dayun-staff-plan-status');
  const activities = document.getElementById('dayun-staff-activities');
  const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

  function renderActivity(activity) {
    const detail = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = [activity.code, activity.title].filter(Boolean).join(' · ');
    detail.append(title);

    for (const [label, value] of [
      ['Ruang lingkup PKS', activity.description],
      ['Kondisi awal', activity.baseline],
      ['Jadwal pelaksanaan WebGIS', activity.schedule],
      ['Sumber verifikasi', activity.evidence],
      ['Target atau luaran', activity.output],
      ['Rujukan PKS', activity.proposalReference],
      ['Kode paket anggaran', activity.budgetGroup],
    ]) {
      if (!value) continue;
      const paragraph = document.createElement('p');
      paragraph.textContent = label + ' — ' + value;
      detail.append(paragraph);
    }

    return detail;
  }

  function renderBudget(group) {
    const detail = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = [group.code, group.title, rupiah.format(group.budgetTotal)].join(' · ');
    detail.append(title);
    if (group.budgetLines.length) {
      const items = document.createElement('ul');
      for (const line of group.budgetLines) {
        const item = document.createElement('li');
        item.textContent = [line.label, line.quantity, Number.isFinite(line.unitCost) ? rupiah.format(line.unitCost) + ' per satuan' : null, Number.isFinite(line.amount) ? rupiah.format(line.amount) : null].filter(value => value != null).join(' · ');
        items.append(item);
      }
      detail.append(items);
    }
    return detail;
  }

  async function readWorkplan(session) {
    const response = await fetch('https://webgis-api.yayasangambut.org/api/staff/dayun-workplan', {
      headers: { Authorization: 'Bearer ' + session.token },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if ([401, 403].includes(response.status)) return null;
    if (!response.ok) throw new Error('Workplan unavailable');
    return response.json();
  }

  const timeline = document.getElementById('dayun-timeline');
  const card = document.createElement('dialog');
  card.className = 'dy-activity-card';
  card.setAttribute('aria-labelledby', 'dayun-activity-title');
  card.innerHTML = '<form method="dialog"><button class="dy-btn ghost" type="submit">Tutup</button></form>' +
    '<h2 id="dayun-activity-title"></h2><p class="dy-activity-target"></p><p class="dy-activity-schedule"></p><div class="dy-activity-content"></div>';
  document.body.append(card);

  const cardTitle = card.querySelector('h2');
  const cardTarget = card.querySelector('.dy-activity-target');
  const cardContent = card.querySelector('.dy-activity-content');
  let requestNumber = 0;

  card.addEventListener('close', () => {
    if (card.open) return;
    requestNumber++;
    cardContent.replaceChildren();
  });

  async function openActivity(button) {
    const code = button.dataset.dayunActivity;
    const request = ++requestNumber;
    cardTitle.textContent = code + ' · ' + button.querySelector('span').textContent;
    cardTarget.textContent = button.querySelector('small')?.textContent || '';
    cardTarget.hidden = !cardTarget.textContent;
    card.querySelector('.dy-activity-schedule').textContent = 'Jadwal WebGIS · ' + button.dataset.dayunSchedule;
    cardContent.replaceChildren();
    if (!card.open) card.showModal();

    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    cardContent.append(message);
    function showLogin(text) {
      message.textContent = text;
      const login = document.createElement('a');
      login.href = 'staff-login.html?return=' + encodeURIComponent('dayun.html#dayun-activity-' + code);
      login.className = 'dy-btn ghost';
      login.textContent = 'Masuk sebagai staf WebGIS';
      cardContent.append(login);
    }

    const session = window.YG_AUTH?.readStoredSession();
    if (!session) {
      showLogin('Masuk dengan akun staf YG untuk melihat rincian proposal dan anggaran.');
      return;
    }

    message.textContent = 'Memuat rincian proposal dan anggaran…';
    try {
      const data = await readWorkplan(session);
      if (!card.open || request !== requestNumber) return;
      if (!data || window.YG_AUTH?.readStoredSession()?.token !== session.token) {
        showLogin('Sesi staf tidak berlaku. Silakan masuk kembali.');
        return;
      }

      if (data.schema !== 'dayun-pks-launch') {
        message.textContent = 'Data kartu sesuai PKS sedang diperbarui.';
        return;
      }

      const activity = data.activities.find(item => item.code === code);
      if (!activity) {
        message.textContent = 'Kegiatan ini belum tersedia pada data PKS.';
        return;
      }

      message.textContent = data.sourceLabel;
      const activityDetail = renderActivity({...activity, schedule: null});
      activityDetail.open = true;
      cardContent.append(activityDetail);
      const group = data.budgetGroups.find(item => item.code === activity.budgetGroup);
      const packageCode = activity.code.slice(0, activity.code.lastIndexOf('.'));
      const estimates = data.proposalBudgetGroups || [];
      const proposal = estimates.find(item => item.code === activity.code) || estimates.find(item => item.code === packageCode);
      const scheduledMonths = activity.months || [];
      const totalForMonth = (budget, month) => (budget?.budgetLines || [])
        .reduce((sum, line) => sum + (line.monthly[month - 1] || 0), 0);
      const termMonths = scheduledMonths.filter(month =>
        activity.budgetMonths?.includes(month) && totalForMonth(group, month) > 0);
      const uncoveredMonths = scheduledMonths.filter(month => !termMonths.includes(month));
      const sharedTerm = data.budgetGroups.find(item => item.code === packageCode);
      const sharedTermMonths = new Set(data.activities
        .filter(item => item.code !== code && item.budgetGroup === packageCode)
        .flatMap(item => (item.budgetMonths || []).filter(month => item.months?.includes(month))));
      // An identical line funded under another activity in the package is not a separate estimate.
      const estimate = proposal?.code === packageCode && sharedTerm ? {
        ...proposal,
        budgetLines: proposal.budgetLines.map(line => ({
          ...line,
          monthly: line.monthly.map((amount, index) =>
            amount > 0 && sharedTermMonths.has(index + 1) && sharedTerm.budgetLines.some(
              termLine => termLine.label === line.label && termLine.monthly[index] === amount
            ) ? 0 : amount),
        })),
      } : proposal;
      const estimateMonths = uncoveredMonths.filter(month => totalForMonth(estimate, month) > 0);
      const unpricedMonths = uncoveredMonths.filter(month => !estimateMonths.includes(month));
      const monthFormatter = new Intl.DateTimeFormat('id-ID', {month:'short',year:'numeric',timeZone:'UTC'});
      const formatMonth = month => monthFormatter.format(new Date(Date.UTC(2026, 8 + month, 1)));

      function showBudget(budget, months, label, source) {
        if (!budget || !months.length) return false;
        const lines = budget.budgetLines.map(line => ({
          ...line,
          amount: months.reduce((sum, month) => sum + (line.monthly[month - 1] || 0), 0),
        })).filter(line => line.amount > 0);
        if (!lines.length) return false;
        const period = months.map(formatMonth).join(', ');
        const budgetDetail = renderBudget({
          ...budget, code: label, title: budget.code + ' · ' + period,
          budgetLines: lines, budgetTotal: lines.reduce((sum, line) => sum + line.amount, 0),
        });
        budgetDetail.open = true;
        if (months.length > 1) {
          const monthlySummary = document.createElement('p');
          monthlySummary.textContent = months.map(month =>
            formatMonth(month) + ' · ' + rupiah.format(totalForMonth(budget, month))).join(' | ');
          budgetDetail.querySelector('summary').after(monthlySummary);
        }
        const note = document.createElement('p');
        note.textContent = 'Nilai mengikuti paket dan bulan sumber. Satu paket dapat mencakup beberapa aktivitas.';
        budgetDetail.append(note);
        if (source) addSource(budgetDetail, source);
        cardContent.append(budgetDetail);
        return true;
      }

      function addSource(container, source) {
        const link = document.createElement('a');
        link.textContent = source.title;
        link.href = source.url;
        container.append(link);
      }

      showBudget(group, termMonths, 'Anggaran termin · diajukan', data.termBudgetSource);
      showBudget(estimate, estimateMonths, estimate?.code === '4.1'
        ? 'Estimasi proposal · menunggu termin · jasa GIS/WebGIS'
        : 'Estimasi proposal · menunggu termin', data.proposalBudgetSource);
      if (unpricedMonths.length || !scheduledMonths.length) {
        const note = document.createElement('p');
        note.textContent = unpricedMonths.length
          ? unpricedMonths.map(formatMonth).join(', ') + ' · Menunggu termin. Belum ada estimasi RAB proposal yang dapat dipadankan ke kegiatan ini.'
          : 'Rincian anggaran yang bisa dipadankan belum tersedia untuk kegiatan ini.';
        cardContent.append(note);
      }

      const actual = data.actuals?.[code];
      if (actual || activity.hasProgress) {
        const heading = document.createElement('h3');
        heading.textContent = 'Realisasi anggaran';
        const note = document.createElement('p');
        note.textContent = actual
          ? rupiah.format(actual.amount) + ' · ' + (actual.status || 'Klaim diajukan') + ' · Paket ' + actual.group +
            (actual.shared ? '. Subtotal paket bersama, tanpa pembagian per aktivitas pada klaim.' : '.')
          : 'Bukti realisasi biaya belum terverifikasi.';
        cardContent.append(heading, note);
        const actualSource = actual?.source || data.actualSource;
        if (actual && actualSource) addSource(cardContent, actualSource);
      }
    } catch {
      if (card.open && request === requestNumber) message.textContent = 'Rincian belum dapat dimuat. Tutup dan buka kembali kartu untuk mencoba lagi.';
    }
  }

  timeline.addEventListener('click', event => {
    const button = event.target.closest('button[data-dayun-activity]');
    if (button) openActivity(button);
  });

  const returnCode = location.hash.match(/^#dayun-activity-(\d+\.\d+\.\d+)$/)?.[1];
  if (returnCode) {
    const reopen = () => {
      const button = timeline.querySelector('[data-dayun-activity="' + returnCode + '"]');
      if (!button) return false;
      button.scrollIntoView({ block: 'center' });
      button.focus({ preventScroll: true });
      openActivity(button);
      return true;
    };
    if (!reopen()) {
      const observer = new MutationObserver(() => { if (reopen()) observer.disconnect(); });
      observer.observe(timeline, { childList: true });
    }
  }

  async function load(open) {
    if (!open) return;
    const session = window.YG_AUTH?.readStoredSession();
    if (!session) {
      status.textContent = 'Masuk dengan akun staf YG untuk melihat rincian.';
      return;
    }

    status.textContent = 'Memuat rancangan kegiatan dan anggaran…';
    try {
      const data = await readWorkplan(session);
      if (!data) {
        status.textContent = 'Sesi staf tidak berlaku. Silakan masuk kembali.';
        return;
      }
      if (data.schema !== 'dayun-pks-launch') {
        status.textContent = 'Data sesuai PKS sedang diperbarui.';
        return;
      }
      if (panel.open && window.YG_AUTH?.readStoredSession()?.token === session.token) {
        const activityHeading = document.createElement('h3');
        activityHeading.textContent = 'Rancangan kegiatan · ' + data.period;
        const source = document.createElement('p');
        source.textContent = data.sourceLabel;
        const budgetHeading = document.createElement('h3');
        budgetHeading.textContent = 'Pengajuan operasional Okt–Des 2026 · ' + rupiah.format(data.programmeTotal);
        const note = document.createElement('p');
        note.textContent = 'Jasa pendampingan PKS sebesar ' + rupiah.format(data.contractFee) + ' di luar pengajuan operasional ini.';
        activities.replaceChildren(activityHeading, source, ...data.activities.map(renderActivity), budgetHeading, note, ...data.budgetGroups.map(renderBudget));
        status.textContent = data.activities.length ? '' : 'Rincian kegiatan belum tersedia.';
      }
    } catch {
      status.textContent = 'Rincian belum dapat dimuat. Tutup dan buka kembali panel untuk mencoba lagi.';
    }
  }

  panel.addEventListener('toggle', () => {
    if (!panel.open) activities.replaceChildren();
    load(panel.open);
  });
  if (location.hash === '#dayun-staff-plan') panel.open = true;
})();
