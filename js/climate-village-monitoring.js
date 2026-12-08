(function () {
  const panel = document.querySelector('.climate-village-detail');
  if (!panel) return;
  const status = document.getElementById('climate-village-status');
  const rows = document.getElementById('climate-village-rows');
  const areaFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const key = (...parts) => parts.map(value => String(value || '').trim().toLowerCase()).join('|');

  async function json(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Data pemantauan belum tersedia');
    return response.json();
  }

  async function render() {
    const [boundaries, manifest, fire] = await Promise.all([
      json('data/desa_intervensi.geojson'),
      json('data/administrative-village-analytics/manifest.json'),
      json('data/fire-monthly/profile-annual.json')
    ]);
    const lossYear = manifest.method.lossDataThroughYear;
    const firePeriod = fire.years.at(-1);
    const fireRange = [firePeriod.start, firePeriod.end]
      .map(value => dateFormat.format(new Date(value + 'T00:00:00Z'))).join(' – ');
    const villages = new Map();
    for (const { properties: village } of boundaries.features) {
      const villageKey = key(village.WADMKD, village.WADMKC, village.WADMKK);
      const alias = key(village.Intervention_Source_Name, village.WADMKC, village.WADMKK);
      const forestKey = [villageKey, alias].find(value => Object.hasOwn(manifest.index, value));
      villages.set(villageKey, { village, villageKey, alias, forestKey });
    }
    const shards = [...new Set([...villages.values()]
      .map(village => manifest.index[village.forestKey]).filter(value => value != null))];
    const records = Object.assign({}, ...await Promise.all(shards.map(shard =>
      json('data/administrative-village-analytics/' + shard + '.json?v=' + encodeURIComponent(manifest.generatedAt))
    )));
    document.getElementById('climate-village-loss-label').textContent = 'Kehilangan tutupan pohon ' + lossYear;
    document.getElementById('climate-village-fire-label').textContent = 'Hotspot · ' + fireRange;

    let known = 0;
    let lossTotal = 0;
    let hotspotTotal = 0;
    let villagesWithHotspots = 0;
    for (const { village, villageKey, alias, forestKey } of villages.values()) {
      const loss = records[forestKey]?.annualLossHa?.[lossYear];
      const hotspots = (fire.villages[villageKey] || fire.villages[alias])?.[firePeriod.year]?.hotspots;
      if (Number.isFinite(loss)) {
        known++;
        lossTotal += loss;
      }
      if (hotspots > 0) {
        villagesWithHotspots++;
        hotspotTotal += hotspots;
      }
      const row = rows.insertRow();
      const header = document.createElement('th');
      header.scope = 'row';
      const link = document.createElement('a');
      link.href = 'village-profile.html?' + new URLSearchParams({ key: villageKey });
      link.textContent = village.WADMKD + ' · ' + village.WADMKK;
      header.append(link);
      row.append(header);
      row.insertCell().textContent = Number.isFinite(loss) ? areaFormat.format(loss) + ' ha' : 'Belum tersedia';
      row.insertCell().textContent = Number.isFinite(hotspots) ? areaFormat.format(hotspots) : 'Tidak tercatat';
    }
    status.textContent = areaFormat.format(lossTotal) + ' ha kehilangan tutupan pohon pada ' + lossYear +
      ' (' + known + '/' + villages.size + ' desa memiliki data). ' + hotspotTotal +
      ' hotspot tercatat di ' + villagesWithHotspots + ' desa pada ' + fireRange + '.';
    rows.closest('.climate-village-table').hidden = false;
  }

  panel.addEventListener('toggle', async function () {
    if (!panel.open || panel.dataset.loaded) return;
    panel.dataset.loaded = 'true';
    status.textContent = 'Memuat data pemantauan…';
    try {
      await render();
    } catch {
      rows.replaceChildren();
      delete panel.dataset.loaded;
      status.textContent = 'Data belum dapat dimuat. Tutup dan buka kembali untuk mencoba lagi.';
    }
  });
})();
