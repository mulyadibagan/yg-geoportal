// Private service binding only. Never expose this QA receiver on a public route.
const objectId = 'MANGROVE-TELUK-PIYAI-PESISIR-MA-EARTH-2026-001';
const layer = 'area_mangrove';
const reply = (status, state, id) => Response.json({state,id},{status});
async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
}
async function parse(request) {
  const p = await request.json();
  if (p.reportType !== 'Tambah Foto Kegiatan' || p.sessionToken || p.documents?.length ||
      p.targetLayerId !== layer || p.targetObjectId !== objectId ||
      typeof p.clientSubmissionId !== 'string' || !/^yg-[a-zA-Z0-9_-]{8,100}$/.test(p.clientSubmissionId) ||
      !Array.isArray(p.images) || p.images.length !== 2) throw Error();
  const photos = await Promise.all(p.images.map(async ({dataUrl})=>{
    if (typeof dataUrl !== 'string' || dataUrl.length>300000 ||
        !dataUrl.startsWith('data:image/jpeg;base64,/9j/')) throw Error();
    const bytes = Uint8Array.from(atob(dataUrl.slice(23)), c=>c.charCodeAt(0));
    if (bytes.length<100 || bytes.at(-2)!==255 || bytes.at(-1)!==217) throw Error();
    return {hash:await digest(bytes),bytes};
  }));
  photos.sort((a,b)=>a.hash.localeCompare(b.hash));
  if (photos[0].hash===photos[1].hash) throw Error();
  const key = await digest(new TextEncoder().encode(JSON.stringify([layer,objectId,...photos.map(x=>x.hash)])));
  return {key,photos,rid:p.clientSubmissionId};
}
export default {
  async fetch(request,env) {
    if (env.MODE!=='qa751' || !env.QA_TOKEN || request.headers.get('Authorization')!=='Bearer '+env.QA_TOKEN)
      return reply(403,'denied');
    if (request.method!=='POST'||new URL(request.url).pathname!=='/qa751/photo') return reply(404,'unknown');
    if (!request.headers.has('Content-Length') || Number(request.headers.get('Content-Length'))>700000)
      return reply(413,'size');
    let data;
    try { data=await parse(request); } catch { return reply(400,'invalid'); }
    const {key,photos,rid}=data;
    const keys=photos.map(x=>'qa751/'+x.hash+'.jpg');
    const db=env.QA_DB;
    try {
      await db.prepare("INSERT INTO qa751_reports(fingerprint,request_id,layer,object_id,photos,state) VALUES(?,?,?,?,?,'pending') ON CONFLICT DO NOTHING")
        .bind(key,rid,layer,objectId,JSON.stringify(keys)).run();
      const existing=await db.prepare('SELECT fingerprint,state FROM qa751_reports WHERE request_id=? OR fingerprint=?').bind(rid,key).all();
      if(existing.results.length!==1 || existing.results[0].fingerprint!==key) return reply(409,'conflict');
      if(existing.results[0].state==='ready') return reply(200,'ready',key);
      for(const [i,photo] of photos.entries()){
        const obj=await env.QA_BUCKET.head(keys[i]);
        if(!obj) await env.QA_BUCKET.put(keys[i],photo.bytes,{sha256:photo.hash,onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'image/jpeg'}});
        const stored=await env.QA_BUCKET.get(keys[i]);
        if(!stored || await digest(await stored.arrayBuffer())!==photo.hash) throw Error();
      }
      const result=await db.prepare("UPDATE qa751_reports SET state='ready' WHERE fingerprint=? AND state='pending'").bind(key).run();
      return reply(result.meta.changes?201:200,'ready',key);
    } catch { return reply(503,'retry',key); }
  }
};
