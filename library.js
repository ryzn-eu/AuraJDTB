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
  const info=!tv&&!radio&&typeof posterIndex!=='undefined'&&Object.hasOwn(posterIndex,title)?posterIndex[title]:{}
  const genres=row.genre&&row.genre!=='Videoteca'? [row.genre] : info.genres||[]
  additions.set(i,{genres,rating:info.rating,link:info.link,description:row.description,duration:row.duration,cast:row.cast,playId:row.playId,station:tv||radio,logo:(tv||radio)&&!row.poster?stationLogos.get(row.title):null,hue:Array.from(row.title).reduce((a,c)=>a+c.charCodeAt(0)*7,0)%360,pending,id:'video:'+key,poster:info.poster||(typeof row.poster==='string'&&row.poster.startsWith('https://')?row.poster:'')})
  films.push([title,tv?'':row.year||'',row.director||'',radio?'Radio':tv?'TV':'Film',genres[0]||row.genre||(tv?'Canale TV':'Film')])
  files.push([...new Set([row.url,...(Array.isArray(row.streams)?row.streams:[])])].filter(url=>typeof url==='string'&&url.startsWith('https://')))
  values.push(i)
 }
 const prioritize=(a,b)=>Number(!!additions.get(b).poster)-Number(!!additions.get(a).poster)
 const movies=values.filter(i=>films[i][3]==='Film').sort(prioritize)
 const selected=[...new Set([...rankedFilms(),...movies])].slice(0,5)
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
  additions.clear()
  films.length=values.length=files.length=0
  includeFilms(library)
  lastCatalog=version
  const focused=document.activeElement
  render()
  if(!focused.isConnected)($('#catalog .tile')||$('#spot .primary'))?.focus({preventScroll:true})
 }catch{/* Leave the local catalogue available when the network is down. */}
 finally{checking=false}
}
let hlsPlayer,loadHls,generation=0,startTimer
function stopVideo(){
 generation++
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
document.addEventListener('error',e=>{
 if(e.target.matches?.('.programme'))e.target.remove()
 if(e.target.matches?.('.cover img'))e.target.parentElement.innerHTML=icon('star')
},true)
