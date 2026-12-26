// The app and browser share a playback request, never a provider session.
function bounded(result){
 let timer
 const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000)})
 return Promise.race([result,timeout]).finally(()=>clearTimeout(timer))
}

function askBrowser(id,request){
 if(!/^[a-p]{32}$/.test(id)||!window.chrome?.runtime?.sendMessage)return null
 return new Promise(resolve=>{
   chrome.runtime.sendMessage(id,request,result=>resolve(chrome.runtime.lastError?null:result))
 })
}

// Confirm a real handoff before leaving Aura. Installation alone is insufficient.
// JSON strings also cross Firefox's content script boundary.
function armReturn(request){
 return new Promise(resolve=>{
   const detail=JSON.stringify(request)
   let timer
   function done(ok=false){
     clearTimeout(timer)
     document.removeEventListener('aura:prepared',confirm)
     resolve(ok)
   }
   function confirm(e){if(e.detail===detail)done(true)}
   document.addEventListener('aura:prepared',confirm)
   timer=setTimeout(done,1500)
   if(document.dispatchEvent(new CustomEvent('aura:prepare',{detail,cancelable:true})))done()
 })
}

export async function preparePlayback(item,url,current){
 const request={version:1,action:'prepare',provider:url?'rakuten_tv':'aura'}
 if(url){
   request.id=item.playId
   request.slug=item.providerSource.id
 }
 // A native host owns its player window and closes it on return. The web
 // page stays alive. Do not send it to the external website as a fallback.
 const native=window.AuraTvNative
 if(native){
   const send=async message=>{
     const response=await bounded(native.request(JSON.stringify(message)))
     const answer=typeof response==='string'?JSON.parse(response):response
     if(answer?.version!==1||answer.ok!==true)throw Error('Host nativo non disponibile')
   }
   await send(request)
   return url?{open:()=>send({...request,action:'open',url})}:{}
 }
 if(!url)return {}
 if(window.top!==window){
   if(current())notice('Apri Aura direttamente nel browser per usare Rakuten TV.')
   return null
 }
 try{
   const answer=await bounded(askBrowser(window.auraSession.extensionId,request))
   if(answer?.ok===true&&answer.version===1)return {}
 }catch{}
 if(!current())return null
 if(await armReturn(request))return {}
 if(!current())return null
 const ua=navigator.userAgent
 const ios=/iPad|iPhone|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 if(ios)return applePlayer(item)
 const firefox=/Firefox\//.test(ua)
 const android=/Android/.test(ua)&&!firefox&&/Chrome\//.test(ua)
 const mobile=/Android|iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 if(android)return androidPlayer(item,current)
 if(firefox||!mobile&&/Chrome\//.test(ua)){
   setup(item,firefox)
   return null
 }
 return {}
}

function setupBox(title,body){
 const box=document.createElement('dialog')
 box.id='installAura'
 box.setAttribute('aria-labelledby','returnTitle')
 box.innerHTML='<button class="close" type="button" aria-label="Chiudi">'+icon('close')+'</button>'+
   '<img src="/assets/icon-192.png" alt="" width="42" height="42">'+
   '<h2 id="returnTitle">'+title+'</h2>'+body
 box.querySelector('.close').onclick=()=>box.close()
 box.addEventListener('close',()=>box.remove(),{once:true})
 document.body.append(box)
 box.showModal()
 box.querySelector('a')?.focus({preventScroll:true})
 return box
}

function setup(item,firefox){
 if(document.getElementById('installAura'))return
 const store=firefox?'https://addons.mozilla.org/it/firefox/addon/tampermonkey/':
   'https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo'
 const box=setupBox('Installa Auratv Fallback',
   '<p>Per tornare qui dal player di Rakuten TV, completa questi due passaggi una sola volta.</p>'+
   '<a class="btn hot" href="'+store+'" target="_blank" rel="noopener noreferrer">1. Installa Tampermonkey</a>'+
   (firefox?'':'<p class="fine">Nei dettagli dell’estensione abilita “Consenti script utente”, se richiesto.</p>')+
   '<a class="btn" href="/aura-return.user.js" target="_blank" rel="noopener noreferrer">2. Aggiungi Auratv Fallback</a>'+
   '<p class="fine">Conferma lo script in Tampermonkey. Ricorda il film in questa scheda per un massimo di sei ore.</p>'+
   '<button type="button" class="reloadAura">Ho finito, ricarica il film</button>')
 box.querySelector('.reloadAura').onclick=()=>{rememberFilm(item);location.reload()}
}

function androidPlayer(item,current){
 const key='auraTV:customTab'
 const helper={open(){
   if(!current()||!providerLink(item)||!rememberFilm(item))return
   try{localStorage.setItem(key,'1')}catch{}
   const fallback=location.origin+'/?ritorno=installa#film/'+item.playId
   location.href='intent://play/'+item.providerSource.id+'#Intent;scheme=auratv-fallback;package=it.auratv.fallback;S.browser_fallback_url='+encodeURIComponent(fallback)+';end'
 }}
 try{
   if(location.search==='?ritorno=installa'){
     localStorage.removeItem(key)
     history.replaceState(history.state,'','/'+location.hash)
   }else if(localStorage.getItem(key)==='1')return helper
 }catch{}
 if(document.getElementById('installAura'))return null
 const box=setupBox('Auratv Fallback',
   '<p>Per avere la freccia nella barra di Chrome installa Auratv Fallback. Il film si apre in una scheda personalizzata di Chrome.</p>'+
   '<a class="btn hot" href="/assets/Auratv-Fallback.apk" download>Scarica Auratv Fallback</a>'+
   '<p class="fine">APK per Android 8 o successivo. Apri il file e conferma l’installazione. È un componente senza icona. Dopo l’installazione torna qui e premi “Apri con la freccia”.</p>'+
   '<button type="button" class="btn withArrow">Apri con la freccia</button>'+
   '<button type="button" class="regularBack">Continua con Indietro di Android</button>')
 return new Promise(resolve=>{
   box.addEventListener('close',()=>resolve(null),{once:true})
   box.querySelector('.withArrow').onclick=()=>{resolve(helper);box.close()}
   box.querySelector('.regularBack').onclick=()=>{resolve({});box.close()}
 })
}

function applePlayer(item){
 if(document.getElementById('installAura'))return null
 const standalone=installedAura()||/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent)
 const box=setupBox('Auratv Fallback per Safari',
   '<p>La freccia sul player di Rakuten TV richiede Safari con l’estensione gratuita Userscripts.</p>'+
   '<a class="btn hot" href="https://apps.apple.com/it/app/userscripts/id1463298887" target="_blank" rel="noopener noreferrer">1. Installa Userscripts</a>'+
   '<p class="fine">Apri Userscripts. In Impostazioni → App → Safari → Estensioni attivala e consenti l’accesso ad auratv.it e rakuten.tv.</p>'+
   '<a class="btn" href="/aura-return.user.js" target="_blank" rel="noopener noreferrer">2. Apri Auratv Fallback in Safari</a>'+
   '<p class="fine">Nella pagina dello script apri il menu di Safari, scegli Userscripts e conferma l’installazione.</p>'+
   '<button type="button" class="reloadAura">'+(standalone?'Copia il link del film per Safari':'Ho finito, ricarica il film')+'</button>'+
   '<p class="fine" role="status"></p><button type="button" class="regularBack">Continua con Indietro o Fine</button>')
 box.querySelector('.reloadAura').onclick=async()=>{
   if(!standalone){rememberFilm(item);location.reload();return}
   const status=box.querySelector('[role=status]')
   const link=location.origin+'/#film/'+item.playId
   try{await navigator.clipboard.writeText(link);status.textContent='Link copiato. Incollalo in Safari.'}
   catch{status.textContent=link}
 }
 return new Promise(resolve=>{
   box.addEventListener('close',()=>resolve(null),{once:true})
   box.querySelector('.regularBack').onclick=()=>{resolve({});box.close()}
 })
}
