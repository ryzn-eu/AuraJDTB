/* The same BEAM manifest and channel allowlist as the Android app.
   Only read the src. Never insert downloaded markup into the site. */
(()=>{
 const manifest='https://raw.githubusercontent.com/ryzn-eu/hubsoft-ios/main/ipa/beam.html'
 const channel='https://beamstream.gg/76639a48-3792-464d-b309-66497d7ccd54'
 const base=channel+'/embed/'
 const status='https://aura-tv-live.dev-ryzn.workers.dev/status'
 const valid=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id)
 const screen=$('#screenBox'),message=$('#liveStatus')
 let current=read('broadcastID',null),pending=null
 if(!valid(current))current=null
 function parse(html){
   if(!html||html.length>8192)return null
   const m=html.match(/^\s*<iframe\b[^>]*?\s+src\s*=\s*(['"])([^'"]+)\1[^>]*>\s*<\/iframe>\s*$/i)
   if(!m)return null
   const src=m[2].trim()
   if(!src.startsWith(base))return null
   const id=src.slice(base.length).split('?')[0]
   return valid(id)?id:null
 }
 async function request(url){
   const controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),7000)
   try{
     const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal})
     if(!r.ok)return ''
     const body=await r.text()
     return body.length<=8192?body:''
   } catch{return ''}finally{clearTimeout(timer)}
 }
 function setFrame(force=false){
   if(!liveBox.open)return
   const old=screen.querySelector('iframe')
   if(!current){
     if(old)old.remove()
     message.hidden=false
     message.textContent=liveState==='off'?'La diretta è terminata. Il player si riaprirà quando il canale tornerà in onda.':
        liveState==='unknown'?'Segnale non disponibile. Riprova con il pulsante di ricarica.':'Collegamento alla diretta…'
     return
   }
   if(!force && old && old.src===base+current)return
   if(old)old.remove()
   message.hidden=false;message.textContent='Collegamento alla diretta…'
   const iframe=document.createElement('iframe')
   iframe.title='Horizon Live · BEAM player'
   iframe.allow='autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope'
   iframe.allowFullscreen=true
   iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation')
   iframe.referrerPolicy='strict-origin-when-cross-origin'
   iframe.onload=()=>{if(iframe.isConnected)message.hidden=true}
   iframe.src=base+current
   screen.appendChild(iframe)
 }
 async function resolve(){
   const configured=parse(await request(manifest+'?t='+Date.now()))
   let state='manual',id=configured
   if(!configured){
     let data
     try{data=JSON.parse(await request(status))}catch{}
     if(data?.live===true&&valid(data.id)){id=data.id;state='on'}
     else if(data?.live===false){id=null;state='off'}
     else {id=current;state='unknown'}
   }
   if(liveState!==state){
     liveState=state
     document.body.dataset.broadcast=state
     paintLive()
   }
   if(current!==id){current=id;write('broadcastID',id)}
 }
 async function refresh(force=false){
   if(!pending)pending=resolve().finally(()=>{pending=null})
   await pending
   setFrame(force)
 }
 const radioButton=$('#auraRadio'),controls=$('#beamControls')
 controls.onclick=()=>{
   const covered=liveBox.classList.toggle('radioMode')
   controls.textContent=covered?'Controlli BEAM':'Torna alla copertina'
 }
 radioButton.onclick=()=>{
   if(window.firebase?.apps?.length&&firebase.auth().currentUser)return openLive(true)
   showControl()
   $('#control h2').textContent='AURADIO'
   $('#state').textContent=window.firebase?.apps?.length?'Accedi con Google per ascoltare la stazione privata.':'Accesso momentaneamente non disponibile. Riprova tra poco.'
   control.addEventListener('close',()=>{$('#control h2').textContent='Telecomando'},{once:true})
 }
 function openLive(radio=false){
   liveBox.classList.toggle('radioMode',radio)
   controls.hidden=!radio
   controls.textContent='Controlli BEAM'
   $('#live strong').textContent=radio?'AURADIO':'Horizon Live'
   liveBox.setAttribute('aria-label',radio?'AURADIO':'Horizon Live')
   hide(story);show(liveBox)
   setFrame()
   refresh()
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-live]'))openLive()})
 $('#refreshLive').onclick=()=>refresh(true)
 $('#supportLive').onclick=()=>{
   $('#liveHelp').hidden=!$('#liveHelp').hidden
   $('#supportLive').setAttribute('aria-expanded',String(!$('#liveHelp').hidden))
 }
 liveBox.onclose=()=>{
   screen.querySelector('iframe')?.remove()
   $('#liveHelp').hidden=true
   $('#supportLive').setAttribute('aria-expanded','false')
   liveBox.classList.remove('large')
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 window.addEventListener('online',()=>refresh())
 setInterval(()=>{if(!document.hidden&&(liveBox.open||view==='Home'))refresh()},30000)
 refresh()
})()
