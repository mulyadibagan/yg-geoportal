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
  const names=villages.map(v=>v.properties.WADMKD||v.properties.Desa||v.properties.NAMOBJ);
  for(const id of ids){
    const d=defs[id], layer=active[id];
    if(!layer.stats){
      const task=new Worker("js/layout-worker.js?v=20261229-worker1");
      layer.stats={pending:true,task};
      const finish=data=>{
        task.terminate();
        if(active[id]!==layer)return;
        layer.stats=data;
        window.YGLayoutStats(active,defs,scope);
      };
      task.onmessage=e=>finish(e.data);
      task.onerror=()=>finish({error:true});
      task.postMessage({villages,features:layer.getLayers().map(l=>l.feature)});
    }
    if(layer.stats.pending||layer.stats.error){
      line(d.label,layer.stats.error?'Gagal menghitung':'Menghitung…');
      continue;
    }
    const {result,polygons,points,failed,count}=layer.stats;
    const name=d.label.replace(/ · internal staf| \(\d+\)$/g,'');
    const detail=document.createElement('details'), summary=document.createElement('summary');
    summary.textContent=name+' • hasil per desa';
    detail.append(summary);
    const metrics=(ha,n)=>[polygons?fmt(ha)+' ha':'',points?n+' titik':''].filter(Boolean).join(' · ');
    const total=metrics(result.reduce((s,r)=>s+(r.ha||0),0),count);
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
      if(polygons)line('Luas indikatif','UTM 48N');
    }
  }
};
