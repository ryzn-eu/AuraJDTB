const stationLogos=new Map(Object.entries({
  "Rete 4": "rete4",
  "Canale 5": "canale5",
  "Italia 1": "italia1",
  "20 Mediaset": "20mediaset",
  "Iris": "iris",
  "TwentySeven": "twentyseven",
  "La5": "la5",
  "Cine34": "cine34",
  "Focus": "focus",
  "Top Crime": "topcrime",
  "Boing": "boing",
  "Cartoonito": "cartoonito",
  "Italia 2": "italia2",
  "Mediaset Extra": "mediasetextra",
  "Nove": "nove",
  "Real Time": "realtime",
  "DMAX": "dmax",
  "Food Network": "foodnetwork",
  "Giallo": "giallo",
  "HGTV": "homegardentv",
  "Super!": "super",
  "Radio Italia": "radioitaliatv",
  "Radio Deejay": "deejaytv",
  "RTL 102.5": "rtl1025tv",
  "RDS": "rdssocialtv",
  "Radio 105": "radio105tv",
  "R101": "r101tv",
  "Virgin Radio": "virginradiotv",
  "Radiofreccia": "radiofrecciatv",
  "m2o": "radiom2otv",
  "Radio Monte Carlo": "radiomontecarlotv",
  "Radio Capital": "radiocapitaltv",
  "Radio Sportiva": "sportiva",
  "Discovery Channel": "discovery",
  "Discovery Turbo": "turbo",
  "Virgin Classic Rock": "virginradiotv"
}))
const additions=new Map()
let trends=[]
function rankedFilms(){
 const ids=new Map(values.filter(i=>films[i][3]==='Film').map(i=>[additions.get(i).playId,i]))
 return trends.map(id=>ids.get(id)).filter(i=>i!=null)
}
const escapeTV=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
const filmKey=i=>additions.get(i)?.id??i
function cover(i){
 const item=additions.get(i)
 if(item?.logo)return '<span class="cover station network n-'+item.logo+'"><img alt="" src="assets/networks/'+item.logo+'.png"></span>'
 if(item?.station&&!item.poster)return '<span class="cover station" style="--h:'+item.hue+'"><b>'+escapeTV(films[i][0])+'</b></span>'
 return '<span class="cover">'+(item?.poster?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="'+escapeTV(item.poster)+'">':icon('tv'))+'</span>'
}
// Keep local favourites and progress independent of a provider's display order.
function displayTitle(title){
 return title.replace(/&(?:#(?:x[0-9a-f]+|[0-9]+)|[a-z]+);/gi,entity=>{
   const decoder=document.createElement('textarea')
   decoder.innerHTML=entity
   return decoder.value
 })
}
const service='https://aura-tv-cms.dev-ryzn.workers.dev'
const localArt=new Set([32158,34685,39065,41632,48945,50701,67,75025,77060,78665])
const fold=text=>String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").toLowerCase().trim()
function includeFilms(data){
 const seen=new Set()
 for(const row of data){
  if(!row||row.directory||typeof row.title!=='string')continue
  const pending=row.kind==='film'&&row.pending===true&&!!row.playId
  const key=pending?'catalog:'+row.playId:row.url
  if(!pending&&!row.url?.startsWith('https://')||seen.has(key))continue
  seen.add(key)
  const i=films.length,tv=row.kind==='tv',radio=row.kind==='radio'
  const title=displayTitle(row.title)
  const info=!tv&&!radio&&Object.hasOwn(posterIndex,title)?posterIndex[title]:{}
  const genreNames={'Sci-Fi & Fantasy':'Fantascienza e fantasy','Action & Adventure':'Azione e avventura','War & Politics':'Guerra e politica',Comedy:'Commedia',Animation:'Animazione',Family:'Famiglia'}
  const genres=[...new Set([...(row.genres||[]).map(g=>Object.hasOwn(genreNames,g)?genreNames[g]:g),...(row.genre&&!['Videoteca','Film'].includes(row.genre)?[row.genre]:[]),...info.genres||[]])]
  const seriesID=Number(info.link?.split('/')[4])||0
  const wide=seriesID===36672?'assets/series/36672/bg9.jpg':localArt.has(seriesID)?'assets/series/'+seriesID+'.jpg':''
  const poster=typeof row.poster==='string'&&row.poster.startsWith('https://')?row.poster:''
  // A new source cover must supersede the bundled copy, even when the play ID stays the same.
  const cached=info.poster?.includes(row.playId)&&(!poster||poster===info.sourcePoster)?info.poster:''
  const proxy=row.playId&&poster&&/^https:\/\/(eurostream\.buzz|eurostreamings\.digital|image\.tmdb\.org|guardoseries\.autos|cdn\.streamingcommunityz\.prof|img\.(?:cine-blog01\.info|il-geniodellostreaming\.guru|animeworld\.ac|saturncdn\.net|guardaseriex\.fun|casa-cinema\.fun|filmsenzalimit\.uno))\//.test(poster)?service+'/cover?id='+row.playId+'&v='+encodeURIComponent(poster.split('/').pop().split('?')[0]):''
  additions.set(i,{...row,genres,rating:info.rating,link:info.link,seriesID,series:!!(row.series||seriesID||row.seasons||/ · \d+x\d+$/.test(title)),
    station:tv||radio,logo:(tv||radio)&&!poster?stationLogos.get(row.title):null,
    hue:Array.from(row.title).reduce((a,c)=>a+c.charCodeAt(0)*7,0)%360,pending,id:'video:'+key,
    wide,poster:cached||proxy||poster||info.poster||'',fallback:cached?poster:(info.poster||poster)})
  films.push([title,tv?'':row.year||'',row.director||'',radio?'Radio':tv?'TV':'Film',genres[0]||(tv?'Canale TV':radio?'Radio':row.series?'Serie TV':'Film')])
  files.push([...new Set([row.url,...(Array.isArray(row.streams)?row.streams:[])])].filter(url=>typeof url==='string'&&url.startsWith('https://')))
  values.push(i)
 }
 const titles=new Map(values.filter(i=>films[i][3]==='Film').map(i=>[fold(films[i][0]),i]))
 for(const i of values){
   const match=films[i][0].match(/^(.+?)\s*·\s*(\d+)x(\d+)$/i)
   if(!match||films[i][3]!=='Film')continue
   const key=fold(match[1])
   if(!titles.has(key)){titles.set(key,i);films[i][0]=match[1];additions.get(i).grouped=true}
   const parent=titles.get(key),target=additions.get(parent)
   const episode='S'+Number(match[2])+' E'+Number(match[3])
   target.series=true
   target.imported??=new Map()
   if(additions.get(i).pending){
     target.importedIDs??=new Map()
     const card=additions.get(i)
     const ids=[...(target.importedIDs.get(episode)||[]),card.playId,...(card.alternateIDs||[])]
     target.importedIDs.set(episode,[...new Set(ids)])
   }
   target.imported.set(episode,[...new Set([...(target.imported.get(episode)||[]),...files[i]])])
   if(parent!==i)additions.get(i).child=true
 }
 const movies=values.filter(i=>films[i][3]==='Film'&&!additions.get(i).child)
 const visuals=movies.filter(i=>additions.get(i).wide).sort((a,b)=>Number(additions.get(b).seriesID===36672)-Number(additions.get(a).seriesID===36672))
 const selected=[...new Set([...visuals,...rankedFilms(),...movies])].sort((a,b)=>Number(!!historyTV[filmKey(a)])-Number(!!historyTV[filmKey(b)])).slice(0,4)
 feature.splice(0,feature.length,...(selected.length?selected:[-1]))
 slide=0
}
let national=[],nextUpdate=0
async function nationalList(){
 if(national.length&&Date.now()<nextUpdate)return national
 for(const url of ['https://aura-tv-cms.dev-ryzn.workers.dev/stations','/stations.json']){
  try{
   const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(6000)})
   const rows=await r.json()
   if(r.ok&&Array.isArray(rows)&&rows.length){
    national=rows
    nextUpdate=Date.now()+(url.startsWith('/')?300000:21600000)
    break
   }
  }catch{}
 }
 return national
}
let lastCatalog='',staffFilms=[],checking=false,lastCheck=0
async function syncFilms(){
 if(checking||playing>=0||Date.now()-lastCheck<15000)return
 checking=true;lastCheck=Date.now()
 try{
  const [stations,remote]=await Promise.all([nationalList(),fetch('https://aura-tv-cms.dev-ryzn.workers.dev/films',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)}).then(r=>r.ok?r.json():null).catch(()=>null)])
  if(Array.isArray(remote?.films))staffFilms=remote.films
  if(playing>=0||$('dialog[open]')){lastCheck=0;return}
  const library=[...staffFilms,...stations]
  if(Array.isArray(remote?.trending))trends=remote.trending
  const version=JSON.stringify([library,trends])
  if(version===lastCatalog)return
  const previous=additions.get(feature[slide])?.playId
  additions.clear()
  films.length=values.length=files.length=0
  includeFilms(library)
  if(previous)slide=Math.max(0,feature.findIndex(i=>additions.get(i)?.playId===previous))
  checkAlerts()
  lastCatalog=version
  const focused=document.activeElement
  render()
  if(!focused.isConnected)($('#catalog .tile')||$('#spot .primary'))?.focus({preventScroll:true})
 }catch{/* Leave the local catalogue available when the network is down. */}
 finally{checking=false}
}
let hlsPlayer,loadHls,generation=0,startTimer,attempts=new Set()
function stopVideo(){
 generation++
 for(const cancel of [...attempts])cancel()
 clearTimeout(startTimer)
 v.onplaying=null
 v.onwaiting=null
 if(hlsPlayer){hlsPlayer.destroy();hlsPlayer=null}
 v.onerror=null
}
function getHls(){
 if(!loadHls)loadHls=new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.src='assets/hls.min.js'
    s.onload=()=>resolve(window.Hls);s.onerror=()=>{loadHls=null;reject(Error('HLS'))}
    document.head.append(s)
 })
 return loadHls
}
async function startVideo(i,position=0){
 stopVideo()
 const run=generation,url=files[i][position]
 const active=()=>run===generation&&playing===i
 let started=false
 const issue=()=>{
   if(!active())return
   if(!started&&position+1<files[i].length)return startVideo(i,position+1)
   if(!isTV(i)&&!isRadio(i))return playbackError('Il video non è disponibile o non è compatibile con il dispositivo.')
   stopVideo()
   v.pause()
   v.removeAttribute('src')
   v.load()
   $('#status').textContent='Riproduzione non disponibile. Riprova più tardi.'
 }
 v.pause()
 v.removeAttribute('src')
 v.load()
 v.onerror=issue
 v.onplaying=()=>{
   if(!active())return
   if(!isTV(i)&&!isRadio(i)&&!v.videoWidth)return issue()
   started=true
   clearTimeout(startTimer)
   $('#status').textContent=''
 }
 $('#status').textContent='Caricamento…'
 startTimer=setTimeout(()=>{if(!started)issue()},12000)
 try{
   if(/\.m3u8(?:[?#]|$)/i.test(url)&&!v.canPlayType('application/vnd.apple.mpegurl')){
     const Hls=await getHls()
     if(!active())return
     if(!Hls?.isSupported())return issue()
     hlsPlayer=new Hls({maxBufferLength:30})
     hlsPlayer.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)issue()})
     hlsPlayer.attachMedia(v);hlsPlayer.loadSource(url)
   }else v.src=url
   await v.play()
 }catch(err){
   if(!active())return
   if(err.name==='NotAllowedError'||err.name==='AbortError'){
     clearTimeout(startTimer)
     $('#status').textContent='Premi ▶ per avviare.'
   }else issue()
 }
}
// A promo returned instead of a full episode is never played or added to history.
function validDuration(i,seconds){
 const item=additions.get(i)
 if(!item?.pending&&!item?.importedIDs?.has(item?.episode))return true
 const minutes=Number(item.art?.episodes?.[item.episode]?.runtime)
 return Number.isFinite(seconds)&&seconds>(minutes>0?minutes*30:60)
}
function useHls(video){
 // Chromium also advertises native HLS. Prefer the standard MSE path when available.
 return !!window.MediaSource?.isTypeSupported('video/mp4; codecs="avc1.42E01E"')||
   !video.canPlayType('application/vnd.apple.mpegurl')
}
// Probe native players concurrently. Only a decodable video can win. No page is navigated.
async function firstVideo(i,urls){
 const run=generation
 const candidates=Array.from(new Set(urls))
 let short=false
 const failed=new Set()
 function probe(url){
   return new Promise((resolve,reject)=>{
     const video=document.createElement('video')
     video.playsInline=true
     video.preload='auto'
     video.muted=true
     let hls,done=false
     const cancel=()=>{
       clearTimeout(timer)
       video.onerror=video.oncanplay=video.ontimeupdate=null
       attempts.delete(cancel)
       hls?.destroy()
       video.pause()
       video.removeAttribute('src')
       video.load()
       if(!done){done=true;failed.add(url);reject(Error('Video non disponibile'))}
     }
     const timer=setTimeout(cancel,9000)
     attempts.add(cancel)
     video.onerror=cancel
     video.oncanplay=()=>{
       if(!validDuration(i,video.duration)){short=true;return cancel()}
       if(!video.videoWidth||!video.videoHeight||done||generation!==run)return cancel()
       video.oncanplay=null
       const start=video.currentTime
       video.ontimeupdate=()=>{
         if(video.currentTime-start<0.1||video.paused)return
         const q=video.getVideoPlaybackQuality?.()
         if(q&&q.totalVideoFrames<=q.droppedVideoFrames)return
         ready()
       }
       video.play().catch(e=>{if(e.name==='NotAllowedError')ready();else if(!done)cancel()})
     }
     function ready(){
       if(done||generation!==run)return
       clearTimeout(timer)
       video.ontimeupdate=video.onerror=null
       video.pause()
       done=true
       resolve({video,hls,cancel,url})
     }
     if(/\.m3u8(?:[?#]|$)/i.test(url)&&useHls(video)){
       getHls().then(Hls=>{
         if(done)return
         if(!Hls?.isSupported()){
           if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=url
           else cancel()
           return
         }
         hls=new Hls({maxBufferLength:8,maxMaxBufferLength:30,backBufferLength:30})
         hls.on(Hls.Events.ERROR,(_,error)=>{if(!done&&error.fatal)cancel()})
         hls.attachMedia(video)
         hls.loadSource(url)
       }).catch(cancel)
     }else video.src=url
   })
 }
 let won=false
 const next=async()=>{
   while(!won&&run===generation&&candidates.length){
     const candidate=await probe(candidates.shift()).catch(()=>null)
     if(candidate){won=true;return candidate}
   }
   throw Error('Nessuna fonte')
 }
 const winner=await Promise.any(Array.from({length:Math.min(3,candidates.length)},next)).catch(()=>null)
 if(run!==generation)return
 if(winner){
   const other=urls.filter(x=>x!==winner.url&&!failed.has(x))
   attempts.delete(winner.cancel)
   for(const cancel of [...attempts])cancel()
   const previous=v
   v=winner.video
   v.controls=true
   v.muted=false
   previous.replaceWith(v)
   previous.pause()
   previous.removeAttribute('src')
   previous.load()
   hlsPlayer=winner.hls
   bindVideo()
   if(v.currentTime>0)v.currentTime=0
   restoreTime(i)
   const retry=()=>{
     if(generation!==run)return
     clearTimeout(startTimer)
     if(other.length){
       files[i]=other
       stopVideo()
       v.pause()
       firstVideo(i,other)
     }
     else playbackError('Il video non è più disponibile.')
   }
   v.onerror=retry
   if(hlsPlayer)hlsPlayer.on(window.Hls.Events.ERROR,(_,error)=>{if(error.fatal)retry()})
   v.onwaiting=()=>{
     if(run!==generation||v.paused||v.ended)return
     clearTimeout(startTimer)
     startTimer=setTimeout(()=>{if(!v.paused&&!v.ended&&v.readyState<3)retry()},15000)
   }
   v.onplaying=()=>{
     if(run!==generation)return
     clearTimeout(startTimer)
     $('#status').textContent=''
   }
   startTimer=setTimeout(retry,12000)
   try{await v.play()}catch(e){
     if(generation!==run)return
     if(e.name==='NotAllowedError'){clearTimeout(startTimer);$('#status').textContent='Il browser richiede un tocco sul video per avviare l’audio.'}
     else retry()
   }
   return
 }
 if(run===generation)playbackError(short?'La fonte ha restituito solo una clip.':'Nessuna fonte ha fornito un video riproducibile.')
}
document.addEventListener('error',e=>{
 const image=e.target
 if(image.matches?.('.programme'))image.remove()
 else if(image.matches?.('img[data-fallback]')){
   const fallback=image.dataset.fallback
   delete image.dataset.fallback
   if(fallback&&image.getAttribute('src')!==fallback)image.src=fallback
   else image.remove()
 }else if(image.matches?.('.poster img,.still img,.hero img,.card img,.cast img'))image.remove()
 else if(image.matches?.('.cover img'))image.parentElement.textContent=image.closest('[data-film]')?.getAttribute('aria-label')||''
},true)
