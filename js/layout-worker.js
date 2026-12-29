importScripts('https://cdn.jsdelivr.net/npm/@turf/turf@7.2.0/turf.min.js','https://cdn.jsdelivr.net/npm/proj4@2.12.1/dist/proj4.js');
const projection=proj4('EPSG:4326','+proj=utm +zone=48 +datum=WGS84 +units=m +no_defs');
function area(shape){
  return turf.flatten(shape).features.reduce((total,f)=>total+f.geometry.coordinates.reduce((sum,ring,i)=>{
    let previous,twice=0;
    for(const coord of ring){
      const xy=coord;
      if(previous)twice+=previous[0]*xy[1]-previous[1]*xy[0];
      previous=xy;
    }
    return sum+(i?-1:1)*Math.abs(twice)/20000;
  },0),0);
}
onmessage=function(event){
  const {villages,features}=event.data;
  function projected(f){const copy=turf.clone(f);turf.coordEach(copy,p=>{const xy=projection.forward(p.slice(0,2));p[0]=xy[0];p[1]=xy[1]});delete copy.bbox;return copy}
  const local=villages.map(projected);
  const bounds=villages.map(v=>turf.bbox(v));
  const result=villages.map(()=>({parts:[],points:0,invalid:false}));
    const counts=new Set();
    let polygons=false,points=false,failed=false;
    for(const feature of features){
      const l={feature};
      const f=l.feature;
      if(!f?.geometry)continue;
      const type=f.geometry.type;
      if(!['Point','Polygon','MultiPolygon'].includes(type)){failed=true;continue}
      const b=turf.bbox(f);
      const pieces=type==='Point'?[]:(type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).map(c=>({c,b:turf.bbox(turf.polygon(c))}));
      villages.forEach((v,i)=>{
        const a=bounds[i],r=result[i];
        if(type==='Point')points=true;else polygons=true;
        if(a[2]<b[0]||a[0]>b[2]||a[3]<b[1]||a[1]>b[3])return;
        try{
          if(type==='Point'){
            if(turf.booleanPointInPolygon(f,v)){r.points++;counts.add(l)}
          }else{
            const candidates=pieces.filter(p=>p.b[2]>=a[0]&&p.b[0]<=a[2]&&p.b[3]>=a[1]&&p.b[1]<=a[3]);
            if(!candidates.length)return;
            const part=turf.intersect(turf.featureCollection([local[i],projected(turf.multiPolygon(candidates.map(p=>p.c)))]));
            if(part)r.parts.push(part);
          }
        }catch(e){r.invalid=true;failed=true}
      });
    }
    for(const r of result){
      try{
        const shape=r.parts.length>1?turf.union(turf.featureCollection(r.parts)):r.parts[0];
        r.ha=shape?area(shape):0;
      }catch(e){r.invalid=true;failed=true}
    }

  postMessage({result:result.map(({ha,points,invalid})=>({ha,points,invalid})),polygons,points,failed,count:counts.size});
};
