(function(){
'use strict';
const broker='https://staff.yayasangambut.org';
const button=document.getElementById('staff-google-login');
const status=document.createElement('p');status.id='google-login-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');button.after(status);
function returnTarget(value){
 try{if(!value||/^(?:[a-z]+:|\/\/)/i.test(value)||value.includes('..'))return 'admin-dashboard.html';const target=new URL(value,location.href);if(target.origin!==location.origin)return 'admin-dashboard.html';return target.pathname+target.search+target.hash;}catch{return 'admin-dashboard.html';}
}
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
button.addEventListener('click',async()=>{
 try{button.disabled=true;const verifier=random(),state=(location.origin==='https://lanskap.yayasangambut.org'?'lanskap_':'')+random();sessionStorage.setItem('ygGoogleRequest',JSON.stringify({verifier,state,target:returnTarget(new URLSearchParams(location.search).get('return')),created:Date.now()}));
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));const challenge=btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 location.assign(broker+'/auth/webgis?'+new URLSearchParams({state,challenge}));
 }catch{button.disabled=false;status.textContent='Login Google belum dapat dimulai. Coba kembali.';}
});
const params=new URLSearchParams(location.hash.slice(1)),code=params.get('googleCode');
if(code){history.replaceState(null,'',location.pathname+location.search);(async()=>{
 try{const pending=JSON.parse(sessionStorage.getItem('ygGoogleRequest')||'null');sessionStorage.removeItem('ygGoogleRequest');
 if(!pending||pending.state!==params.get('state')||Date.now()-pending.created>600000)throw Error('Permintaan login tidak cocok. Mulai kembali.');
 status.textContent='Menyelesaikan login Google…';button.disabled=true;
 const r=await fetch(broker+'/api/webgis/exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,state:pending.state,verifier:pending.verifier}),signal:AbortSignal.timeout(25000)});const data=await r.json();
 if(!r.ok||data.ok!==true||!data.sessionToken||!['webgis-staff','kups-finance'].includes(data.scope))throw Error(data.error||'Login belum berhasil.');
 const s={token:data.sessionToken,username:data.username,name:data.name,email:data.email,role:data.role,scope:data.scope,expiresAt:data.expiresAt};const target=returnTarget(pending.target),attendance=['/dayun-kegiatan.html','/dayun-anggota.html'].includes(new URL(target,location.href).pathname);
 if(!s.token.startsWith('yg-google-')||!Number.isFinite(Number(s.expiresAt))||Number(s.expiresAt)<=Date.now())throw Error('Sesi Google dari server sudah kedaluwarsa atau tidak lengkap. Periksa tanggal perangkat, lalu masuk kembali.');
 if(attendance){localStorage.setItem('ygDayunAttendanceSession',JSON.stringify(s));sessionStorage.setItem('ygDayunAttendanceSession',JSON.stringify(s));}
 else{localStorage.setItem('ygEditorSessionV1',JSON.stringify(s));sessionStorage.setItem('ygEditorSessionV1',JSON.stringify(s));}
 if(!attendance&&JSON.parse(sessionStorage.getItem('ygEditorSessionV1')||'null')?.token!==s.token)throw Error('Browser belum menyimpan sesi Google. Izinkan penyimpanan situs lalu coba kembali.');
 location.replace(data.scope==='kups-finance'?(attendance?target:'kups-finance.html'):target);
 }catch(e){status.textContent=e.message;button.disabled=false;}
})();}
})();



