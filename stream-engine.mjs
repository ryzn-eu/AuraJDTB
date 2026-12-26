// AuraTV Stream Engine · shared by the Worker, the staff console and the player.
import {videoURL} from './players.mjs'

export function classify(item){
 const explicit=String(item.language||'').trim().toUpperCase()
 if(['ITA','SUB ITA','JAP','MULTI'].includes(explicit))return explicit
 const audio=String(item.audioLanguage||'').toUpperCase()
 const subs=String(item.subtitleLanguage||'').toUpperCase()
 const title=String(item.title||'').toUpperCase()
 if(/\bMULTI(?:AUDIO)?\b/.test(title))return 'MULTI'
 if(/^(IT|ITA|IT-IT|ITALIANO)$/.test(audio))return 'ITA'
 if(/^(IT|ITA|IT-IT|ITALIANO)$/.test(subs)||/\bSUB[ ._-]*ITA(?:LIANO)?\b/.test(title))return 'SUB ITA'
 if(/^(JA|JAP|JPN|JA-JP)$/.test(audio)||/\b(?:JAP|JPN)\b/.test(title))return 'JAP'
 return /(?:^|[\s([_-])ITA(?:[)\] ._-]|$)/.test(title)?'ITA':'UNKNOWN'
}
export const filters=['all','dub','italian','sub']
export function visible(item,filter=item.languageFilter||'all'){
 if(filter==='all'||item.kind&&item.kind!=='film')return true
 const language=classify(item)
 const dub=language==='ITA'||language==='MULTI'&&/\b(?:it|ita|italiano)\b/i.test(item.audioLanguage)
 const sub=language==='SUB ITA'||/\b(?:it|ita|italiano)\b/i.test(item.subtitleLanguage)
 return filter==='dub'?dub:filter==='sub'?sub:filter==='italian'&&(dub||sub)
}
export function titleKey(title){
 return String(title).normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
   .replace(/[’‘']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
// An unknown year never bridges two different remakes. Keep audio editions separate.
export function groupKey(movie){
 const bare=movie.title.replace(/\s*\(((?:19|20)\d\d)\)$/,(whole,y)=>!movie.year||String(movie.year)===y?'':whole)
 return [titleKey(bare)||bare,!!movie.series,classify(movie)].join('|')
}
export function describe(url,provider='',language='UNKNOWN'){
 const u=new URL(videoURL(url))
 const ext=u.pathname.split('.').pop().toLowerCase()
 const format=({m3u8:'HLS',mpd:'DASH',m4v:'MP4',webm:'WebM'})[ext]||ext.toUpperCase()
 const expiry=Number(u.searchParams.get('expires')||u.searchParams.get('exp'))
 return {url,host:u.hostname,provider:provider||u.hostname,format,contentType:null,codecs:[],resolution:null,
   duration:null,language,audio:[],subtitles:[],expires:expiry>1e9?(expiry<1e12?expiry*1000:expiry):null,
   compatible:null,state:'candidate'}
}
export function reason(status){
 if([401,403,451].includes(status))return 'denied'
 if([404,410].includes(status))return 'missing'
 if(status===429)return 'limited'
 if(status>=500)return 'server'
 return 'http'
}
export function backoff(status,header,now=Date.now()){
 if(status!==429&&!(status>=500&&status<600))return null
 const seconds=Number(header)
 const ms=header?(Number.isFinite(seconds)?seconds*1000:Date.parse(header)-now):NaN
 // A long Retry-After belongs to a later user action. Never shorten the delay.
 if(ms>4000)return null
 return Math.max(status===429?1000:400,Number.isFinite(ms)?ms:0)
}
export function combineSignals(...signals){
 const list=signals.filter(Boolean)
 if(AbortSignal.any)return AbortSignal.any(list)
 const controller=new AbortController()
 const abort=event=>controller.abort(event.target.reason)
 for(const signal of list){
   if(signal.aborted){controller.abort(signal.reason);break}
   signal.addEventListener('abort',abort,{once:true,signal:controller.signal})
 }
 return controller.signal
}
function delay(ms,signal){
 return new Promise((resolve,reject)=>{
   const stop=()=>{clearTimeout(timer);reject(signal.reason)}
   const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve()},ms)
   if(signal?.aborted)stop()
   else signal?.addEventListener('abort',stop,{once:true})
 })
}
// One retry per idempotent lookup (including the read-only /media POST).
// Never log paths, queries, response text or headers.
export async function lookup(url,options={},report,extractor='catalog'){
 const signal=options.signal
 for(let n=0;n<2;n++){
   signal?.throwIfAborted()
   const start=Date.now(),host=new URL(url).hostname
   let response
   try{response=await fetch(url,options)}
   catch(error){
     report?.({host,extractor,http:null,ms:Date.now()-start,state:signal?.aborted?'timeout':'network'})
     throw error
   }
   const http=response.status
   report?.({host,extractor,http,ms:Date.now()-start,state:response.ok?'response':reason(http)})
   const wait=n||options.method==='POST'&&new URL(url).pathname!=='/media'?null:backoff(http,response.headers.get('Retry-After'))
   if(wait===null)return response
   await response.body?.cancel()
   await delay(wait,signal)
 }
}
export async function pool(values,limit,run,signal){
 const results=[]
 let index=0
 async function work(){
   while(index<values.length&&!signal?.aborted){
     const n=index++
     try{results[n]={status:'fulfilled',value:await run(values[n],n)}}
     catch(reason){results[n]={status:'rejected',reason}}
   }
 }
 await Promise.all(Array.from({length:Math.min(limit,values.length)},work))
 signal?.throwIfAborted()
 return results
}
