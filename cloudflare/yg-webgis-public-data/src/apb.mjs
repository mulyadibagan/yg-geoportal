import {validate,names} from '../../../desa/harapan-jaya/apb-model.mjs'
import layers from '../../../desa/harapan-jaya/layers.json' with {type:'json'}
function inside([x,y],r){let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[u,v]=r[j];if((b>y)!=(v>y)&&x<(u-a)*(y-b)/(v-b)+a)yes=!yes}return yes}
const key='internal/harapan-jaya/apb.json'
const headers={'Access-Control-Allow-Origin':'https://webgisyg.id','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers})

export async function apb(req,bucket,admin){
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204})
 if(!['GET','POST'].includes(req.method))return reply({},405)
 const write=req.method==='POST'
 if(write){
  const token=/^Bearer (\S+)$/i.exec(req.headers.get('authorization')||'')?.[1]
  if(!token||!await admin(token))return reply({},403)
  if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>1000000)return reply({},400)
 }
 try{

  const obj=await bucket.get(key)
  const data=obj?await obj.json():{reports:[]}
  const revision=obj?.etag||'0'
  if(!write)return reply({...data,revision})
  const input=await req.json()
  if(input.revision!==revision)return reply({},409)
  if(input.reviewed!==true)return reply({},422)
  const plans=await bucket.get('internal/harapan-jaya/musrenbang.json')
  let report
  try{
   report=validate(input,plans?(await plans.json()).rows:[])
   for(const r of report.rows)if(r.xy){
    const ids=layers.dusun.flatMap((d,i)=>inside(r.xy,d[0])?[i]:[])
    if(ids.length!==1||names[ids[0]]!==r.dusun)throw Error('Periksa koordinat kegiatan '+r.code)
   }
  }catch(e){return reply({message:e.message},422)}
  report.updated=new Date().toISOString()
  const reports=[...data.reports.filter(r=>r.period!==report.period),report].sort((a,b)=>b.period.localeCompare(a.period))
  if(obj)await bucket.put('internal/harapan-jaya/apb-history/'+revision+'.json',JSON.stringify(data))
  const stored=await bucket.put(key,JSON.stringify({reports}),{onlyIf:obj?{etagMatches:revision}:{etagDoesNotMatch:'*'}})
  return stored?reply({reports,revision:stored.etag}):reply({},409)
 }catch{return reply({},503)}
}
