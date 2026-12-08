(async function () {
  const total = document.querySelector('[data-ps-coverage-total]');
  if (!total) return;
  const rows = document.querySelector('[data-ps-coverage-rows]');
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  try {
    const villageAreasRequest = rows
      ? fetch('data/social-forestry-village-areas.json').then(response => response.ok ? response.json() : null).catch(() => null)
      : Promise.resolve(null);
    const response = await fetch('data/social-forestry-intervention-yg.geojson');
    if (!response.ok) throw new Error('Data pendampingan tidak tersedia');
    const data = await response.json();
    const groups = new Map();
    for (const { properties: area } of data.features) {
      const id = area.NO_IUPHKM || area.PROFILE_KEY || area.YG_PS_ID;
      if (!id) continue;
      const key = id.trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, new Map());
      groups.get(key).set(area.YG_PS_ID || key, area);
    }

    const areas = [...groups.values()].flatMap(group => {
      const parts = [...group.values()];
      const active = parts.filter(area => area.Status_Program === 'Aktif');
      if (!active.length) return [];
      const primary = active[0];
      const names = [...new Set(parts.map(area => area.NAMA_HKM))];
      const name = names.every(value => value.startsWith('Hutan Adat '))
        ? 'Hutan Adat ' + names.map(value => value.slice('Hutan Adat '.length)).join(' dan ')
        : names.join(' dan ');
      return [{
        ...primary,
        NAMA_HKM: name,
        L_IUPHKM: parts.reduce((sum, area) =>
          sum + (Number(area.L_IUPHKM) > 0 ? Number(area.L_IUPHKM) : 0), 0),
        Intervensi_YG: [...new Set(active.map(area => area.Intervensi_YG).filter(Boolean))].join(' ')
      }];
    }).sort((a, b) =>
      a.NAMA_KAB.localeCompare(b.NAMA_KAB, 'id') || a.NAMA_HKM.localeCompare(b.NAMA_HKM, 'id'));
    const knownAreas = areas.filter(area => Number(area.L_IUPHKM) > 0);
    const hectares = knownAreas.reduce((sum, area) => sum + Number(area.L_IUPHKM), 0);
    const areaLabel = knownAreas.length ? number.format(hectares) + ' ha' : 'Belum tercatat';
    total.textContent = knownAreas.length
      ? areaLabel + ' luas SK · ' + areas.length + ' SK pendampingan'
      : areas.length + ' SK pendampingan · luas belum tercatat';
    if (!rows) return;

    const villageData = await villageAreasRequest;
    const regencies = new Set(areas.map(area => area.NAMA_KAB).filter(Boolean));
    document.querySelector('[data-ps-hectares]').textContent = areaLabel;
    document.querySelector('[data-ps-areas]').textContent = areas.length;
    document.querySelector('[data-ps-regencies]').textContent = regencies.size;
    document.querySelector('[data-ps-coverage-stats]').hidden = false;
    total.hidden = true;

    for (const area of areas) {
      const card = element('article', '', 'ps-area-card');
      const metadata = element('dl', '', 'ps-area-meta');
      const location = [area.NAMA_DESA, area.NAMA_KEC, area.NAMA_KAB]
        .filter((value, index, values) => value && values.indexOf(value) === index).join(' · ');
      const label = Number(area.L_IUPHKM) > 0
        ? number.format(Number(area.L_IUPHKM)) + ' ha'
        : 'Belum tercatat';
      metadata.append(element('dt', 'Luas tercatat dalam SK'), element('dd', label));
      const villages = villageData?.locations?.[area.YG_PS_ID] || [];
      for (const village of villages) {
        metadata.append(
          element('dt', 'Luas Desa ' + village.name),
          element('dd', number.format(village.areaHa) + ' ha')
        );
      }
      if (area.NO_IUPHKM) metadata.append(element('dt', 'Nomor SK'), element('dd', area.NO_IUPHKM));
      card.append(
        element('h3', area.NAMA_HKM),
        element('p', [area.Ket, location].filter(Boolean).join(' · '), 'ps-area-location'),
        element('p', area.Intervensi_YG || 'Kegiatan belum tercatat.'),
        metadata
      );
      const decree = area.NO_IUPHKM || area.PROFILE_KEY;
      if (decree) {
        const mapLink = element('a', 'Lihat di peta →', 'ps-map-link');
        mapLink.href = 'webgis.html?' + new URLSearchParams({
          layer: 'social_forestry_intervention_yg',
          sk: decree
        });
        mapLink.setAttribute('aria-label', 'Lihat ' + area.NAMA_HKM + ' di peta');
        card.append(mapLink);
      }
      rows.append(card);
    }
  } catch {
    total.textContent = 'Data cakupan belum dapat dimuat.';
  }
})();
