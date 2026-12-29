/* Statistics use only geometry already available to this map session. */
window.YGLayoutStats = function (active, defs, scope) {
  const panel = document.getElementById('map-stats');
  const report = document.getElementById('area-report');
  panel.replaceChildren();
  report.replaceChildren();
  const villages = scope.features || [scope];
  const fmt = n => n.toLocaleString('id-ID',{maximumFractionDigits:2});
  function line(k,v) {
    const row=document.createElement('div'), value=document.createElement('b');
    value.textContent=v;
    row.append(k,value);
    panel.append(row);
  }
  line('Desa terpilih', villages.length);
  const districts=new Set(villages.map(f=>[f.properties.WADMKK,f.properties.WADMKC].join('|')));
  if(villages.every(f=>f.properties.WADMKC)) line('Kecamatan',districts.size);
  const ids=Object.keys(active).filter(id=>id!=='village');
  if(!window.turf){line('Analisis spasial','Belum tersedia');return}
  const bounds=villages.map(v=>turf.bbox(v));
  const names=villages.map(v=>v.properties.WADMKD||v.properties.Desa||v.properties.NAMOBJ);
  for(const id of ids){
    const d=defs[id], result=names.map(()=>({parts:[],points:0,invalid:false}));
    const counts=new Set();
    let polygons=false,points=false,failed=false;
    for(const l of active[id].getLayers()){
      const f=l.feature;
      if(!f?.geometry)continue;
      const type=f.geometry.type;
      if(!['Point','Polygon','MultiPolygon'].includes(type)){failed=true;continue}
      const b=turf.bbox(f);
      villages.forEach((v,i)=>{
        const a=bounds[i],r=result[i];
        if(type==='Point')points=true;else polygons=true;
        if(a[2]<b[0]||a[0]>b[2]||a[3]<b[1]||a[1]>b[3])return;
        try{
          if(type==='Point'){
            if(turf.booleanPointInPolygon(f,v)){r.points++;counts.add(l)}
          }else{
            const part=turf.intersect(turf.featureCollection([v,f]));
            if(part)r.parts.push(part);
          }
        }catch(e){r.invalid=true;failed=true}
      });
    }
    for(const r of result){
      try{
        const shape=r.parts.length>1?turf.union(turf.featureCollection(r.parts)):r.parts[0];
        r.ha=shape?turf.area(shape)/10000:0;
      }catch(e){r.invalid=true;failed=true}
    }
    const name=d.label.replace(/ · internal staf| \(\d+\)$/g,'');
    const detail=document.createElement('details'), summary=document.createElement('summary');
    summary.textContent=name+' • hasil per desa';
    detail.append(summary);
    const metrics=(ha,n)=>[polygons?fmt(ha)+' ha':'',points?n+' titik':''].filter(Boolean).join(' · ');
    const total=metrics(result.reduce((s,r)=>s+(r.ha||0),0),counts.size);
    result.forEach((r,i)=>{
      const item=document.createElement('div');
      item.textContent=names[i]+' — '+(r.invalid?'Gagal dihitung':metrics(r.ha,r.points)||'Tidak ada fitur');
      detail.append(item);
    });
    report.append(detail);
    if(id===ids.at(-1)){
      line(name,failed?'Periksa geometri':total||'Tidak ada fitur');
      if(!failed&&points){
        const top=result.map((r,i)=>[names[i],r.points]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
        top.slice(0,3).forEach(([n,k])=>line(n,k+' titik'));
      }
      if(polygons)line('Luas indikatif','Geodesik Turf');
    }
  }
};
