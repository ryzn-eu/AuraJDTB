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

// A userscript manager is optional. With no listener, continue synchronously.
// JSON strings also cross Firefox's content script boundary.
function armReturn(request){
 return new Promise(resolve=>{
   const detail=JSON.stringify(request)
   let timer
   function done(){
     clearTimeout(timer)
     document.removeEventListener('aura:prepared',confirm)
     resolve()
   }
   function confirm(e){if(e.detail===detail)done()}
   document.addEventListener('aura:prepared',confirm)
   timer=setTimeout(done,750)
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
 if(current())await armReturn(request)
 // No extension is needed for system Back or the close control in an installed PWA.
 return {}
}
