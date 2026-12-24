'use strict'
const get=id=>document.getElementById(id)
const base='https://aura-tv-cms.dev-ryzn.workers.dev/admin/'
let mode='paste',preview=null,account=null,timer,auth,version=0
function notify(message){
 clearTimeout(timer)
 get('message').textContent=message
 get('message').hidden=!message
 timer=setTimeout(()=>{get('message').hidden=true},8500)
}
function error(e){
 if(!e.code)return notify(e.message||'Riprova tra poco.')
 const hints={'auth/popup-closed-by-user':'Accesso annullato.','auth/unauthorized-domain':'Il dominio www.auratv.it non è abilitato in Firebase Authentication.','auth/operation-not-allowed':'Metodo non abilitato in Firebase. Prova con Google.','auth/popup-blocked':'Consenti la finestra di accesso per Aura TV.'}
 notify(hints[e.code]||'Accesso non riuscito. Verifica le credenziali e la connessione.')
}
async function busy(button,fn){
 if(button.disabled)return
 button.disabled=true
 try{await fn()}catch(e){error(e)}finally{button.disabled=false}
}
async function api(action,data={}){
 const user=account
 if(!user)throw Error('Accedi di nuovo.')
 const token=await user.getIdToken()
 const res=await fetch(base+action,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(user!==account)throw Error('Sessione terminata.')
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Servizio temporaneamente non disponibile.')
 return result
}
function reset(){
 version++;preview=null;get('preview').hidden=true;get('items').replaceChildren()
}
function element(tag,text){
 const node=document.createElement(tag);node.textContent=text;return node
}
async function sources(){
 const data=await api('sources')
 const box=get('sources')
 box.replaceChildren()
 if(!data.sources.length)box.append(element('p','Non hai ancora importato liste.'))
 for(const row of data.sources){
   const item=document.createElement('article')
   item.dataset.live=String(!!row.published)
   item.append(element('small',row.published?'Pubblicata':'Bozza privata'),element('h3',row.name),
     element('p',row.count+(row.kind==='tv'?' canali TV · ':' film · ')+new Date(row.updated).toLocaleString('it-IT')+(row.auto?' · Automatica':'')))
   if(row.issue)item.append(element('p',row.issue))
   const actions=document.createElement('div')
   actions.className='actions'
   const list=document.createElement('ol')
   list.hidden=true
   const review=element('button','Vedi titoli')
   review.onclick=()=>busy(review,async()=>{
     if(list.hidden){
       const data=await api('review',{id:row.id})
       list.replaceChildren(...data.movies.map(m=>element('li',[m.title,m.year,m.genre].filter(Boolean).join(' · '))))
     }
     list.hidden=!list.hidden
     review.textContent=list.hidden?'Vedi titoli':'Nascondi titoli'
   })
   item.append(list)
   actions.append(review)
   const add=(name,action,options={},warning='')=>{
     const button=element('button',name)
     button.onclick=()=>busy(button,async()=>{
       if(warning&&!confirm(warning))return
       await api(action,{id:row.id,...options})
       await sources();notify('Raccolta aggiornata.')
     })
     actions.append(button)
   }
   add(row.published?'Ritira':'Pubblica','publish',{publish:!row.published},row.published?'Ritirare la raccolta dalla sezione Film?':'Pubblicare questi contenuti e i relativi link di riproduzione su Aura TV?')
   if(row.linked){
    add('Sincronizza','sync',{},row.published?'Applicare alla raccolta pubblica i dati aggiornati della fonte?':'')
    add(row.auto?'Ferma aggiornamenti':'Attiva aggiornamenti','auto',{auto:!row.auto},row.auto?'':'Gli aggiornamenti della fonte saranno pubblicati automaticamente quando la raccolta è online. Continuare?')
   }
   add('Elimina','remove',{},'Eliminare definitivamente la raccolta «'+row.name+'»?')
   item.append(actions);box.append(item)
 }
}
document.querySelectorAll('[data-tab]').forEach(button=>{
 button.onclick=()=>{
  mode=button.dataset.tab
  for(const name of ['paste','upload','link'])get(name).hidden=mode!==name
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  reset()
 }
})
function updateKind(){
 const tv=get('kind').value==='tv'
 get('source').placeholder=tv?'#EXTM3U\n#EXTINF:-1 group-title="TV",Canale\nhttps://media.example.org/canale.m3u8':'https://video.example.org/catalogo.json'
 get('format').textContent=tv?'Usa una playlist M3U con nomi, gruppi e loghi dei canali TV.':'Uno o più indirizzi HTTPS di cataloghi, uno per riga, oppure una lista di link video diretti.'
 reset()
}
get('kind').onchange=updateKind
get('import').oninput=reset
get('import').onsubmit=e=>{
 e.preventDefault()
 busy(get('import').querySelector('[type=submit]'),async()=>{
  reset()
  const at=version,input={kind:get('kind').value}
  if(mode==='link'){
    input.url=get('url').value.trim()
    if(!input.url)throw Error('Inserisci l’indirizzo della lista.')
  }else if(mode==='upload'){
    const file=get('file').files[0]
    if(!file||file.size>1500000)throw Error('Scegli un file fino a 1,5 MB.')
    input.text=await file.text()
  }else input.text=get('source').value
  const {movies,skipped}=await api('preview',input)
  if(at!==version)return
  preview={movies,kind:input.kind,url:input.url||'',auto:mode==='link'&&get('auto').checked,name:get('name').value.trim()}
  get('count').textContent=movies.length+(input.kind==='tv'?' canali TV · ':' film · ')+skipped+' voci escluse'
  get('items').replaceChildren(...movies.map(m=>element('li',[m.title,m.year,m.genre].filter(Boolean).join(' · '))))
  get('preview').hidden=false;get('preview').scrollIntoView({block:'nearest'})
 })
}
get('save').onclick=()=>busy(get('save'),async()=>{
 if(!preview)return
 await api('save',preview)
 get('import').reset();updateKind();await sources()
 notify('Bozza salvata. Seleziona Pubblica per mostrarla su Aura TV.')
})
function start(){
 if(!window.firebase||!firebase.auth){notify('Firebase non disponibile. Ricarica la pagina.');return}
 firebase.initializeApp(firebaseConfig)
 auth=firebase.auth()
 get('google').disabled=false
 get('google').onclick=()=>busy(get('google'),async()=>{
   const provider=new firebase.auth.GoogleAuthProvider()
   provider.setCustomParameters({prompt:'select_account'})
   await auth.signInWithPopup(provider)
 })
 get('credentials').onsubmit=e=>{
   e.preventDefault()
   const form=e.target
   busy(form.querySelector('button'),async()=>{
     try{await auth.signInWithEmailAndPassword(form.elements.email.value.trim(),form.elements.password.value)}
     finally{form.elements.password.value=''}
   })
 }
 get('logout').onclick=()=>auth.signOut().catch(error)
 auth.onAuthStateChanged(async user=>{
   account=user;get('import').reset();updateKind();get('sources').replaceChildren()
   get('workspace').hidden=true;get('login').hidden=false;get('logout').hidden=!user
   if(!user)return
   if(!user.emailVerified||user.email?.toLowerCase()!=='dev@infohorizon.it'){
      notify('Serve l’account amministratore con email verificata.');return
   }
   try{
    await sources()
    if(account===user){get('login').hidden=true;get('workspace').hidden=false;notify('')}
   }catch(e){error(e)}
 })
}
start()
