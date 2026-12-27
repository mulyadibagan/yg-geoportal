// Only public aggregate fields enter the edge cache. No incoming cookies or credentials.
export async function activeSummary(request, env, ctx, base) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  const headers = {'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
  if (['https://webgisyg.id','https://lanskap.yayasangambut.org'].includes(origin))
    headers['Access-Control-Allow-Origin'] = origin;
  if (request.method !== 'GET') return new Response(null,{status:405,headers});
  const key = new Request(url.origin + '/api/prepost/active-summary');
  const cache = caches.default;
  const update = async () => {
    const response = await base.fetch(new Request(url.origin + '/api/prepost/sessions'),env,ctx);
    if (!response.ok) throw Error('summary unavailable');
    const data = await response.json();
    if (!data.ok || !Array.isArray(data.sessions)) throw Error('invalid summary');
    const sessions = data.sessions.map(({sessionId,title,activityDate,status,targetParticipants,summary={}}) => {
      const counts={};
      for(const k of ['preRespondents','postRespondents','preQuestionCount','postQuestionCount','postAvgPercent','completionRate','gainPercentPoint','preAvgPercent','gainScore','gainPercent','preAvgScore','postAvgScore'])
        if(Number.isFinite(Number(summary[k]))) counts[k]=Number(summary[k]);
      return {sessionId,title,activityDate,status,targetParticipants,summary:counts};
    });
    const {preRespondents,postRespondents,avgGain}=data.totals||{};
    const clean={ok:true,generatedAt:data.generatedAt,totals:{sessions:sessions.length,preRespondents,postRespondents,avgGain},sessions};
    await cache.put(key,Response.json({saved:Date.now(),data:clean},{headers:{'Cache-Control':'public,max-age=600'}})).catch(()=>{});
    return clean;
  };
  try {
    if (!url.searchParams.has('fresh')) {
      const hit=await cache.match(key).catch(()=>null);
      if(hit){
        const {saved,data}=await hit.json();
        if(Date.now()-saved>30000) ctx.waitUntil(update().catch(()=>{}));
        return Response.json({...data,ageSeconds:Math.floor((Date.now()-saved)/1000)},{headers});
      }
    }
    return Response.json(await update(),{headers});
  } catch { return Response.json({ok:false},{status:502,headers}); }
}
