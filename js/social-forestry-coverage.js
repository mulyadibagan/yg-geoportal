(async function () {
  const total = document.querySelector('[data-ps-coverage-total]');
  if (!total) return;
  const rows = document.querySelector('[data-ps-coverage-rows]');
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

  try {
    const response = await fetch('data/social-forestry-intervention-yg.geojson');
    if (!response.ok) throw new Error('Data pendampingan tidak tersedia');
    const data = await response.json();
    const active = new Map();
    for (const { properties: area } of data.features) {
      const id = area.NO_IUPHKM || area.PROFILE_KEY || area.YG_PS_ID;
      if (area.Status_Program === 'Aktif' && id) active.set(id, area);
    }
    const areas = [...active.values()];
    const knownAreas = areas.filter(area => Number(area.L_IUPHKM) > 0);
    const hectares = knownAreas.reduce((sum, area) => sum + Number(area.L_IUPHKM), 0);
    total.textContent = knownAreas.length
      ? number.format(hectares) + ' ha luas SK tercatat · ' + areas.length + ' wilayah aktif'
      : areas.length + ' wilayah aktif · luas SK belum tercatat';
    if (!rows) return;
    for (const area of areas) {
      const row = rows.insertRow();
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = area.NAMA_HKM;
      row.append(name);
      row.insertCell().textContent = area.NAMA_KAB;
      row.insertCell().textContent = Number(area.L_IUPHKM) > 0
        ? number.format(Number(area.L_IUPHKM)) + ' ha'
        : 'Belum tercatat';
      row.insertCell().textContent = 'Belum direkap';
    }
  } catch {
    total.textContent = 'Data cakupan belum dapat dimuat.';
  }
})();
