const key = 'internal/dayun/publication-v1.json';
const clean = (s,n) => typeof s==='string' && s.trim().length<=n ? s.trim() : '';
const visible = ({title,date,body,bundle,metrics,photoCount,polygons,capture}) => ({title,date,body,bundle,metrics,photoCount,polygons,capture});

export async function publication(req,env,staff,admin,reviewer=async()=>false) {
  const headers = {'Access-Control-Allow-Origin':'https://webgisyg.id',
    'Access-Control-Allow-Headers':'Authorization, Content-Type',
    'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'private, no-store'};
  const send = (data,status=200)=>Response.json(data,{headers,status});
  if(req.method==='OPTIONS') return new Response(null,{headers,status:204});
  const internal = new URL(req.url).pathname==='/api/staff/dayun-publication';
  if(req.method!=='GET' && !(internal && req.method==='POST')) return send({},405);
  const token = /^Bearer (\S+)$/i.exec(req.headers.get('authorization')||'')?.[1];
  if(internal && (!token || !await staff(token,env))) return send({},401);
  const bucket=env.PUBLIC_SNAPSHOTS;
  const obj=await bucket.get(key);
  const rows=obj ? await obj.json() : [];
  const q=new URL(req.url).searchParams;
  if(req.method==='GET'&&q.has('bundle')){
    const r=rows.find(x=>x.bundle&&x.bundle===q.get('bundle')&&(internal||x.state==='published'));
    if(!r)return send({},404);
    const part=q.get('part');
    if(part&&(!r.capture||!['0','1'].includes(part)))return send({},404);
    const asset=await bucket.get(root+r.bundle+(part?'-'+part:''));
    return asset?new Response(asset.body,{headers:{...headers,'Content-Type':'application/json','X-Content-Type-Options':'nosniff'}}):send({},404);
  }
  if(internal&&req.method==='GET'&&['0','1'].includes(q.get('live')))return send(await source(env,Number(q.get('live'))));
  if(!internal) return send({items:newest(rows).map(visible)});
  const director=await admin(token,env);
  const register=rows.find(r=>r.title==='Monitoring KUPS Gold');
  const manager=!!register && !director && await reviewer(token,env);
  if(req.method==='GET'&&q.has('goldFile')){
    const hash=q.get('goldFile');
    if(!hash || !register?.gold?.some(x=>x.file===hash))return send({},404);
    const file=await bucket.get('internal/dayun/gold/'+hash);
    return file?new Response(file.body,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff'}}):send({},404);
  }
  if(req.method==='GET') return send({rows,director,manager});
  if(Number(req.headers.get('Content-Length'))>14000000) return send({},413);
  const input=await req.json().catch(()=>null);
  if(!input || typeof input!=='object') return send({},400);
  const {action,id,version}=input;
  let row=rows.find(r=>r.id===id);
  const now=new Date().toISOString();
  if(action==='create') {
    row={id:crypto.randomUUID(),version:0,state:'draft',history:[]};
    rows.unshift(row);
  } else if(!row || row.version!==version) return send({},409);
  const day=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s) &&
    s<=new Date(Date.now()+25200000).toISOString().slice(0,10);
  if(['approve','publish','withdraw'].includes(action) && !director) return send({},403);
  if(row===register && register){
    if(action!=='gold'||row.state!=='draft')return send({},403);
    const {point,state,due}=input;
    const note=clean(input.note,1500),ref=clean(input.ref,600),gps=clean(input.gps,120);
    const log=row.gold??=[];
    const prev=log.find(x=>x.point===point);
    if(!Number.isInteger(point)||point<1||point>15||!note||
       !['work','review','return','done'].includes(state)||
       typeof due!=='string'||(due&&(!/^\d{4}-\d\d-\d\d$/.test(due)||!Number.isFinite(Date.parse(due))||!new Date(due).toISOString().startsWith(due))))return send({},400);
    if(['return','done'].includes(state)&&(!(director||manager)||prev?.state!=='review'))return send({},403);
    if(prev?.state==='done'&&!(director||manager))return send({},403);
    let file=prev?.file||'',name=prev?.name||'';
    if(input.upload){
      if(typeof input.upload!=='string'||input.upload.length>5600000)return send({},413);
      let bytes;
      try{bytes=Uint8Array.from(atob(input.upload),c=>c.charCodeAt(0))}catch{return send({},400)}
      name=clean(input.name,120);
      if(!/^[\w .()-]+\.(pdf|png|jpe?g)$/i.test(name)||!bytes.length)return send({},400);
      file=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      await bucket.put('internal/dayun/gold/'+file,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
    }
    if(state==='review'&&!ref&&!file)return send({},400);
    const entry={point,state,note,ref,due,gps,file,name};
    if(prev&&Object.keys(entry).every(k=>prev[k]===entry[k]))return send({rows,director,manager});
    log.unshift({...entry,at:now,role:director?'Direktur':manager?'Manajer Program':'Staf'});
  } else if(clean(input.title,160)==='Monitoring KUPS Gold')return send({},409);
  else if(['create','edit'].includes(action) && row.state==='draft'){
    const title=clean(input.title,160),body=clean(input.body,10000),notes=clean(input.notes,10000);
    if(!title || !body || !day(input.date) || (input.notes!=null && (typeof input.notes!=='string' || input.notes.trim().length>10000))) return send({},400);
    try{await attach(row,input,bucket,env)}catch{return send({},422)}
    Object.assign(row,{title,body,notes,date:input.date});
  } else if(action==='submit' && row.state==='draft') row.state='pending';
  else if(action==='revise' && ['pending','approved'].includes(row.state)){
    row.state='draft';
    delete row.approval;
  } else if(action==='approve' && row.state==='pending'){
    const reference=clean(input.reference,500);
    if(reference.length<6 || !day(input.approvedOn) || input.confirmed!==true) return send({},400);
    row.approval={reference,date:input.approvedOn,version:row.version,at:now};
    row.state='approved';
  } else if(action==='publish' && row.state==='approved' && row.approval?.version===row.version-1){
    row.state='published';
  } else if(action==='withdraw' && row.state==='published') row.state='withdrawn';
  else return send({},409);
  row.version++;
  row.history.push({action,at:now,version:row.version,role:director?'Direktur':'Staf',
    ...(action==='approve'?{approval:row.approval}:{})});
  const result=await bucket.put(key,JSON.stringify(rows),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}});
  return result ? send({rows,director,manager}) : send({},409);
}
const root='internal/dayun/release/';
const livePaths=['/dayun/live-work-counts.json','/dayun/new-planting.geojson'];
const liveKey=i=>root+'baseline-'+i;
async function source(env,i){
  const stub=env.DRONE_QUEUE.get(env.DRONE_QUEUE.idFromName('dayun-live-counts-Agro_ABC'));
  const res=await stub.fetch(new Request('https://queue.internal/'+(i?'dayun-agro-map':'dayun-live-counts')));
  if(!res.ok) throw Error('Data unavailable');
  const d=await res.json();
  if(!d.live||!d.rows?.length||d.schema!==(i?'dayun-agro-map-live-v1':'dayun-live-work-counts-v1')||
    (i?!d.features?.length:d.rows.length!==40))throw Error('Incomplete');
  return d;
}
const newest=rows=>rows.filter(x=>x.state==='published').sort((a,b)=>b.history.at(-1).at.localeCompare(a.history.at(-1).at));
export async function frozen(req,env){
  const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','Content-Type':'application/json','Access-Control-Allow-Methods':'GET, HEAD, OPTIONS'};
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers});
  const i=livePaths.indexOf(new URL(req.url).pathname),bucket=env.PUBLIC_SNAPSHOTS;
  try{
    const db=await bucket.get(key);
    const release=newest(db?await db.json():[]).find(r=>r.capture);
    const path=release?root+release.bundle+'-'+i:liveKey(i);
    let item=await bucket.get(path);
    if(!item&&!release&&Date.now()<Date.parse('2026-12-24T23:59:59+07:00')){
      await bucket.put(path,JSON.stringify(await source(env,i)),{onlyIf:{etagDoesNotMatch:'*'}});
      item=await bucket.get(path);
    }
    if(!item)throw Error();
    return new Response(req.method==='HEAD'?null:item.body,{headers});
  }catch{return new Response('{}',{status:503,headers})}
}
function geometry(g){
  if(!g)return null;
  const features=g.type==='FeatureCollection'?g.features:[g.type==='Feature'?g:{geometry:g}];
  if(!Array.isArray(features)||!features.length||features.length>300||JSON.stringify(g).length>1500000)throw Error();
  return {type:'FeatureCollection',features:features.map(f=>{
    const {type,coordinates}=f.geometry;
    if(!['Polygon','MultiPolygon'].includes(type))throw Error();
    const polys=type==='Polygon'?[coordinates]:coordinates;
    if(!Array.isArray(polys)||!polys.length)throw Error();
    for(const p of polys){
      if(!Array.isArray(p)||!p.length)throw Error();
      for(const r of p){
        if(!Array.isArray(r)||r.length<4||String(r[0])!==String(r.at(-1)))throw Error();
        for(const v of r)if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||Math.abs(v[0])>180||Math.abs(v[1])>90)throw Error();
      }
    }
    return {type:'Feature',properties:{},geometry:{type,coordinates}};
  })};
}
async function attach(row,input,bucket,env){
  if(!input.media)return;
  const {photos,geo,metrics,capture}=input.media;
  if(!Array.isArray(photos)||photos.length>6||photos.some(s=>typeof s!=='string'||s.length>1800000||!s.startsWith('data:image/jpeg;base64,/9j/')||!/^[A-Za-z0-9+/]+=*$/.test(s.slice(23))))throw Error();
  const polygon=geometry(geo);
  const values={};
  for(const k of ['nanas','mpts','horti','panen','luas','gawangan']){
    const v=metrics?.[k];
    if(v==null)continue;
    if(!Number.isFinite(v)||v<0||v>1e9||(k!=='luas'&&!Number.isInteger(v)))throw Error();
    values[k]=v;
  }
  const bundle=crypto.randomUUID();
  if(capture===true||capture==='keep'&&row.capture){
    for(const i of [0,1]){
      const data=capture===true?await source(env,i):await (await bucket.get(root+row.bundle+'-'+i)).json();
      await bucket.put(root+bundle+'-'+i,JSON.stringify(data));
    }
    row.capture=true;
  }else row.capture=false;
  await bucket.put(root+bundle,JSON.stringify({photos,geo:polygon}));
  Object.assign(row,{bundle,metrics:values,photoCount:photos.length,polygons:polygon?.features.length||0});
}
