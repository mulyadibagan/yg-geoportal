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

  async function load(open) {
    if (!open) return;
    const session = window.YG_AUTH?.readStoredSession();
    if (!session) {
      status.textContent = 'Masuk dengan akun staf YG untuk melihat rincian.';
      return;
    }

    status.textContent = 'Memuat rancangan kegiatan dan anggaran…';
    try {
      const response = await fetch('https://webgis-api.yayasangambut.org/api/staff/dayun-workplan', {
        headers: { Authorization: 'Bearer ' + session.token },
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      if ([401, 403].includes(response.status)) {
        status.textContent = 'Sesi staf tidak berlaku. Silakan masuk kembali.';
        return;
      }
      if (!response.ok) throw new Error('Workplan unavailable');

      const data = await response.json();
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
