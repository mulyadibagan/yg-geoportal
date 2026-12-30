'use strict';
window.YGWatchQR=function(grid,render,sessionId,retireQR,request=window.fetch.bind(window)){
    let phase='pre',visible=false,native=false;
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
    const current=()=>!disposed && grid.isConnected;
    function hide(message='QR disembunyikan. Menunggu verifikasi sesi…'){
      if(!visible && grid.textContent===message)return;
      visible=false;
      grid.querySelectorAll('a[download]').forEach(a=>URL.revokeObjectURL(a.href));
      grid.textContent=message;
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
      if(!visible){
        grid.textContent='';
        render(openQR);
        visible=true;
      }
      if(dialog.open)showImage();
    }
    function showImage(){
      if(image.hidden)display(phase);
      image.hidden=false;
      change.disabled=false;
    }
    heading.style.marginBlock='auto';
    hide('Memeriksa status sesi…');
    change.onclick=()=>Date.now()<deadline ? display(phase==='pre'?'post':'pre') : hide();
    document.getElementById('qr-close').onclick=()=>dialog.close();
    const root=document.documentElement;
    function openQR(p){
      if(!current() || !visible || Date.now()>=deadline){hide();return}
      phase=p;
      display(phase);
      image.hidden=false;
      change.disabled=false;
      native=window.top===window && document.fullscreenEnabled && !document.fullscreenElement;
      dialog.showModal();
      if(native && root.requestFullscreen)root.requestFullscreen().catch(()=>{});
    }
    grid.addEventListener('click',event=>{
      if(!visible || Date.now()>=deadline){event.preventDefault();event.stopPropagation();hide()}
    },true);
    let busy=false;
    async function checkSession(){
      if(!current()){cleanup();return}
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
    grid.stopQR=cleanup;
    function cleanup(){
      disposed=true;
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange',checkSession);
      window.removeEventListener('online',checkSession);
      clearInterval(timer);
    }
    dialog.onclose=()=>{
      if(dialog.open)return;
      image.hidden=true;
      image.removeAttribute('src');
      if(native && document.fullscreenElement===root) document.exitFullscreen().catch(()=>{});
    };

    document.addEventListener('visibilitychange',checkSession);
    window.addEventListener('online',checkSession);
    checkSession();
  }
