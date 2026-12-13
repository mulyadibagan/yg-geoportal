const broker='https://staff.yayasangambut.org'
const button=document.getElementById('google'),msg=document.getElementById('status')
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
button.onclick=async()=>{
 try{
  button.disabled=true
  const verifier=random(),state=random()
  const facility=Number(new URLSearchParams(location.search).get('fasilitas'))
  sessionStorage.setItem('hjAuth',JSON.stringify({verifier,state,created:Date.now(),facility}))
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
  const challenge=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  location.assign(broker+'/auth/hj-register?'+new URLSearchParams({state,challenge}))
 }catch{button.disabled=false;msg.textContent='Login tidak dapat dimulai. Izinkan penyimpanan sesi.'}
}
const params=new URLSearchParams(location.hash.slice(1)),code=params.get('googleCode')
if(code){
 history.replaceState(null,'',location.pathname)
 button.disabled=true;msg.textContent='Memeriksa akses SID…'
 try{
  const pending=JSON.parse(sessionStorage.getItem('hjAuth')||'null')
  sessionStorage.removeItem('hjAuth')
  if(!pending||pending.state!==params.get('state')||Date.now()-pending.created>600000)throw Error()
  const response=await fetch(broker+'/api/webgis/exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,state:pending.state,verifier:pending.verifier}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)})
  const data=await response.json()
  const pemdes=data.scope==='hj-register'&&data.role==='viewer'&&data.sessionToken?.startsWith('hj-view-')
  const staff=data.scope==='webgis-staff'&&data.email?.toLowerCase().endsWith('@yayasangambut.org')&&data.sessionToken?.startsWith('yg-google-')
  if(!response.ok||data.ok!==true||!(pemdes||staff)||!(data.expiresAt>Date.now()))throw Error()
  sessionStorage.setItem('hjViewer',JSON.stringify({token:data.sessionToken,expiresAt:data.expiresAt,...(staff?{email:data.email,name:data.name}:{})}))
  location.replace(Number.isInteger(pending.facility)&&pending.facility>=1&&pending.facility<=13?'./fasilitas.html?id='+pending.facility:'./register.html')
 }catch{msg.textContent='Sesi tidak dapat dibuka. Masuk kembali dengan akun Google yang terdaftar.';button.disabled=false}
}