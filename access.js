(()=>{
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
const el=id=>document.getElementById(id)
const origin='https://aura-tv-cms.dev-ryzn.workers.dev'
const login=el('credentials'),activation=el('activation'),message=el('gateMessage')
const accounts=new Map()
let selected,user,opened=false,locked=false,timer,checking=false
function busy(state){
 for(const button of document.querySelectorAll('#welcome button:not(#seePass)'))button.disabled=state
}
function price(paid){
 el('offerPrice').textContent=paid?'Aura TV e Aura Music con Aura+':'Aura TV e Aura Music gratis fino al 9 gennaio 2027'
 el('offerNote').textContent=paid?'Un solo abbonamento a 3,99 € al mese.':'Dal 10 gennaio, un solo abbonamento a 3,99 € al mese.'
 document.querySelector('.googleArea').hidden=paid
}
const paidAt=Date.parse('2027-01-10T00:00:00+01:00')
let offerTimer,seasonTimer,seasonActive=false,removeSeason
function updateOffer(){
 if(!el('welcome'))return
 const left=paidAt-Date.now()
 price(left<=0)
 if(left>0)offerTimer=setTimeout(updateOffer,Math.min(left,3600000))
}
updateOffer()
function endSeason(){
 clearTimeout(seasonTimer)
 seasonActive=false
 if(!window.auraSession?.festive)return
 window.auraSession.festive=false
 removeSeason?.()
 removeSeason=null
 window.dispatchEvent(new Event('aura:season-end'))
}
// The same server clock and entitlement that control free access control the theme.
function season(data){
 const left=data.free===true?Math.min(data.until,paidAt)-data.now:0
 if(!(left>0))return endSeason()
 if(opened&&!seasonActive)return
 seasonActive=true
 clearTimeout(seasonTimer)
 seasonTimer=setTimeout(endSeason,Math.min(left,2147483647))
}
function lock(){
 if(locked)return
 locked=true
 endSeason()
 document.documentElement.style.visibility='hidden'
 document.querySelectorAll('video,audio').forEach(v=>v.pause())
 document.querySelectorAll('iframe').forEach(f=>f.remove())
 location.reload()
}
async function logout(){
 clearTimeout(timer)
 localStorage.removeItem('auraTV:account')
 await Promise.allSettled([...accounts.values()].map(auth=>auth.signOut()))
 lock()
}
async function api(url,options={}){
 const u=new URL(url,location.href)
 if(u.origin!==origin)return fetch(url,options)
 if(!user||locked||selected?.currentUser?.uid!==user.uid)throw Error('session')
 const headers=new Headers(options.headers)
 headers.set('Authorization','Bearer '+await user.getIdToken())
 const r=await fetch(u,{...options,headers,cache:'no-store',redirect:'error',credentials:'omit'})
 if(opened&&[401,403].includes(r.status))lock()
 return r
}
async function boot(){
 const styles=document.createElement('link')
 styles.rel='stylesheet'
 styles.href='cinema.css?v=46c'
 await new Promise((ok,fail)=>{styles.onload=ok;styles.onerror=fail;document.head.append(styles)})
 if(locked||!selected.currentUser)return
 clearTimeout(offerTimer)
 window.auraSession={api,logout,auth:selected,user,festive:seasonActive}
 const app=el('cinemaApp')
 document.body.append(app.content)
 app.remove()
 el('welcome').remove()
 for(const path of ['posters','library','sheets','cinema','live','navigation','remote']){
   if(locked)return
   const script=document.createElement('script')
   script.src=path+'.js?v=46c'
   await new Promise((ok,fail)=>{script.onload=ok;script.onerror=fail;document.body.append(script)})
   if(path==='cinema'&&seasonActive){
     import('./feste.mjs?v=46c').then(({decorate})=>{
       if(seasonActive&&!locked)removeSeason=decorate()
     }).catch(()=>console.warn('Tema natalizio non disponibile.'))
   }
 }
}
async function check(code){
 if(checking||locked)return
 checking=true
 clearTimeout(timer)
 busy(true)
 if(!opened){message.textContent='Verifica in corso…';el('retryAccess').hidden=true}
 try{
   const res=await api(origin+'/access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code}),signal:AbortSignal.timeout(12000)})
   const data=await res.json()
   if(locked)return
   if(res.status===401){await logout();return}
   if(res.status===403&&!opened){
     clearTimeout(offerTimer)
     price(true)
     login.hidden=true
     const issuer=data.reason==='issuer'
     activation.hidden=issuer
     el('gateTitle').textContent=issuer?'Accedi con Horizon':'Attiva Aura+'
     el('gateInfo').textContent=issuer?'Usa lo stesso account Horizon o Horizon ID con cui hai ottenuto la licenza.':'Inserisci il codice ricevuto da Horizon o dall’app Horizon ID per questo account.'
     el('switchAccount').hidden=false
     message.textContent=data.reason==='invalid'?'Il codice non è valido per questo account oppure la licenza è scaduta.':''
     if(!issuer)el('license').focus()
     return
   }
   if(!res.ok||!data.allowed||!Number.isFinite(data.until-data.now)||data.until<=data.now)throw Error('access')
   season(data)
   const delay=Math.min(300000,data.until-data.now)
   timer=setTimeout(()=>check(),delay)
   if(opened)return
   opened=true
   localStorage.setItem('auraTV:account',selected.app.options.projectId)
   const id=user.uid
   selected.onAuthStateChanged(current=>{if(!current||current.uid!==id)lock()})
   await boot()
 }catch{
   if(opened)return lock()
   message.textContent='Verifica non disponibile. Controlla la connessione e riprova.'
   el('retryAccess').hidden=false
   el('switchAccount').hidden=false
 }finally{checking=false;busy(false)}
}
function signInError(e){
 message.textContent=({
  'auth/popup-closed-by-user':'Accesso annullato.',
  'auth/popup-blocked':'Consenti la finestra di accesso Google o usa Horizon.',
  'auth/network-request-failed':'Connessione non disponibile. Riprova.',
  'auth/too-many-requests':'Troppi tentativi. Riprova più tardi.',
  'auth/unauthorized-domain':'Accesso Google non disponibile su questo dominio. Usa Horizon.'
 })[e.code]||'Accesso non riuscito. Controlla account, email e password.'
 busy(false)
}
async function signIn(project){
 busy(true);message.textContent=''
 try{
   selected=accounts.get(project)
   const result=project==='orion-d2c23'?await selected.signInWithPopup(new firebase.auth.GoogleAuthProvider()):
    await selected.signInWithEmailAndPassword(el('gateMail').value.trim(),el('gatePass').value)
   el('gatePass').value=''
   user=result.user
   await check()
 }catch(e){signInError(e)}
}
login.onsubmit=e=>{e.preventDefault();signIn(login.elements.issuer.value)}
el('google').onclick=()=>signIn('orion-d2c23')
el('seePass').onclick=()=>{
 const password=el('gatePass')
 password.type=password.type==='password'?'text':'password'
 el('seePass').setAttribute('aria-label',password.type==='text'?'Nascondi password':'Mostra password')
}
el('forgot').onclick=async()=>{
 if(!el('gateMail').reportValidity())return
 try{
   await accounts.get(login.elements.issuer.value).sendPasswordResetEmail(el('gateMail').value.trim())
   message.textContent='Controlla la posta per reimpostare la password.'
 }catch{message.textContent='Controlla l’indirizzo email e il tipo di account.'}
}
el('retryAccess').onclick=()=>user?check():location.reload()
el('switchAccount').onclick=logout
activation.onsubmit=e=>{e.preventDefault();const code=el('license').value;el('license').value='';check(code)}
window.addEventListener('pageshow',e=>{if(e.persisted)lock()})
document.addEventListener('visibilitychange',()=>{if(opened&&!document.hidden)check()})
async function init(){
 busy(true)
 try{
   for(const [id,config] of Object.entries({[firebaseConfig.projectId]:firebaseConfig,...projects})){
     const app=id===firebaseConfig.projectId?firebase.initializeApp(config):firebase.initializeApp(config,id)
     accounts.set(id,app.auth())
   }
   const id=localStorage.getItem('auraTV:account')||firebaseConfig.projectId
   selected=accounts.get(id)||accounts.get(firebaseConfig.projectId)
   user=await new Promise((resolve,reject)=>{
     const off=selected.onAuthStateChanged(value=>{off();resolve(value)},reject)
   })
   if(user)await check()
   else busy(false)
 }catch{
   message.textContent='Servizio di accesso non disponibile. Riprova.'
   el('retryAccess').hidden=false;el('retryAccess').disabled=false
 }
}
init()
})()
