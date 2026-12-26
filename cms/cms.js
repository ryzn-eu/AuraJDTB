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
 const hints={'auth/operation-not-allowed':'Accesso con email e password non abilitato in Firebase.','auth/too-many-requests':'Troppi tentativi. Riprova più tardi.','auth/network-request-failed':'Connessione non disponibile. Riprova tra poco.'}
 notify(hints[e.code]||'Accesso non riuscito. Verifica le credenziali e la connessione.')
}
async function busy(button,fn){
 if(button.disabled)return
 button.disabled=true
 try{await fn()}catch(e){error(e)}finally{button.disabled=false}
}
async function api(action,data={},signal){
 const user=account
 if(!user)throw Error('Accedi di nuovo.')
 const token=await user.getIdToken()
 const res=await fetch(base+action,{signal,method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(user!==account)throw Error('Sessione terminata.')
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Servizio temporaneamente non disponibile.')
 return result
}
function reset(){
 version++;preview=null;get('channelsAuto').hidden=true;get('library').replaceChildren();get('save').hidden=false;get('preview').hidden=true;get('items').replaceChildren()
}
function element(tag,text){
 const node=document.createElement(tag);node.textContent=text;return node
}
let allSources=[],builtins=[]
fetch('/stations.json').then(r=>r.json()).then(rows=>{builtins=rows;showDefaults()}).catch(()=>{})
function showDefaults(){
 const kind=get('kind').value
 get('included').hidden=kind==='film'
 get('builtins').textContent=builtins.filter(r=>r.kind===kind).map(r=>r.title).join(' · ')
}
let sharedArchive=null
async function sources(){
 const data=await api('sources')
 sharedArchive=data.archive
 allSources=data.sources
 drawSources()
}
const panels=new Set()
function drawSources(){
 for(const controller of panels)controller.abort()
 panels.clear()
 const data={sources:allSources.filter(row=>(row.kind||'film')===get('kind').value)}
 const box=get('sources')
 box.replaceChildren()
 if(get('kind').value==='film'&&sharedArchive?.count)box.append(element('p','Archivio condiviso GuardaPlay · '+sharedArchive.count.toLocaleString('it-IT')+' schede indicizzate. Il player viene controllato all’apertura della scheda.'))
 if(!data.sources.length)box.append(element('p','Non hai ancora importato liste.'))
 for(const row of data.sources){
   const item=document.createElement('article')
   item.dataset.live=String(!!row.published)
   item.append(element('small',row.published?'Pubblicata':'Bozza privata'),element('h3',row.name),
     element('p',row.count+(row.kind==='radio'?' stazioni · ':row.kind==='tv'?' canali TV · ':' film · ')+new Date(row.updated).toLocaleString('it-IT')+(row.auto?' · Automatica':'')))
   if(row.issue)item.append(element('p',row.issue))
   const actions=document.createElement('div')
   actions.className='actions'
   const list=document.createElement('ol')
   list.hidden=true
   const review=element('button','Vedi titoli')
   review.onclick=()=>busy(review,async()=>{
     if(list.hidden){
       const data=await api('review',{id:row.id})
       list.replaceChildren(...data.movies.map(m=>element('li',[m.title,m.year,m.pending?'Catalogato':m.genre,m.language].filter(Boolean).join(' · '))))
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
    add('Sincronizza catalogo','sync',{},row.published?'Applicare alla raccolta pubblica i dati aggiornati della fonte?':'')
    add(row.auto?'Ferma aggiornamenti':'Attiva aggiornamenti','auto',{auto:!row.auto},row.auto?'':'Gli aggiornamenti della fonte saranno pubblicati automaticamente quando la raccolta è online. Continuare?')
   }
   add('Elimina','remove',{},'Eliminare definitivamente la raccolta «'+row.name+'»?')
   item.append(actions)
   if(row.kind==='film'){
     const label=element('label','Lingua della lista')
     const language=get('language').cloneNode(true)
     language.removeAttribute('id')
     language.value=row.languageFilter||'all'
     label.append(language)
     const apply=element('button','Applica filtro')
     apply.onclick=()=>busy(apply,async()=>{
       const result=await api('language',{id:row.id,filter:language.value})
       await sources()
       notify(result.visible+' titoli inclusi dal filtro.')
     })
     const diagnostic=element('button','Visualizza diagnostica'),box=element('div','')
     box.hidden=true
     box.className='diagnostics'
     let controller
     diagnostic.onclick=()=>busy(diagnostic,async()=>{
       if(!box.hidden){
         controller.abort()
         panels.delete(controller)
         box.hidden=true
         box.replaceChildren()
         diagnostic.textContent='Visualizza diagnostica'
         return
       }
       controller=new AbortController()
       panels.add(controller)
       const {panel}=await import('./diagnostics.mjs?v=39')
       await panel(box,row,api,controller.signal)
       box.hidden=false
       diagnostic.textContent='Chiudi diagnostica'
     })
     item.append(label,apply,diagnostic,box)
   }
   box.append(item)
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
 const kind=get('kind').value,tv=kind==='tv',radio=kind==='radio'
 document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)))
 get('languageRow').hidden=tv||radio
 get('webNote').hidden=tv||radio
 get('importTitle').textContent=radio?'Radio · Playlist M3U':tv?'TV · Playlist M3U':'Cinema · Film Veezie.st'
 get('sourcesTitle').textContent=radio?'Le tue radio':tv?'Le tue liste TV':'Le tue liste film'
 showDefaults()
 drawSources()
 get('source').placeholder=radio?'#EXTM3U\n#EXTINF:-1,Radio\nhttps://media.example.org/live.mp3':tv?'#EXTM3U\n#EXTINF:-1 group-title="TV",Canale\nhttps://media.example.org/canale.m3u8':'https://video.example.org/catalogo.json'
 get('auto').disabled=false
 get('format').textContent=radio?'Importa una playlist M3U di radio con flussi audio HTTPS, MP3, AAC o HLS.':tv?'Usa una playlist M3U con nomi, gruppi e loghi dei canali TV.':'Videoteca dei canali · Siti, cataloghi e video HTTPS.'
 reset()
}
const drafts={}
let section='film'
document.querySelectorAll('[data-kind]').forEach(button=>button.onclick=()=>{
 const fields=['name','url','source']
 drafts[section]=fields.map(id=>get(id).value)
 section=button.dataset.kind
 fields.forEach((id,i)=>get(id).value=drafts[section]?.[i]||'')
 get('file').value=''
 get('kind').value=section
 updateKind()
})
get('kind').onchange=updateKind
get('import').oninput=e=>{if(!['autoWeb','language'].includes(e.target.id))reset()}
function library(channels){
 const session=preview,box=get('library')
 session.cards=channels.flatMap(c=>c.titles||[])
 const update=()=>{
   get('save').hidden=!session.movies.length&&!session.cards.length
   get('count').textContent=(session.movies.length+session.cards.length)+' titoli da salvare · '+session.movies.length+' con link da verificare · '+session.cards.length+' schede senza video confermato'
 }
 update()
 for(const channel of channels){
   const {host,url,issue,titles=[],directCount=0}=channel
   const group=element('details',''),summary=element('summary',host+' · '+(issue||[titles.length?titles.length+(titles.length===1?' scheda':' schede'):'',directCount?directCount+' link video':''].filter(Boolean).join(' · ')||'Nessuna scheda'))
   group.append(summary);box.append(group)
   if(url){
     const link=element('a','Apri sito ↗')
     link.href=url;link.target='_blank';link.rel='noopener noreferrer'
     group.append(link)
   }
   if(!titles.length)continue
   const batch=element('button','Controlla video diretti'),progress=element('p','')
   group.append(batch,progress)
   let checked=0,added=0,running=false
   const tasks=titles.map(({title,page,poster})=>{
     const row=element('div',''),link=element('a',title+' ↗'),check=element('button','Controlla video diretto'),note=element('small','')
     link.href=page;link.target='_blank';link.rel='noopener noreferrer'
     row.append(link,check,note);group.append(row)
     const run=async()=>{
       if(check.disabled||session!==preview)return
       check.disabled=true;note.textContent='Verifica in corso…'
       try{
         const result=await api('resolve',{page})
         if(session!==preview)return
         if(result.episode){
           note.textContent=result.episode+' · '+(result.issue||(result.found?result.found+' link da provare':result.blocked?'Accesso negato':'Nessun video diretto'))
           return
         }
         const films=(result.movies||[]).filter(m=>!/trailer|teaser/i.test(m.title+' '+m.url))
         if(!films.length){note.textContent=result.issue||'Nessun video diretto';return}
         const streams=[...new Set(films.flatMap(m=>m.streams||[m.url]))]
         if(session.movies.some(m=>m.url===streams[0])){note.textContent='Già presente';return}
         session.cards=session.cards.filter(c=>c.page!==page)
         session.movies.push({...films[0],poster:films[0].poster||poster,title,url:streams[0],streams})
         added++;note.textContent='Link trovato · riproduzione da verificare';update()
         editFilms([session.movies.at(-1)],true)
       }catch(e){note.textContent=e.message;check.disabled=false}
       finally{if(check.disabled)checked++;progress.textContent=checked+' di '+titles.length+' verificate · '+added+' aggiunte'}
     }
     check.onclick=run
     return run
   })
   batch.onclick=async()=>{
     if(running){running=false;batch.disabled=true;return}
     running=true;batch.textContent='Interrompi'
     for(const run of tasks){
       if(!running||session!==preview)break
       await run()
     }
     running=false;batch.disabled=checked===titles.length
     batch.textContent=batch.disabled?'Verifica completata':'Riprendi verifica'
   }
 }
}
function editFilms(movies,append=false){
 const session=preview,queue=[]
 const items=movies.map(movie=>{
   const li=element('li',''),title=element('strong',movie.title)
   const image=document.createElement('img')
   image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer'
   const draw=()=>{
     image.hidden=!movie.poster
     if(movie.poster?.startsWith('https://'))image.src=movie.poster
     else image.removeAttribute('src')
   }
   image.onerror=()=>{image.hidden=true}
   draw()
   const fields=document.createElement('details')
   fields.append(element('summary','Modifica scheda'))
   li.append(image,title,fields)
   let poster
   for(const [key,name] of Object.entries({title:'Titolo',year:'Anno',poster:'Locandina HTTPS',genre:'Genere',director:'Regia',cast:'Cast',duration:'Durata',description:'Trama'})){
     const label=element('label',name)
     const input=document.createElement(key==='description'?'textarea':'input')
     input.value=movie[key]||''
     input.oninput=()=>{
       movie[key]=input.value.trim()
       if(key==='poster')draw()
       if(key==='title')title.textContent=movie.title
     }
     if(key==='poster')poster=input
     label.append(input);fields.append(label)
   }
   if(!movie.poster)queue.push(async()=>{
     const before=movie.title,year=movie.year
     const data=await api('poster',{title:before,year})
     if(data.poster&&!movie.poster&&movie.title===before&&movie.year===year){
       poster.value=movie.poster=data.poster;draw()
     }
   })
   return li
 })
 if(append)get('items').append(...items)
 else get('items').replaceChildren(...items)
 async function next(){
   while(session===preview&&queue.length){
     try{await queue.shift()()}catch{}
   }
 }
 for(let i=0;i<3;i++)next()
}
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
  const result=await api('preview',input)
  const {movies,skipped}=result
  if(at!==version)return
  preview={movies,kind:input.kind,url:input.url||'',auto:!!input.url&&get('auto').checked,name:get('name').value.trim()}
  get('count').textContent=movies.length+(input.kind==='radio'?' stazioni · ':input.kind==='tv'?' canali TV · ':' film · ')+skipped+' voci escluse'
  if(input.kind==='film')editFilms(movies)
  else get('items').replaceChildren(...movies.map(m=>element('li',[m.title,m.year,m.pending?'Catalogato':m.genre,m.language].filter(Boolean).join(' · '))))
  if(result.channels){preview.url='';get('channelsAuto').hidden=!result.channels.some(x=>x.titles?.length);get('autoWeb').checked=preview.auto;library(result.channels)}
  get('preview').hidden=false;get('preview').scrollIntoView({block:'nearest'})
 })
}
get('save').onclick=()=>busy(get('save'),async()=>{
 if(!preview)return
 if(!preview.movies.length&&!preview.cards?.length)return
 const snapshot={...preview,languageFilter:get('language').value,auto:preview.cards?.length?get('autoWeb').checked:preview.auto,movies:structuredClone(preview.movies)}
 await api('save',snapshot)
 get('import').reset();get('kind').value=section;updateKind();await sources()
 notify('Bozza salvata. Seleziona Pubblica per mostrarla su Aura TV.')
})
async function start(){
 if(!window.firebase?.auth){notify('Firebase non disponibile. Ricarica la pagina.');return}
 // Keep the staff session separate from the TV remote's default Firebase app.
 const app=firebase.initializeApp(firebaseConfig,'aura-tv-staff')
 auth=app.auth()
 await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION)
 const form=get('credentials'),submit=form.querySelector('button')
 form.onsubmit=e=>{
   e.preventDefault()
   busy(submit,async()=>{
     try{await auth.signInWithEmailAndPassword(form.elements.email.value.trim(),form.elements.password.value)}
     finally{form.elements.password.value=''}
   })
 }
 submit.disabled=false
 get('logout').onclick=()=>auth.signOut().catch(error)
 auth.onAuthStateChanged(async user=>{
   clearAura();get("aura-users").open=false
   account=user;allSources=[];section='film';for(const key of Object.keys(drafts))delete drafts[key];get('import').reset();updateKind();get('sources').replaceChildren()
   get('workspace').hidden=true;get('login').hidden=false;get('logout').hidden=!user
   if(!user)return
   if(user.email?.toLowerCase()!=='dev@infohorizon.it'){
      await auth.signOut()
      notify('Accesso riservato all’account staff.');return
   }
   try{
    await sources()
    if(account===user){form.reset();get('login').hidden=true;get('workspace').hidden=false;notify('')}
   }catch(e){error(e)}
 })
}
start().catch(error)

let recipient=null,noticeId=null
function clearAura(){
 recipient=null;noticeId=null
 get('rankRows').replaceChildren()
 get('composeAura').hidden=true
 for(const id of ['briefAura','textAura'])get(id).value=''
 get('recipient').textContent=get('auraStatus').textContent=''
}
async function staff(path,data={}){
 const user=account
 if(!user)throw Error('Accedi di nuovo.')
 const token=await user.getIdToken()
 const res=await fetch('https://aura-assistente.se-02-ba-bro.workers.dev/staff/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'omit',redirect:'error'})
 const json=await res.json()
 if(account!==user)throw Error('Sessione terminata.')
 if(!res.ok)throw Error(json.error||'Servizio non disponibile')
 return json
}
get('ranking').onclick=()=>busy(get('ranking'),async()=>{
 clearAura()
 const {users}=await staff('top')
 if(!users.length)get('rankRows').textContent='Nessun ascolto condiviso nel periodo.'
 users.forEach(({alias,seconds,uid},i)=>{
  const b=document.createElement('button')
  b.type='button'
  const name=alias+' · '+uid.slice(-7)
  b.textContent=(i+1)+'. '+name+' · '+Math.floor(seconds/3600)+' h '+Math.floor(seconds%3600/60)+' min '+seconds%60+' s'
  b.onclick=()=>{
   recipient=uid;noticeId=crypto.randomUUID()
   get('recipient').textContent='Messaggio per '+name
   get('composeAura').hidden=false
   get('briefAura').value=get('textAura').value=get('auraStatus').textContent=''
   get('briefAura').focus()
  }
  get('rankRows').append(b)
 })
})
get('briefAura').oninput=()=>{noticeId=crypto.randomUUID();get('textAura').value=''}
get('draftAura').onclick=()=>busy(get('draftAura'),async()=>{
 const id=noticeId,text=get('briefAura').value.trim()
 if(!text)return notify('Scrivi le istruzioni per Aura.')
 const reply=await staff('draft',{uid:recipient,text})
 if(id===noticeId)get('textAura').value=reply.text
})
get('sendAura').onclick=()=>busy(get('sendAura'),async()=>{
 const id=noticeId,text=get('textAura').value.trim()
 if(!id||!text||text.length>900)return notify('Controlla il messaggio prima di inviarlo.')
 if(!confirm(get('recipient').textContent+'\n\n'+text+'\n\nInviare ora?'))return
 await staff('send',{uid:recipient,text,id,confirm:true})
 if(id===noticeId){
  noticeId=null;get('textAura').value=get('briefAura').value=''
  get('auraStatus').textContent='Messaggio registrato. Aura lo mostrerà alla prossima sincronizzazione.'
 }
})
get('aura-users').ontoggle=()=>{if(get('aura-users').open&&account)get('ranking').click()}
