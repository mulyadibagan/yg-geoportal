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
    const response = await fetch('data/social-forestry-intervention-yg.geojson');
    if (!response.ok) throw new Error('Data pendampingan tidak tersedia');
    const data = await response.json();
    const active = new Map();
    for (const { properties: area } of data.features) {
      const id = area.NO_IUPHKM || area.PROFILE_KEY || area.YG_PS_ID;
      if (area.Status_Program === 'Aktif' && id) active.set(id, area);
    }
    const areas = [...active.values()].sort((a, b) =>
      a.NAMA_KAB.localeCompare(b.NAMA_KAB, 'id') || a.NAMA_HKM.localeCompare(b.NAMA_HKM, 'id'));
    const knownAreas = areas.filter(area => Number(area.L_IUPHKM) > 0);
    const hectares = knownAreas.reduce((sum, area) => sum + Number(area.L_IUPHKM), 0);
    const areaLabel = knownAreas.length ? number.format(hectares) + ' ha' : 'Belum tercatat';
    total.textContent = knownAreas.length
      ? areaLabel + ' luas tercatat · ' + areas.length + ' wilayah aktif'
      : areas.length + ' wilayah aktif · luas belum tercatat';
    if (!rows) return;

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
      metadata.append(element('dt', 'Luas wilayah tercatat'), element('dd', label));
      if (area.NO_IUPHKM) metadata.append(element('dt', 'Nomor SK'), element('dd', area.NO_IUPHKM));
      card.append(
        element('h3', area.NAMA_HKM),
        element('p', [area.Ket, location].filter(Boolean).join(' · '), 'ps-area-location'),
        element('p', area.Intervensi_YG || 'Kegiatan belum tercatat.'),
        metadata
      );
      rows.append(card);
    }
  } catch {
    total.textContent = 'Data cakupan belum dapat dimuat.';
  }
})();
