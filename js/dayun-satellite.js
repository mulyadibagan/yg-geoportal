(function(){
'use strict';
const zone=L.latLngBounds([.548,101.961],[.600,102.023]);
function dependency(name,url){
 if(window[name])return Promise.resolve();
 return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=reject;document.head.appendChild(script)});
}
async function recent(){
 const now=new Date(),start=new Date(+now-90*86400000);
 const params=new URLSearchParams({collections:'sentinel-2-l2a',bbox:'102.005,0.58,102.013,0.588',datetime:start.toISOString()+'/'+now.toISOString(),limit:'45'});
 const res=await fetch('https://earth-search.aws.element84.com/v1/search?'+params,{signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Katalog '+res.status);
 const items=(await res.json()).features.filter(i=>i.assets.visual&&i.assets.scl).sort((a,b)=>Date.parse(b.properties.datetime)-Date.parse(a.properties.datetime));
 if(!items.length)throw Error('Tidak ada rekaman');
 await Promise.all([dependency('GeoTIFF','https://unpkg.com/geotiff@2.1.3/dist-browser/geotiff.js'),dependency('proj4','https://cdn.jsdelivr.net/npm/proj4@2.12.1/dist/proj4.js')]);
 async function read(asset,rgb){
   const url=new URL(asset.href);
   if(url.protocol!=='https:'||!url.hostname.endsWith('.amazonaws.com'))throw Error('Sumber citra');
   const abort=AbortSignal.timeout(16000);
   const file=await GeoTIFF.fromUrl(url.href,{allowFullFile:false},abort);
   const im=await file.getImage(),epsg=im.getGeoKeys().ProjectedCSTypeGeoKey;
   if(epsg!==32647&&epsg!==32648)throw Error('Proyeksi');
   const crs='+proj=utm +zone='+(epsg-32600)+' +datum=WGS84 +units=m +no_defs';
   const [x,y]=im.getOrigin(),[dx,dy]=im.getResolution();
   const pix=p=>{let [a,b]=proj4('EPSG:4326',crs,p);return [(a-x)/dx,(b-y)/dy]};
   const [l,t]=pix([101.961,.600]).map(Math.floor),[r,b]=pix([102.023,.548]).map(Math.ceil);
   if(l<0||t<0||r>im.getWidth()||b>im.getHeight()||r-l>1000||b-t>1000)throw Error('Cakupan');
   const data=await im.readRasters({window:[l,t,r,b],samples:rgb?[0,1,2]:[0],interleave:true,signal:abort});
   const ll=(a,b)=>proj4(crs,'EPSG:4326',[x+a*dx,y+b*dy]).reverse();
   return {data,w:r-l,h:b-t,bounds:[ll(l,b),ll(r,t)],pix:p=>{const [a,b]=pix(p);return [Math.floor(a)-l,Math.floor(b)-t]}};
 }
 let errors=0;
 for(const i of items.slice(0,18)){
   try{
     const mask=await read(i.assets.scl,false);
     const [x,y]=mask.pix([102.002,.591]),[r,b]=mask.pix([102.016,.577]);
     let bad=0,local=0;
     mask.data.forEach((v,k)=>{if(![2,4,5,6,7].includes(v)){bad++;if(k%mask.w>=x&&k%mask.w<=r&&Math.floor(k/mask.w)>=y&&Math.floor(k/mask.w)<=b)local++}});
     if(local||bad>mask.data.length*.03)continue;
     const {data,w,h,bounds}=await read(i.assets.visual,true);
     if(!(data instanceof Uint8Array)||data.length!==w*h*3)throw Error('RGB');
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h);
     for(let k=0;k<w*h;k++){pixels.data.set(data.subarray(k*3,k*3+3),k*4);pixels.data[k*4+3]=255}
     ctx.putImageData(pixels,0,0);
     return {url:canvas.toDataURL(),bounds,date:new Date(i.properties.datetime).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'})};
   }catch(e){if(++errors>=2)throw e}
 }
 throw Error('Awan atau cakupan');
}
window.dayunSatellite=function(map,base){
 let active=true,overlay,busy=false,date='',failed=false;
 const ctrl=L.control({position:'bottomleft'}),btn=document.createElement('button');
 btn.type='button';btn.style.cssText='background:white;color:#143d37;padding:6px 9px;border:1px solid #bbb;border-radius:6px;max-width:215px;font:600 12px/1.35 sans-serif;cursor:pointer;white-space:normal';
 ctrl.onAdd=()=>{L.DomEvent.disableClickPropagation(btn);return btn};ctrl.addTo(map);
 const update=()=>{
   const visible=map.getZoom()>=13&&map.getBounds().intersects(zone)&&map.hasLayer(base);
   btn.style.display=visible?'block':'none';
   if(!visible||!active){if(overlay)overlay.remove();btn.textContent='Esri · Lihat Sentinel-2';return}
   if(overlay){overlay.addTo(map);btn.textContent='Dayun · Sentinel-2 10 m · '+date+' · Lihat Esri';return}
   if(busy)return;
   if(failed){btn.textContent='Esri · Tanggal tidak diketahui · Coba lagi';return}
   busy=true;btn.textContent='Esri · Mencari Sentinel-2…';
   recent().then(o=>{date=o.date;overlay=L.imageOverlay(o.url,o.bounds,{pane:'tilePane',zIndex:350,attribution:'Copernicus Sentinel-2 · Earth Search'})}).catch(e=>{failed=true;console.warn('Dayun Sentinel-2',e.message)}).finally(()=>{busy=false;update()})
 };
 btn.onclick=()=>{if(failed){failed=false;active=true}else active=!active;update()};
 map.on('moveend baselayerchange',update);map.whenReady(update);
};
})();