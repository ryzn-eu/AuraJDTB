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

function installDialog(item){
 if(document.getElementById('installAura'))return
 const dialog=document.createElement('dialog')
 dialog.id='installAura'
 dialog.setAttribute('aria-labelledby','installTitle')
 dialog.setAttribute('aria-describedby','installText')
 const embedded=window.top!==window
 const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod/.test(navigator.userAgent)
 const edge=/Edg\//.test(navigator.userAgent)
 const address=edge?'edge://extensions':'chrome://extensions'
 const instructions=embedded?
   '<p id="installText">Per verificare AuraTv, apri questo film direttamente in Chrome o Edge sul computer.</p><a class="btn hot" target="_blank" rel="noopener noreferrer">Apri Aura nel browser</a>':
   mobile?
   '<p id="installText">Per riprodurre i film in questa anteprima serve l’estensione AuraTv per Chrome o Edge su computer. Qui puoi continuare a esplorare il catalogo.</p>':
   '<p id="installText">Per avviare i film serve l’estensione AuraTv. Ti riporta alla scheda del film quando esci dal player Rakuten verso la home.</p>'+
   '<a class="btn hot" href="/AuraTv.zip" download="AuraTv.zip"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Scarica AuraTv</a>'+
   '<ol><li>Estrai il file ZIP sul computer.</li><li>Apri <button type="button" class="copyAddress" title="Copia indirizzo">'+address+'</button> nella barra degli indirizzi e attiva <b>Modalità sviluppatore</b>.</li>'+
   '<li>Seleziona <b>Carica estensione non pacchettizzata</b> e scegli la cartella con <b>manifest.json</b>.</li>'+
   '<li>Ricarica Aura e premi di nuovo <b>Riproduci</b>.</li></ol>'+
   '<button class="btn reloadAura" type="button">Ricarica Aura</button><span role="status"></span>'
 dialog.innerHTML='<button class="close" type="button" aria-label="Chiudi">'+icon('close')+'</button>'+
   '<img src="/assets/icon-192.png" alt="" width="44" height="44"><h2 id="installTitle">'+
   (embedded?'Apri Aura TV':mobile?'AuraTv per computer':'Installa AuraTv')+'</h2>'+instructions
 if(embedded){
   const fragment=/^[a-z0-9-]{1,60}$/.test(item.playId)?'#film/'+item.playId:''
   dialog.querySelector('a').href=location.origin+'/'+fragment
 }
 dialog.querySelector('.copyAddress')?.addEventListener('click',async()=>{
   const status=dialog.querySelector('[role=status]')
   try{await navigator.clipboard.writeText(address);status.textContent='Indirizzo copiato'}
   catch{status.textContent='Digita '+address+' nella barra degli indirizzi.'}
 })
 dialog.querySelector('.reloadAura')?.addEventListener('click',()=>{
   rememberFilm(item)
   location.reload()
 })
 dialog.addEventListener('close',()=>dialog.remove(),{once:true})
 document.body.append(dialog)
 dialog.showModal()
 dialog.querySelector('a')?.focus({preventScroll:true})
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
 if(window.top===window){
   try{
     const answer=await bounded(askBrowser(window.auraSession.extensionId,request))
     if(answer?.ok===true&&answer.version===1)return {}
   }catch{}
 }
 if(current())installDialog(item)
 return null
}
