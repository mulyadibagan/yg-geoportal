import layers from '../../../desa/harapan-jaya/layers.json' with {type:'json'}
function inside([x,y],r){let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[u,v]=r[j];if((b>y)!=(v>y)&&x<(u-a)*(y-b)/(v-b)+a)yes=!yes}return yes}
const key='internal/harapan-jaya/musrenbang.json'
const headers={'Access-Control-Allow-Origin':'https://webgisyg.id','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers})
function clean(p){
 const {id,xy,year,cost,sector,dusun,priority,funding}=p
 if(typeof id!=='string'||!/^[\da-f-]{36}$/i.test(id)||!Array.isArray(xy)||xy.length!==2||!xy.every(Number.isFinite)||xy[0]<102||xy[0]>104||xy[1]<-2||xy[1]>1||
 !Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(sector)||sector<0||sector>8||
 !(cost===null||Number.isSafeInteger(cost)&&cost>=0&&cost<=999999999999)||
 !['Sungai Makam','Sumber Harum','Tunas Baru','Sukajadi'].includes(dusun)||
 !['Belum dinilai','Tinggi','Sedang','Rendah'].includes(priority)||
 !['Belum ditentukan','APB Desa','APBD','APBN','CSR','Hibah','Swadaya'].includes(funding))throw Error()
 const matches=layers.dusun.flatMap((ring,i)=>inside(xy,ring[0])?[i]:[])
 if(matches.length!==1||['Sungai Makam','Sumber Harum','Tunas Baru','Sukajadi'][matches[0]]!==dusun)throw Error()
 const row={id,xy,year,cost,sector,dusun,priority,funding}
 for(const [k,max] of Object.entries({title:120,problem:380,volume:60})){
  const v=p[k]
  if(typeof v!=='string'||!v.trim()||v.length>max||/[<>@]|\b(?:nik|nomor kk)\b|(?:\d[\s-]*){10}/i.test(v))throw Error()
  row[k]=v.trim()
 }
 return row
}
export async function musrenbang(req,bucket,admin){
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204})
 if(!['GET','POST'].includes(req.method))return reply({},405)
 const write=req.method==='POST'
 if(write){
  const token=/^Bearer (\S+)$/i.exec(req.headers.get('authorization')||'')?.[1]
  if(!token||!await admin(token))return reply({},403)
  if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>12000)return reply({},400)
 }
 try{
  const obj=await bucket.get(key)
  const data=obj?await obj.json():{rows:[],updated:null}
  const revision=obj?.etag||'0'
  if(!write)return reply({...data,revision})
  let body,row
  try{
   body=await req.json()
   if(body.action==='publish'&&body.reviewed===true)row=clean(body.row)
   else if(body.action!=='withdraw'||!data.rows.some(r=>r.id===body.id))throw Error()
  }catch{return reply({},422)}
  if(body.revision!==revision)return reply({},409)
  const rows=data.rows.filter(r=>r.id!==(row?.id||body.id))
  if(row){
   if(rows.length>=500||rows.some(r=>r.year===row.year&&r.title.toLowerCase()===row.title.toLowerCase()&&Math.hypot(r.xy[0]-row.xy[0],r.xy[1]-row.xy[1])<.0002))return reply({},422)
   rows.push(row)
  }
  const next={rows,updated:new Date().toISOString()}
  if(obj)await bucket.put('internal/harapan-jaya/history/'+revision+'.json',JSON.stringify(data))
  const stored=await bucket.put(key,JSON.stringify(next),{onlyIf:obj?{etagMatches:revision}:{etagDoesNotMatch:'*'}})
  return stored?reply({...next,revision:stored.etag}):reply({},409)
 }catch{return reply({},503)}
}
