'use strict'
const icons={"Headphones":"<path d=\"M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3\"/>","Sparkles":"<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"/><path d=\"M20 2v4\"/><path d=\"M22 4h-4\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/>","Crown":"<path d=\"M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z\"/><path d=\"M5 21h14\"/>","CheckCircle2":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>","MessageCircle":"<path d=\"M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719\"/>","Clock3":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>","Play":"<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>","KeyRound":"<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\"/><circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>","ChevronLeft":"<path d=\"m15 18-6-6 6-6\"/>","UserRound":"<circle cx=\"12\" cy=\"8\" r=\"5\"/><path d=\"M20 21a8 8 0 0 0-16 0\"/>","ArrowUp":"<path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/>","ArrowRight":"<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>","ArrowUpRight":"<path d=\"M7 7h10v10\"/><path d=\"M7 17 17 7\"/>","ShieldCheck":"<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/><path d=\"m9 12 2 2 4-4\"/>","LockKeyhole":"<circle cx=\"12\" cy=\"16\" r=\"1\"/><rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M7 10V7a5 5 0 0 1 10 0v3\"/>","RefreshCw":"<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>","Settings":"<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>","AudioLines":"<path d=\"M2 10v3\"/><path d=\"M6 6v11\"/><path d=\"M10 3v18\"/><path d=\"M14 8v7\"/><path d=\"M18 5v13\"/><path d=\"M22 10v3\"/>","Ellipsis":"<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>","Disc3":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M6 12c0-1.7.7-3.2 1.8-4.2\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M18 12c0 1.7-.7 3.2-1.8 4.2\"/>"}
const projects={
  "horizongls": {
    "apiKey": "AIzaSyBJjhL9-d-2QMKDYviV7KfYhUOHWDAoasU",
    "authDomain": "horizongls.firebaseapp.com",
    "projectId": "horizongls",
    "databaseURL": "https://horizongls-default-rtdb.europe-west1.firebasedatabase.app"
  },
  "horizon-id-core": {
    "apiKey": "AIzaSyD8_itwMJwjLSftJaFJ6ztQN-B6WSBORoo",
    "authDomain": "horizon-id-core.firebaseapp.com",
    "projectId": "horizon-id-core",
    "databaseURL": "https://horizon-id-core-default-rtdb.europe-west1.firebasedatabase.app"
  }
}
const service='https://aura-tv-cms.dev-ryzn.workers.dev/music/'
const q=new URLSearchParams(location.search)
let mode=q.get('view')||'account'
const embed=['stats','beat'].includes(mode)
const app=document.getElementById('app')
const I=(n,s=17)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="'+(['Play','Sparkles'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+icons[n]+'</svg>'
const esc=v=>String(v??'').replace(/[<>"'&]/g,k=>'&#'+k.charCodeAt(0)+';')
const read=(k,f=null)=>{try{return JSON.parse(localStorage.getItem('am91:'+k))??f}catch{return f}}
const save=(k,v)=>localStorage.setItem('am91:'+k,JSON.stringify(v))
const account=()=>read('account')
const uid=()=>account()?.id||'guest'
const prefs=()=>read('prefs:'+uid(),{ai:false,sync:false,history:true})
const night=matchMedia('(prefers-color-scheme: dark)')
const theme=()=>document.body.className=(night.matches?'dark ':'')+(embed?'inline-mode':'')
theme();night.addEventListener?.('change',theme)
const device=read('device')||crypto.randomUUID()
save('device',device)
let commands=Promise.resolve()
const native=(cmd,value='')=>{
 if(!['back','settings','account','chat','artist','source','gate','open','stats','user','play','switch','tracker'].includes(cmd))return
 const message=cmd+'/'+encodeURIComponent(value)
 if(window.webkit?.messageHandlers?.aura)window.webkit.messageHandlers.aura.postMessage(message)
 else if(q.get('app')==='android')commands=commands.then(()=>new Promise(next=>{location.href='auramusic://'+message;setTimeout(next,60)}))
 else if(['chat','account'].includes(cmd))location.href='?view='+cmd
 else if(cmd==='artist')location.href='https://pl-globalaura.com/artist/'
 else if(cmd==='back')history.back()
}
let hide,paidAt=Date.parse('2027-01-10T00:00:00+01:00'),skew=0
let tracks=[],seconds=0,taste='',fav='',favMs=0,selection,busy=false,rechecking=false,linking=false,chosen=false
let messages=[],artistInfo,artistBusy=false,session=read('session:'+uid(),{}),synced=0
const now=()=>Date.now()+skew
const toast=t=>{let e=document.getElementById('notice');e.hidden=false;e.textContent=t;clearTimeout(hide);hide=setTimeout(()=>e.hidden=true,4800)}
const delay=ms=>AbortSignal.timeout?AbortSignal.timeout(ms):undefined
async function post(url,data,bearer){
 const r=await fetch(url,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(data),signal:delay(21000)})
 const result=await r.json()
 if(!r.ok)throw Object.assign(Error(typeof result.error==='string'?result.error:'Controlla le credenziali o riprova più tardi.'),{status:r.status})
 return result
}
function firebase(project,action,data){
 return post('https://identitytoolkit.googleapis.com/v1/accounts:'+action+'?key='+projects[project].apiKey,data)
}
let refresh
async function token(){
 const a=account()
 if(!a)throw Error('Accedi con il tuo account.')
 if(a.exp>Date.now()+60000)return a.token
 if(!refresh)refresh=(async()=>{
   const r=await fetch('https://securetoken.googleapis.com/v1/token?key='+projects[a.project].apiKey,{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',refresh_token:a.refresh}),credentials:'omit',signal:delay(12000)})
   const x=await r.json()
   if(!r.ok||!x.id_token||uid()!==a.id){if(r.status===400&&uid()===a.id)logout();throw Error('Accedi di nuovo.')}
   save('account',{...a,token:x.id_token,refresh:x.refresh_token,exp:Date.now()+Number(x.expires_in)*1000})
   return x.id_token
 })().finally(()=>refresh=null)
 return refresh
}
const api=async(action,data={})=>post(service+action,data,await token())
function signalUser(){
 const p=prefs()
 native('user',JSON.stringify({id:uid(),history:!!p.history,ai:!!p.ai,artist:!!session.artist}))
}
function logout(){
 const id=uid()
 save('session:'+id,null);save('account',null);session={};messages=[];selection=null;artistInfo=null;tracks=[];seconds=0;synced=0;taste='';fav='';linking=false;mode=embed?mode:'account'
 signalUser();draw()
 if(now()>=paidAt)native('gate')
}
function clock(data){
 if(data.now)skew=data.now-Date.now()
 if(data.paidAt)paidAt=data.paidAt
}
async function check(code){
 if(rechecking)return
 rechecking=true
 const id=uid()
 try{
  if(!account()){
    const data=await fetch(service+'clock',{cache:'no-store',signal:delay(7500)}).then(r=>r.json())
    clock(data);session={tracker:data.tracker}
  }else{
    const data=await api('session',{code})
    if(id!==uid())return
    clock(data);session={...data,checked:Date.now()}
    save('session:'+id,session);signalUser()
    if(data.license&&mode==='gate'){native('open',String(data.license));mode='account'}
    else if(code!==undefined)toast(data.license?'Licenza attiva.':'Il codice non risulta attivo per questo account.')
    if(prefs().sync)syncTime()
    if(data.artist&&mode==='account'&&!chosen&&q.get('manual')!=='1'&&data.allowed){
     chosen=true;native('artist')
    }
  }
  if(now()>=paidAt&&!session.license)native('gate')
  else if(session.license&&mode!=='gate')native('open',String(session.license))
 }catch(e){if(!embed)toast('Verifica non disponibile. Riprova.')}
 finally{
  rechecking=false
  if(!document.activeElement?.matches('input,textarea'))draw()
  if(mode==='beat')choose()
  if(!embed&&mode!=='chat')bio()
 }
}
async function syncTime(){
 if(!account()||!prefs().sync)return
 const id=uid(),local=seconds
 try{const x=await api('sync',{device,seconds:local});if(uid()===id){synced=Math.max(0,x.total-local);updateTime()}}catch{}
}
const button=(action,label,cls='pill')=>'<button type="button" class="'+cls+'" data-action="'+action+'">'+label+'</button>'
function stats(){
 const free=now()<paidAt
 let inner
 if(session.license>now()){
  inner='<div class="spread"><em>Aura<span>+</span></em><div class="row premium ok g6">'+I('CheckCircle2',14)+'Licenza attiva</div></div><div class="spread" style="margin-top:8px"><div class="lilac tiny">Fino al '+esc(new Date(session.license).toLocaleDateString('it-IT',{timeZone:'Europe/Rome'}))+'</div>'+button('account','Gestisci ›','action')+'</div>'
 }else if(free){
  inner='<div class="spread"><em>Aura<span>+</span></em><div class="row premium g6">'+I('Crown',14)+'Premium Unlocked</div></div><div class="micro">Accesso gratuito fino al 9 gennaio 2027 incluso</div><div class="time">'+['giorni','ore','min','sec'].map((u,i)=>'<span><b data-t="'+i+'">00</b><small>'+u+'</small></span>').join('<i>:</i>')+'</div>'
 }else{
  inner='<div class="row warn g6">'+I('LockKeyhole')+'Attiva Aura+</div>'
  if(embed)inner+=button('account','Licenza o Horizon ID','horiz pill')
  else if(account())inner+='<p class="micro">'+esc(({revoked:'Licenza revocata.',suspended:'Licenza sospesa.',registry:'Registro temporaneamente non disponibile.'})[session.reason]||'Inserisci il codice emesso per questo account.')+'</p><form id="activate" class="key">'+I('KeyRound',15)+'<input autocomplete="off" placeholder="AURA-•••-•••-••" maxlength="80" aria-label="Codice Aura+" required><button>Attiva</button></form>'
 }
 return '<div class="listen" data-free="'+free+'"><div class="spread"><div><div class="row top">'+I('Headphones',15)+'Il tuo ascolto totale</div><div class="duration" id="hours"></div></div>'+(embed?button('account',I('UserRound',17)+' '+(session.artist?'Artist':'Account'),'accessProfile'):'<img class="bars" alt="" src="assets/bars.png">')+'</div><div class="license">'+inner+'</div></div>'
}
function updateTime(){
 const duration=document.getElementById('hours'),total=seconds+(prefs().sync?synced:0)
 if(duration)duration.innerHTML=Math.floor(total/3600)+' <span class="unit">h</span> '+Math.floor(total/60)%60+' <span class="unit">min</span>'
 const t=Math.max(0,Math.floor((paidAt-now())/1000))
 const vals=[Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60]
 document.querySelectorAll('[data-t]').forEach((el,i)=>el.textContent=String(vals[i]).padStart(2,'0'))
 const next=document.querySelector('[data-next]')
 if(next&&selection){
   let sec=Math.max(0,Math.ceil((selection.next-now())/60000))
   next.textContent=Math.floor(sec/60)+' h '+String(sec%60).padStart(2,'0')+' min'
   if(!sec&&!busy){selection=null;choose()}
 }
 if(document.querySelector('[data-free=true]')&&now()>=paidAt){draw();check()}
}
function header(title){
 return '<header>'+button('back',I('ChevronLeft',20),'cent')+'<span class="grow">'+title+'</span>'+button(mode==='chat'?'account':'settings',I(mode==='chat'?'UserRound':'Settings',20),'cent')+'</header>'
}
function login(){
 return '<form id="signin" class="accbody"><img class="accountlogo" alt="Aura" src="assets/orbit.png"><h2 class="cent">'+(linking?'Collega Aura Artist':'Accedi ad Aura Music')+'</h2><p style="text-align:center">'+(linking?'Verifica l’account Horizon del portale con la stessa email.':'Recupera la tua licenza Aura+ e le tue preferenze.')+'</p><label>Account<select id="project" class="field">'+(linking?'':'<option value="horizon-id-core">Horizon ID</option>')+'<option value="horizongls">Horizon</option></select></label><label>Email<input class="field" type="email" name="email" required autocomplete="username"></label><label>Password<input class="field" type="password" name="password" required autocomplete="current-password"></label><button class="pill">'+(linking?'Collega':'Accedi')+I('ArrowRight')+'</button>'+button('reset','Password dimenticata?','link')+(linking?button('cancel','Annulla','link'):'')+'</form>'
}
function profile(){
 const a=account(),p=prefs()
 if(!a||linking)return login()
 const name=a.name||a.email.split('@')[0]
 return '<section class="accbody"><div class="row g12"><div class="avatar cent">'+esc(name.slice(0,2).toUpperCase())+'</div><div class="user"><strong>'+esc(name)+'</strong><p>'+esc(a.email)+'</p></div></div><div style="margin:15px 0">'+stats()+'</div>'+button('refresh','Verifica di nuovo la licenza','link')+
 (session.artist?button('artist','Apri Aura Artist '+I('ArrowUpRight')):a.project==='horizon-id-core'?button('link','Collega un profilo Aura Artist','link'):'')+
 '<h2>Preferenze</h2><div class="accountbox">'+Object.entries({history:'Cronologia di ascolto',ai:'Personalizza Aura AI',sync:'Sincronizza gli ascolti'}).map(([k,t])=>'<label class="spread">'+t+'<input type="checkbox" data-pref="'+k+'" '+(p[k]?'checked':'')+'></label>').join('')+'<p>Se attivi Aura AI, inviamo a Groq titoli, artisti e domande per personalizzare le risposte. La sincronizzazione salva i secondi di ascolto su Cloudflare.</p></div><h2>Il tuo artista preferito</h2><div class="accountbox"><strong>'+esc(fav||'Ascolta qualche brano per iniziare')+'</strong><p>'+esc(artistInfo?.text||(fav?(p.ai?'Informazioni pubbliche in aggiornamento.':'Attiva Aura AI per scoprire di più.') :''))+'</p>'+(artistInfo?.source?button('source','Wikipedia '+I('ArrowUpRight',14),'link'):'')+'</div>'+button('chat','Apri Aura AI '+I('Sparkles'))+(session.tracker?button('tracker','Santa Tracker','link'):'')+button('logout','Esci dall’account','link')+'</section>'
}
async function bio(){
 if(!fav||!account()||!prefs().ai||artistBusy||artistInfo?.name===fav)return
 const id=uid(),name=fav
 artistBusy=true
 try{
  let data=read(id+':bio')
  if(!data||data.name!==name||data.until<now()){
    data={...await api('artist',{artist:name,consent:true}),name,until:now()+86400000}
    if(uid()===id&&prefs().ai)save(id+':bio',data)
  }
  if(id===uid()&&prefs().ai)artistInfo={...data,text:data.text||'Nessuna biografia verificata disponibile.'}
 }catch{artistInfo={name,text:'Informazioni pubbliche non disponibili.'}}
 finally{artistBusy=false;if(!linking&&mode==='account'&&!document.activeElement.matches('input'))draw()}
}
app.addEventListener('error',e=>{
 if(e.target.matches?.('.cover img')&&e.target.src.startsWith('https://i.ytimg.com/'))e.target.src='assets/orbit.png'
},true)
const cover=t=>'<img alt="" src="https://i.ytimg.com/vi/'+esc(t.id)+'/hqdefault.jpg">'
const pickTrack=t=>'<button class="pick" data-play="'+esc(t.id)+'"><div class="cover">'+cover(t)+'<span class="play cent">'+I('Play',13)+'</span></div><b>'+esc(t.title)+'</b><span>'+esc(t.artist)+'</span></button>'
function beat(){
 const prompt=!account()?'Accedi per ricevere due brani ogni sei ore.':!prefs().ai?'Attiva la personalizzazione in Account.':tracks.length<2?'Ascolta e salva altri brani per creare le tue scelte.':busy?'Sto scegliendo due brani…':'Suggerimenti non disponibili. Riprova.'
 return '<div class="beat"><div class="spread"><div class="row g9 beatlogo"><span class="orb cent" style="--s:17px">'+I('Sparkles')+'</span>Aura AI</div>'+button('chat',I('MessageCircle',14)+' Chat','ask row g6')+'</div>'+
 (selection?.tracks?.length===2?'<p class="introbeat">'+esc(selection.reason)+'</p><div class="duet">'+selection.tracks.map(pickTrack).join('')+'</div><div class="newpair row">'+I('Clock3',13)+' &nbsp;Nuovi brani tra <b data-next></b></div>':'<div class="empty col"><p>'+prompt+'</p>'+button(!account()||!prefs().ai?'account':'choose',!account()?'Accedi':!prefs().ai?'Preferenze':'Aggiorna')+'</div>')+'</div>'
}
async function choose(){
 if(mode!=='beat'||busy||!prefs().ai||!account()||tracks.length<2||selection?.next>now())return
 const id=uid();busy=true;draw()
 try{
  const result=await api('picks',{consent:true,taste,tracks})
  if(id===uid()&&prefs().ai&&result.tracks?.length===2&&Number(result.next)>now())selection=result
 }catch{}finally{
  if(id===uid()&&account()&&prefs().ai&&tracks.length>=2&&!(selection?.next>now())){
   const period=21600000, slot=Math.floor(now()/period), start=slot%tracks.length
   selection={tracks:[tracks[start],tracks[(start+1)%tracks.length]],reason:'Dalla tua libreria',next:(slot+1)*period}
  }
  busy=false
  draw()
 }
}
function chat(){
 const enabled=account()&&prefs().ai
 return '<div class="chats">'+(enabled?messages.map(m=>'<div class="msg '+m.role+'">'+esc(m.text)+'</div>').join('')+'<div class="chips col g6">'+['Perché hai scelto questi due brani?','Cosa mi consigli per correre?','Chi ascolto di più?'].map(t=>'<button data-ask="'+t+'">'+t+' '+I('ArrowUpRight',13)+'</button>').join('')+'</div>':'<p>Accedi e attiva la personalizzazione per usare la chat.</p>'+button('account','Apri Account'))+'</div>'+(enabled?'<form id="chat" class="chatInput row g6"><input maxlength="380" required class="field" aria-label="Messaggio" placeholder="Chiedi a Aura AI…"><button class="pill" '+(busy?'disabled':'')+'>'+I('ArrowUp')+'</button></form>':'')
}
async function ask(question){
 if(!question||busy||!account()||!prefs().ai)return
 const id=uid();busy=true;messages.push({role:'you',text:question});draw()
 try{
  const reply=await api('chat',{consent:true,question,taste:taste+' '+(read('last:'+id,'')||''),context:messages.slice(-6,-1).map(m=>m.role+': '+m.text).join('\n')})
  if(id===uid()&&prefs().ai)messages.push({role:'bot',text:reply.text})
 }catch(e){toast(e.message)}finally{busy=false;draw()}
}
function draw(){
 if(embed)app.innerHTML=mode==='stats'?stats():beat()
 else app.innerHTML=header(mode==='chat'?'Aura AI':session.artist?'Aura Artist':'Account')+(mode==='chat'?chat():profile())
 updateTime()
 if(mode==='chat')window.scrollTo(0,document.body.scrollHeight)
 if(selection)save('last:'+uid(),selection.tracks.map(t=>t.title+' di '+t.artist).join(', '))
}
app.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target
 if(form.id==='chat')return ask(form.querySelector('input').value.trim())
 if(form.id==='activate')return check(form.querySelector('input').value.trim())
 if(form.id!=='signin')return
 const btn=form.querySelector('button');btn.disabled=true
 try{
  const project=form.querySelector('select').value
  const x=await firebase(project,'signInWithPassword',{email:form.elements.email.value.trim(),password:form.elements.password.value,returnSecureToken:true})
  form.elements.password.value=''
  if(!x.idToken||!x.localId)throw Error('Accesso non disponibile per questo account.')
  if(linking){
    await api('link',{horizon:x.idToken});linking=false;chosen=false
  }else{
    save('account',{id:project+':'+x.localId,email:x.email,name:x.displayName||'',project,token:x.idToken,refresh:x.refreshToken,exp:Date.now()+Number(x.expiresIn)*1000})
    session={};seconds=0;tracks=[];fav='';taste='';synced=0;signalUser()
  }
  await check();draw()
 }catch(err){toast(err.message)}
 finally{btn.disabled=false}
})
app.addEventListener('change',e=>{
 const k=e.target.dataset.pref
 if(!k)return
 const p={...prefs(),[k]:e.target.checked}
 save('prefs:'+uid(),p)
 if(!p.ai){
   artistInfo=null;selection=null;messages=[];save(uid()+':bio',null);save('last:'+uid(),null)
   if(account())api('forget').catch(()=>{})
 }
 if(p.sync)syncTime()
 signalUser();draw();bio()
})
app.addEventListener('click',async e=>{
 const btn=e.target.closest('button')
 if(!btn){if(embed&&mode==='stats')native('account');return}
 const {action:a,play,ask:query}=btn.dataset
 if(play&&/^[-\w]{11}$/.test(play))return native('play',play)
 if(query)return ask(query)
 if(a==='reset'){
  const f=document.getElementById('signin')
  if(!f.elements.email.reportValidity())return
  try{await firebase(f.querySelector('select').value,'sendOobCode',{requestType:'PASSWORD_RESET',email:f.elements.email.value.trim()});toast('Controlla la casella email.')}catch{toast('Verifica l’email e riprova.')}
 }else if(a==='logout')logout()
 else if(a==='source')native('source',artistInfo?.source||'')
 else if(a==='choose')choose()
 else if(a==='refresh')check()
 else if(a==='link'||a==='cancel'){linking=a==='link';draw()}
 else if(a==='chat'||a==='account'){
   if(embed)native(a)
   else {mode=a;draw();window.scrollTo(0,0)}
 }else if(a==='back'&&mode==='gate')toast('Attiva Aura+ per continuare.')
 else if(a)native(a)
})
let previous=''
window.auraData=data=>{
 if(data.id!==uid()){signalUser();return}
 seconds=Math.max(0,Math.floor(data.seconds||0))
 const incoming=Array.isArray(data.tracks)?data.tracks.filter(t=>/^[-\w]{11}$/.test(t.id)&&t.title).slice(0,75):[]
 tracks=incoming
 if(prefs().ai){
  taste=String(data.taste||'').slice(0,480)+' · Artista preferito: '+(data.fav||'')+' · '+Math.floor(seconds/60)+' minuti'
 }
 if(fav!==data.fav){fav=String(data.fav||'');artistInfo=null;if(!embed&&!linking&&mode==='account'&&account()&&!document.activeElement.matches('input')){draw();bio()}}
 if(mode==='beat'&&previous!==tracks.map(t=>t.id).join(',')){previous=tracks.map(t=>t.id).join(',');choose()}
 updateTime()
}
window.addEventListener('storage',e=>{
 if(e.key==='am91:account'||e.key==='am91:prefs:'+uid()){
   if(e.key==='am91:account'&&JSON.parse(e.oldValue||'null')?.id===account()?.id)return
   session=read('session:'+uid(),{});messages=[];selection=null;artistInfo=null;tracks=[];seconds=0;synced=0;fav='';previous='';taste='';signalUser();draw();check()
 }
 if(e.key==='am91:session:'+uid()){session=read('session:'+uid(),{});if(embed)draw()}
})
setInterval(updateTime,1000)
setInterval(()=>{if(!document.hidden&&mode!=='chat'&&!linking&&!document.activeElement.matches('input,select'))check()},120000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
window.auraResume=()=>{session=read('session:'+uid(),{});signalUser();check()}
draw();signalUser();check()
