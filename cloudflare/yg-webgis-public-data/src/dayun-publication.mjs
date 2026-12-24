const key = 'internal/dayun/publication-v1.json';
const clean = (s,n) => typeof s==='string' && s.trim().length<=n ? s.trim() : '';
const visible = ({title,date,body}) => ({title,date,body});

export async function publication(req,env,staff,admin) {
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
  if(!internal) return send({items:rows.filter(r=>r.state==='published').map(visible)});
  const director=await admin(token,env);
  if(req.method==='GET') return send({rows,director});
  if(Number(req.headers.get('Content-Length'))>100000) return send({},413);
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
  if(['create','edit'].includes(action) && row.state==='draft'){
    const title=clean(input.title,160),body=clean(input.body,10000),notes=clean(input.notes,10000);
    if(!title || !body || !day(input.date) || (input.notes!=null && (typeof input.notes!=='string' || input.notes.trim().length>10000))) return send({},400);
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
  return result ? send({rows,director}) : send({},409);
}
