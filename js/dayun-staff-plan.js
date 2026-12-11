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
      ['Indikator', activity.description],
      ['Kondisi awal', activity.baseline],
      ['Jadwal dalam LFA', activity.schedule],
      ['Sumber verifikasi', activity.evidence],
      ['Target atau luaran', activity.output],
      ['Rujukan proposal', activity.proposalReference],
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

  const relatedLfaCodes = {
    '1.1.1': ['1.1'], '1.1.2': ['1.1'],
    '1.2.1': ['1.1'], '1.2.3': ['1.4', '3.2'],
    '1.2.4': ['3.1', '4.1'], '1.2.5': ['3.1', '3.3', '4.1'],
    '1.3.1': ['1.3'],
    '2.1.1': ['2.1'], '2.1.2': ['2.1'], '2.2.1': ['2.1', '2.3'],
    '3.1.1': ['3.1', '3.3'], '3.1.2': ['3.1'],
    '3.2.1': ['3.1'], '3.2.2': ['3.1'], '3.3.1': ['3.2'],
    '3.3.2': ['3.3'], '3.3.3': ['3.4'], '3.4.1': ['3.5'], '3.4.2': ['3.5'],
    '4.1.1': ['Pendukung O2'], '4.2.1': ['4.2'], '4.2.2': ['4.2'], '4.3.1': ['4.5'],
  };

  const timeline = document.getElementById('dayun-timeline');
  const card = document.createElement('dialog');
  card.className = 'dy-activity-card';
  card.setAttribute('aria-labelledby', 'dayun-activity-title');
  card.innerHTML = '<form method="dialog"><button class="dy-btn ghost" type="submit">Tutup</button></form>' +
    '<h2 id="dayun-activity-title"></h2><p class="dy-activity-target"></p><div class="dy-activity-content"></div>';
  document.body.append(card);

  const cardTitle = card.querySelector('h2');
  const cardTarget = card.querySelector('.dy-activity-target');
  const cardContent = card.querySelector('.dy-activity-content');
  let requestNumber = 0;

  card.addEventListener('close', () => {
    requestNumber++;
    cardContent.replaceChildren();
  });

  async function openActivity(button) {
    const code = button.dataset.dayunActivity;
    const request = ++requestNumber;
    cardTitle.textContent = code + ' · ' + button.querySelector('span').textContent;
    cardTarget.textContent = button.querySelector('small')?.textContent || '';
    cardTarget.hidden = !cardTarget.textContent;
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

      const codes = relatedLfaCodes[code] || [];
      const matches = data.activities.filter(item => codes.includes(item.code));
      const budgets = data.budgetGroups.filter(group => codes.includes(group.code));
      message.textContent = codes.length
        ? 'Rujukan terkait dari proposal dan LFA · ' + data.period + '. Angka mengikuti paket LFA dan dapat mencakup beberapa kegiatan.'
        : 'Belum ada kegiatan atau paket anggaran yang dapat dipadankan langsung dengan baris ini pada LFA.';
      for (const entry of [...matches.map(renderActivity), ...budgets.map(renderBudget)]) {
        entry.open = true;
        cardContent.append(entry);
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
      if (panel.open && window.YG_AUTH?.readStoredSession()?.token === session.token) {
        const activityHeading = document.createElement('h3');
        activityHeading.textContent = 'Rancangan kegiatan · ' + data.period;
        const source = document.createElement('p');
        source.textContent = data.sourceLabel + '. Kode dan jadwal di panel ini mengikuti lampiran email.';
        const budgetHeading = document.createElement('h3');
        budgetHeading.textContent = 'Anggaran per paket · ' + rupiah.format(data.programmeTotal);
        const note = document.createElement('p');
        note.textContent = 'Cocokkan kode kegiatan di LFA dengan kode paket anggaran di bawah ini.';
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
