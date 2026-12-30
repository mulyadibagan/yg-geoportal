'use strict';
window.YGPresentQR=function(grid,phase,sessionId,retireQR,request=window.fetch.bind(window)){
    const d1=window.YGLiveD1;
    const dialog=document.getElementById('qr-view');
    const image=dialog.querySelector('img');
    const change=document.getElementById('qr-switch');
    function display(p){
      phase=p;
      const label=p==='pre'?'Pre-test':'Post-test';
      image.src=grid.querySelector('a[download^="'+p+'-"] img').src;
      image.alt='QR '+label;
      document.getElementById('qr-heading').textContent='Pindai untuk '+label;
      change.textContent=p==='pre'?'Tampilkan post-test':'Tampilkan pre-test';
    }
    const heading=document.getElementById('qr-heading');
    let deadline=0,expiry,disposed=false;
    const current=()=>!disposed && dialog.open && grid.isConnected && dialog.onclose===cleanup;
    function hide(message='QR disembunyikan. Menunggu verifikasi sesi…'){
      if(!image.hidden)image.hidden=true;
      image.removeAttribute('src');
      change.disabled=true;
      heading.textContent=message;
    }
    function expire(){
      if(!current())return;
      const remaining=deadline-Date.now();
      if(remaining>0)expiry=setTimeout(expire,remaining);
      else hide();
    }
    function confirmActive(){
      if(!current())return;
      deadline=Date.now()+10000;
      clearTimeout(expiry);
      expiry=setTimeout(expire,10000);
      display(phase);
      if(image.hidden)image.hidden=false;
      change.disabled=false;
    }
    heading.style.marginBlock='auto';
    hide('Memeriksa status sesi…');
    change.onclick=()=>Date.now()<deadline ? display(phase==='pre'?'post':'pre') : hide();
    document.getElementById('qr-close').onclick=()=>dialog.close();
    const root=document.documentElement;
    const native=window.top===window && document.fullscreenEnabled && !document.fullscreenElement;
    let busy=false;
    async function checkSession(){
      if(!current())return;
      if(deadline && Date.now()>=deadline)hide();
      if(busy)return;
      const started=Date.now();
      const previousDeadline=deadline;
      busy=true;
      try{
        const base=d1.isNative(sessionId)?d1.production:d1.simulation;
        const res=await request(base+'?id='+encodeURIComponent(sessionId)+'&phase='+phase,
          {credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
        if(!current())return;
        if(res.status===410)retireQR();
        else if(res.ok){
          const payload=await res.json();
          if(!current() || !payload.ok || payload.session?.sessionId!==sessionId)return;
          const status=payload.session.status ?? payload.session.sessionStatus;
          if(d1.closed(payload.session))retireQR();
          else if(Date.now()-started>=6000 ||
            (previousDeadline && started<previousDeadline && Date.now()>=previousDeadline)){
            // An in-flight request cannot renew an expired display.
            if(deadline && Date.now()>=deadline)hide();
            return;
          }
          else if(status==='open' || status==='active' ||
            (status==null && res.status===200 && Array.isArray(payload.questions) && payload.questions.length>0))confirmActive();
        }
      }catch{/* A network failure does not confirm closure. */}
      finally{busy=false}
    }
    const timer=setInterval(checkSession,4000);
    function cleanup(){
      disposed=true;
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange',checkSession);
      window.removeEventListener('online',checkSession);
      clearInterval(timer);
      if(native && document.fullscreenElement===root) document.exitFullscreen().catch(()=>{});
    };
    dialog.onclose=cleanup;
    document.addEventListener('visibilitychange',checkSession);
    window.addEventListener('online',checkSession);
    dialog.showModal();
    checkSession();
    if(native && root.requestFullscreen) root.requestFullscreen().catch(()=>{});
  }
