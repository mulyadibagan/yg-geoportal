// Projected polygon plates for staff. All classification and rendering stays in memory.
window.YGReport = (() => {
  'use strict';
  const ink='#123144', green='#05675e', pale='#d6e2e1';
  // WGS 84 transverse Mercator, central meridian 105 E.
  function project([lng,lat]){
    if(!(lng>=102 && lng<108 && lat>=0 && lat<84)) throw Error('Gunakan koordinat geografis WGS 84 dalam zona UTM 48N.');
    const rad=Math.PI/180, p=lat*rad, e=.00669437999014, u=e/(1-e), t=Math.tan(p)**2,
      c=u*Math.cos(p)**2,a=Math.cos(p)*(lng-105)*rad,n=6378137/Math.sqrt(1-e*Math.sin(p)**2),
      m=6378137*((1-e/4-3*e**2/64-5*e**3/256)*p-(3*e/8+3*e**2/32+45*e**3/1024)*Math.sin(2*p)
        +(15*e**2/256+45*e**3/1024)*Math.sin(4*p)-35*e**3/3072*Math.sin(6*p));
    return [500000+.9996*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*u)*a**5/120),
      .9996*(m+n*Math.tan(p)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24+(61-58*t+t*t+600*c-330*u)*a**6/720))];
  }
  function extent(rows){
    let l=Infinity,r=-Infinity,b=l,t=r;
    for(const row of rows)for(const [x,y] of row.path){
      l=Math.min(x,l);r=Math.max(x,r);b=Math.min(b,y);t=Math.max(t,y);
    }
    if(!(r>l && t>b)) throw Error('Poligon kosong atau tidak valid.');
    return {x:(l+r)/2,y:(b+t)/2,w:r-l,h:t-b};
  }
  function polygon(f,id,group){
    const g=f.geometry;
    if(g.type!=='Polygon'||g.coordinates.length!==1||g.coordinates[0].length<4) throw Error('Gunakan poligon sederhana tanpa lubang.');
    return {path:g.coordinates[0].map(project),id,group};
  }
  async function dayun(){
    const [land,blocks]=await Promise.all(['map','blocks'].map(async k=>{
      const r=await fetch('data/dayun-'+k+'.geojson');
      if(!r.ok)throw Error('Data Dayun tidak tersedia.');
      return (await r.json()).features;
    }));
    const rows=[];
    for(const f of land){
      const p=f.properties, k=String(p.block).slice(-1);
      if(p.category==='Gawangan Tanam' && /^[ABC]$/.test(k))rows.push(polygon(f,k+p.sourceGawangan,'Blok '+k));
    }
    if(new Set(rows.map(r=>r.id)).size!==40)throw Error('Cakupan gawangan berubah. Periksa register sebelum ekspor.');
    return {rows,blocks:blocks.map(f=>polygon({geometry:{type:'Polygon',coordinates:[f.geometry.coordinates[0]]}},f.properties.blockCode)),title:['PETA GAWANGAN TANAM','KEBUN NANAS BLOK A–C'],
      location:['KUPS Rimba Sejahtera','Kampung Dayun, Kecamatan Dayun','Kabupaten Siak, Riau'],
      sources:['WebGIS YG • Agroforestri Dayun'],focus:'B10',theme:'Blok pengelolaan',colors:['#91c4ad','#f1ba77','#91b7d2']};
  }
  function render(data,logo){
    const {rows,blocks=[],title,location,sources,focus,theme,colors}=data;
    const groups=[...new Set(rows.map(r=>r.group))].sort();
    const ids=new Set(rows.map(r=>r.id));
    if(!/^PETA\s/i.test(title[0])||title.length>2||location.length>3||sources.length>3||
      !ids.has(focus)||groups.length>4||groups.some(g=>!g)||colors.some(c=>!/^#[0-9a-f]{6}$/i.test(c))||colors.length!==groups.length)
      throw Error('Periksa judul Peta, lokasi, sumber, fokus dan warna kelas (maksimal empat).');
    const canvas=document.createElement('canvas');canvas.width=3508;canvas.height=2480;
    canvas.dataset.title=title.join(' ');canvas.setAttribute('aria-label',canvas.dataset.title);
    const ctx=canvas.getContext('2d');ctx.scale(canvas.width/297,canvas.height/210);
    function line(x,y,u,v,color=ink,width=.22){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    function box(x,y,w,h,fill,edge=ink){
      if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
      if(edge){ctx.lineWidth=.23;ctx.strokeStyle=edge;ctx.strokeRect(x,y,w,h)}
    }
    function text(s,x,y,size=2.7,bold=false,align='left',angle=0,halo=false,max=59,color=ink){
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.font=(bold?'bold ':'')+size+'px Arial';
      ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
      if(halo){ctx.strokeStyle='white';ctx.lineWidth=.72;ctx.strokeText(s,0,0,max)}
      ctx.fillText(s,0,0,max);ctx.restore();
    }
    const active=blocks.filter(b=>rows.some(r=>r.id.startsWith(b.id)));
    const mid=extent([...active,...rows]),detail=extent(rows.filter(r=>r.id===focus));
    const scale=Math.ceil(Math.max(mid.w/200,mid.h/180)*2)/2;
    const unit=Math.max(1,Math.round(scale*1000));
    box(0,0,297,210,'white',null);
    function frame(x,y,w,h,m,s,overview=false,zoom=false){
      const X=v=>x+w/2+(v-m.x)/s,Y=v=>y+h/2-(v-m.y)/s;
      box(x,y,w,h,'#f5f8f7');ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
      function draw(r,fill,stroke,width){
        ctx.beginPath();r.path.forEach(([u,v])=>ctx.lineTo(X(u),Y(v)));ctx.closePath();
        ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
      }
      const shapes=overview?(blocks.length?blocks:rows):rows;
      if(!overview)active.forEach(b=>draw(b,'white',ink,.32));
      for(const r of shapes){
        const fill=overview&&blocks.length?(active.includes(r)?green:pale):colors[groups.indexOf(r.group)];
        draw(r,fill,overview?'white':'#718e91',.12);
      }
      if(!zoom&&!overview){
        const step=10**Math.floor(Math.log10(s*40))*([1,2,5,10].find(k=>k*10**Math.floor(Math.log10(s*40))>=s*30));
        ctx.restore();ctx.save();ctx.setLineDash([.9,1]);
        for(let i=Math.ceil((m.x-w*s/2)/step);X(i*step)<x+w;i++){
          const a=X(i*step);if(a<x+4||a>x+w-4)continue;
          line(a,y,a,y+h,'#637c8680',.12);for(const b of [4,206])text(Math.round(i*step),a,b,2.45,false,'center');
        }
        for(let i=Math.ceil((m.y-h*s/2)/step);Y(i*step)>y;i++){
          const a=Y(i*step);if(a<y+5||a>y+h-5)continue;
          line(x,a,x+w,a,'#637c8680',.12);for(const b of [4,226])text(Math.round(i*step),b,a,2.45,false,'center',-Math.PI/2);
        }
        ctx.setLineDash([]);ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
      }
      const labels=new Map();
      for(const r of shapes){
        const e=extent([r]);if(!labels.has(r.id)||labels.get(r.id).w<e.w)labels.set(r.id,{...e,path:r.path});
      }
      if(!overview||blocks.length)for(const [id,e] of labels){
        const offset=blocks.length&&!zoom&&!overview?(Number(id.slice(1))%2?-1:1)*Math.min(24,e.w*.12):0;
        if(zoom&&id!==focus)continue;
        const anchor=e.x+.866*offset, cuts=[];
        for(let i=1;i<e.path.length;i++){
          const [a,b]=e.path[i-1],[c,d]=e.path[i];
          if((a>anchor)!==(c>anchor))cuts.push(b+(anchor-a)*(d-b)/(c-a));
        }
        cuts.sort((a,b)=>a-b);
        let center=e.y,best=0;
        for(let j=1;j<cuts.length;j+=2){
          if(cuts[j]-cuts[j-1]>best){best=cuts[j]-cuts[j-1];center=(cuts[j]+cuts[j-1])/2}
        }
        text(id,X(anchor),Y(center),overview?1.94:2.86,true,'center',blocks.length&&!overview?Math.PI/6:0,true);
      }
      ctx.restore();box(x,y,w,h);
    }
    frame(8,7,214,196,mid,scale);
    const length=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000].filter(n=>n<=scale*20).pop()||1;
    const width=length/scale;
    box(10,191,width*2+12,10,'#ffffffed',null);
    for(let j=0;j<2;j++)box(15+j*width,197,width,1.8,j?'white':ink);
    for(let j=0;j<3;j++)text(j*length+(j===2?' m':''),15+j*width,194.5,2.55,false,'center');
    box(230,7,62,196);for(const y of [52,75,139,175])line(230,y,292,y);
    ctx.drawImage(logo,253,9,16,16);
    title.forEach((a,i)=>text(a.toUpperCase(),261,29+i*5.5,3.48,true,'center'));
    location.forEach((a,i)=>text(a,261,40+i*4.1,2.68,false,'center'));
    text('UG',261,55.5,2.8,true,'center');
    ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(261,58);ctx.lineTo(264,68);ctx.lineTo(261,66);ctx.lineTo(258,68);ctx.fill();
    text('Skala 1 : '+unit.toLocaleString('id-ID'),261,71.5,3,true,'center');
    text('KETERANGAN',233,81,3.2,true);text(theme,233,88,2.85,true,'left',0,false,55,green);
    groups.forEach((g,i)=>{box(233,92+i*6,6,3.4,colors[i]);text(g.replace(/^\d+\. /,''),241,93.8+i*6,2.62,false,'left',0,false,48)});
    text('Batas dan identitas',233,119,2.85,true,'left',0,false,55,green);
    line(233,125,239,125,ink,.37);text(blocks.length?'Batas blok pengelolaan':'Batas poligon',241,125);
    text(focus,236,131,2.5,true,'center',0,false,7);text(blocks.length?'Kode gawangan':'Kode lokasi',241,131);
    text(blocks.length?'Areal A–F':'Sebaran',233,143,2.7,true);text('Detail '+focus,262,143,2.7,true);
    const all=extent(blocks.length?blocks:rows);
    frame(233,146,26,26,all,Math.max(all.w,all.h)/24,true);
    frame(262,146,26,26,detail,scale*1.35,false,true);
    text('Data dan sistem koordinat',233,180,2.85,true);
    [...sources,'WGS 84 / UTM zona 48N • meter','Yayasan Gambut • '+new Date().toLocaleDateString('id-ID')].forEach((a,i)=>text(a,233,185+i*3.8,2.46,false,'left',0,false,56));
    return canvas;
  }
  return {dayun,render,polygon};
})();
