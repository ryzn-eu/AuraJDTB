import {describe,reason,lookup,combineSignals} from './stream-engine.mjs'
import {videoURL} from './players.mjs'

const libraries=new Map()
function load(file,name){
 if(window[name])return Promise.resolve(window[name])
 if(!libraries.has(name))libraries.set(name,new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src=new URL('./assets/'+file,import.meta.url)
   script.onload=()=>resolve(window[name])
   script.onerror=()=>{libraries.delete(name);reject(Error('library'))}
   document.head.append(script)
 }))
 return libraries.get(name)
}
export const getHls=()=>load('hls.min.js','Hls')
const nativeHLS=v=>v.canPlayType('application/vnd.apple.mpegurl')&&
 (/Apple/.test(navigator.vendor)||!window.MediaSource?.isTypeSupported('video/mp4; codecs="avc1.42E01E"'))
const tracks=arr=>Array.from(arr||[],t=>t.lang||t.language||t.label||t.name||'und')
function collect(video,hls,dash){
 const variant=dash?.getVariantTracks().find(t=>t.active)
 const level=hls?.levels[hls.currentLevel]||hls?.levels[0]
 const audio=variant?dash.getAudioLanguages():tracks(hls?.audioTracks||video.audioTracks)
 const subtitles=dash?tracks(dash.getTextTracks()):tracks(hls?.subtitleTracks||video.textTracks)
 const codecs=[variant?.videoCodec||level?.videoCodec,variant?.audioCodec||level?.audioCodec].filter(Boolean)
 return {duration:video.duration,resolution:video.videoWidth+'×'+video.videoHeight,audio,subtitles,codecs,
   audioDecoded:video.webkitAudioDecodedByteCount>0?true:null}
}
function fatalType(error){
 const status=Number(error?.response?.code)||null
 if(status>=400)return [status===404&&/frag|segment/i.test(error.details)?'segment':reason(status),status]
 if(/timeout/i.test(error.details))return ['timeout',null]
 if(/manifest|level/i.test(error.details))return ['manifest',null]
 if(/frag/i.test(error.details))return ['segment',null]
 return ['decode',null]
}
// Staff-only, bounded header inspection. Native media may play cross-origin even when
// the server does not expose a response to JS. Do not treat opaque data as verified.
export async function inspectMedia(stream,signal){
 const timed=combineSignals(signal,AbortSignal.timeout(6000))
 let r
 try{
   r=await lookup(stream.url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
     headers:{Range:'bytes=0-2047'},signal:timed})
 }catch{
   if(signal?.aborted)throw signal.reason
   return {inspectable:false}
 }
 const http=r.status,contentType=r.headers.get('content-type')?.split(';')[0]?.toLowerCase()
 const info={http,contentType,inspectable:true}
 try{
   if(!r.ok)return {...info,error:reason(http)}
   const reader=r.body?.getReader()
   if(!reader)return {...info,error:'container'}
   const bytes=new Uint8Array(2048)
   let length=0
   try{
     while(length<bytes.length){
       const {value,done}=await reader.read()
       if(done)break
       const chunk=value.subarray(0,bytes.length-length)
       bytes.set(chunk,length)
       length+=chunk.length
     }
   }finally{reader.cancel().catch(()=>{})}
   const text=new TextDecoder().decode(bytes.subarray(0,length)).trimStart()
   const generic=!contentType||contentType==='application/octet-stream'
   if(stream.format==='HLS'||stream.format==='DASH'){
     const hls=stream.format==='HLS'
     if(!(hls?/^#EXTM3U\s/:/<(?:\w+:)?MPD[\s>]/).test(text))info.error='manifest'
     else if(!generic&&!(hls?/mpegurl|text\/plain/:/xml/).test(contentType))info.error='type'
   }else if(!generic&&!/^video\//.test(contentType))info.error='type'
   else if(stream.format==='MP4'&&!/^(ftyp|moov|styp|moof|free|mdat)$/.test(String.fromCharCode(...bytes.slice(4,8))))info.error='container'
   else if(stream.format==='WebM'&&new DataView(bytes.buffer).getUint32(0)!==0x1a45dfa3)info.error='container'
   return info
 }finally{if(!r.bodyUsed)await r.body?.cancel()}
}
// A candidate wins only on advancing, decoded video. Browser decoders also check
// the container/init segment and fetch actual media segments before this point.
export function probe(url,{signal,valid,report=()=>{},inspect=false,timeout=14000,expectedAudio=false,provider}={}){
 const stream=describe(url,provider)
 const video=document.createElement('video')
 video.playsInline=true
 video.preload='auto'
 video.muted=true
 video.referrerPolicy='no-referrer'
 const start=performance.now()
 let hls,dash,closed=false,ready=false,onFailure
 const lifecycle=new AbortController()
 const stop=()=>{
   if(closed)return
   closed=true
   lifecycle.abort()
   signal?.removeEventListener('abort',cancel)
   clearTimeout(timer)
   video.oncanplay=video.onerror=video.ontimeupdate=video.onplaying=video.onwaiting=null
   hls?.destroy()
   dash?.destroy().catch(()=>{})
   video.pause()
   video.removeAttribute('src')
   video.load()
 }
 let resolve
 const promise=new Promise(r=>{resolve=r})
 const record=(state,http)=>{
   const safe={...stream}
   delete safe.url
   report({...safe,state,http:http||safe.http||null,ms:Math.round(performance.now()-start)})
 }
 function fail(state,http){
   if(closed)return
   if(state!=='aborted')record(state,http)
   const position=video.currentTime
   stop()
   if(ready&&state!=='aborted')onFailure?.(state,position)
   resolve(null)
 }
 const cancel=()=>fail('aborted')
 const timer=setTimeout(()=>fail('timeout'),timeout)
 signal?.addEventListener('abort',cancel,{once:true})
 video.onerror=()=>{
   const status=performance.getEntriesByName(url).at(-1)?.responseStatus
   fail(status>=400?reason(status):video.error?.code===4?'incompatible':video.error?.code===2?'network':'decode',status)
 }
 video.oncanplay=()=>{
   if(closed||ready)return
   if(!video.videoWidth||!video.videoHeight)return fail('incompatible')
   const seconds=video.duration
   if(!Number.isFinite(seconds)||seconds<=0)return fail('duration')
   Object.assign(stream,collect(video,hls,dash))
   if(valid&&!valid(seconds))return fail('short')
   video.oncanplay=null
   const from=video.currentTime
   const before=video.getVideoPlaybackQuality?.()
   const initialCount=video.webkitDecodedFrameCount||0
   let presented=0
   const frame=()=>{
     if(closed||ready)return
     presented++
     if(presented<2)video.requestVideoFrameCallback(frame)
   }
   video.requestVideoFrameCallback?.(frame)
   video.ontimeupdate=()=>{
     if(closed||ready||video.paused||video.seeking||video.currentTime-from<0.2||video.error)return
     const quality=video.getVideoPlaybackQuality?.()
     const frames=quality?quality.totalVideoFrames-quality.droppedVideoFrames-(before.totalVideoFrames-before.droppedVideoFrames):presented
     if(frames<1&&presented<1&&!(video.webkitDecodedFrameCount>initialCount))return
     Object.assign(stream,collect(video,hls,dash))
     if(expectedAudio&&!stream.audioDecoded&&!stream.audio.length&&
        (typeof video.webkitAudioDecodedByteCount==='number'||video.audioTracks||dash)){
       if(video.currentTime-from<1.5)return
       return fail('audio')
     }
     ready=true
     clearTimeout(timer)
     video.ontimeupdate=null
     video.pause()
     stream.compatible=true
     stream.state='playing'
     record('playing')
     resolve({video,hls,dash,stream,stop,setFailure(fn){onFailure=fn;if(closed)fn('decode')}})
   }
   video.play().catch(e=>fail(e.name==='NotAllowedError'?'gesture':'decode'))
 }
 async function startProbe(){
   if(signal?.aborted)return cancel()
   if(stream.expires&&stream.expires<=Date.now())return fail('expired')
   if(inspect){
     Object.assign(stream,await inspectMedia(stream,lifecycle.signal))
     if(closed)return
     if(stream.error)return fail(stream.error)
   }
   if(stream.format==='HLS'&&!nativeHLS(video)){
     const Hls=await getHls()
     if(closed)return
     if(!Hls?.isSupported())return fail('incompatible')
     const policy={default:{maxTimeToFirstByteMs:6000,maxLoadTimeMs:10000,timeoutRetry:null,errorRetry:null}}
     hls=new Hls({maxBufferLength:12,maxMaxBufferLength:30,backBufferLength:30,
       manifestLoadPolicy:policy,playlistLoadPolicy:policy,fragLoadPolicy:policy})
     hls.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)fail(...fatalType(error))})
     hls.attachMedia(video)
     hls.loadSource(url)
   }else if(stream.format==='DASH'){
     const shaka=await load('shaka-player.dash-es2021.js','shaka')
     if(closed)return
     shaka.polyfill.installAll()
     if(!shaka.Player.isBrowserSupported())return fail('incompatible')
     dash=new shaka.Player()
     const retryParameters={maxAttempts:1,timeout:10000}
     dash.configure({streaming:{retryParameters,bufferingGoal:12,bufferBehind:30},manifest:{retryParameters}})
     dash.addEventListener('error',e=>{
       const error=e.detail
       if(error.severity!==shaka.util.Error.Severity.CRITICAL)return
       const status=error.data?.find(x=>Number.isInteger(x)&&x>=400&&x<600)
       fail(status?reason(status):error.category===4?'manifest':error.category===1?'segment':'decode',status)
     })
     await dash.attach(video)
     if(!closed)await dash.load(url)
   }else video.src=url
 }
 startProbe().catch(()=>fail(stream.format==='DASH'?'manifest':'incompatible'))
 return promise
}

// Producers can add more links during validation. A losing in-flight probe may
// be tried again only after a different winner fails. Exhausted URLs stay out.
export function selection(signal,options={}){
 const seen=new Set(),pending=[],running=new Map()
 let ended=false,waiting
 function pump(){
   if(!waiting||signal.aborted)return
   while(pending.length&&running.size<3){
     const url=pending.shift(),controller=new AbortController()
     running.set(url,controller)
     probe(url,{...options,signal:combineSignals(signal,controller.signal)}).then(winner=>{
       if(running.get(url)!==controller||signal.aborted){winner?.stop();return}
       running.delete(url)
       if(!winner)return pump()
       const resolve=waiting
       waiting=null
       for(const [link,other] of running){pending.push(link);other.abort()}
       running.clear()
       resolve(winner)
     })
   }
   if(!running.size&&ended){waiting(null);waiting=null}
 }
 signal.addEventListener('abort',()=>{waiting?.(null);waiting=null;running.clear();pending.length=0},{once:true})
 return {
   offer(urls){
     if(signal.aborted)return
     for(const url of urls.map(videoURL).filter(Boolean)){
       if(!seen.has(url)){seen.add(url);pending.push(url)}
     }
     pump()
   },
   finish(){ended=true;pump()},
   next(){return signal.aborted?Promise.resolve(null):new Promise(resolve=>{waiting=resolve;pump()})}
 }
}
