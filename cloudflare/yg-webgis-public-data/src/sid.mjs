const headers={'Access-Control-Allow-Origin':'https://webgisyg.id','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const reply=(body,status=200)=>Response.json(body,{status,headers})
const base='internal/harapan-jaya/'
export async function sid(req,bucket,admin){
 const pub=new URL(req.url).pathname.endsWith('/statistik')
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204})
 if(!['GET','POST'].includes(req.method))return reply({},405)
 if(!pub||req.method==='POST'){
 const token=/^Bearer (\S+)$/i.exec(req.headers.get('authorization')||'')?.[1]
 if(!token||!await admin(token))return reply({},403)
 }
 try{
 const key=base+(pub?'statistik.json':'sid.enc')
 const obj=await bucket.get(key)
 const revision=obj?.etag||'0'
 if(req.method==='GET')return reply({revision,data:obj?await obj.json():null,...(!pub?{archive:'https://drive.google.com/file/d/1OYE2ip13CjCxC1DsWXLVxFTcCqVhhjHW/view'}:{})})
 if(Number(req.headers.get('content-length'))>3000000||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},400)
 const b=await req.json()
 if(b.revision!==revision)return reply({},409)
 let data
 if(pub){
 if(b.reviewed!==true||typeof b.date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date||b.date>'2099-12-31'||Date.parse(b.date)>Date.now()+25200000||!Array.isArray(b.counts)||b.counts.length!==4||!b.counts.every(a=>Array.isArray(a)&&a.length===2&&a.every(x=>Number.isInteger(x)&&x>=5&&x<100000)&&a[0]>=a[1]))return reply({},422)
 data={date:b.date,counts:b.counts}
 if(b.sexes!==undefined){
  if(!Array.isArray(b.sexes)||b.sexes.length!==4||!b.sexes.every((a,i)=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isInteger(v)&&v>=0)&&a[0]+a[1]<=b.counts[i][0]))return reply({},422)
  data.sexes=b.sexes
 }
 }else{
 const ok=(s,n)=>typeof s==='string'&&s.length===n&&/^[A-Za-z0-9+/]+=*$/.test(s)
 if(!ok(b.salt,24)||!ok(b.iv,16)||typeof b.cipher!=='string'||b.cipher.length<100||b.cipher.length>2900000||!ok(b.cipher,b.cipher.length))return reply({},422)
 data={iv:b.iv,salt:b.salt,cipher:b.cipher}
 }
 if(obj)await bucket.put(key+'.history/'+revision,JSON.stringify(await obj.json()))
 const stored=await bucket.put(key,JSON.stringify(data),{onlyIf:obj?{etagMatches:revision}:{etagDoesNotMatch:'*'}})
 return stored?reply({revision:stored.etag}):reply({},409)
 }catch{return reply({},503)}
}