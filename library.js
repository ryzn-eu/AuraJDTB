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
const escapeTV=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
const filmKey=i=>additions.get(i)?.id??i
function cover(i){
 const item=additions.get(i)
 if(item?.logo)return '<span class="cover station network n-'+item.logo+'"><img alt="" src="assets/networks/'+item.logo+'.png"></span>'
 if(item?.station&&!item.poster)return '<span class="cover station" style="--h:'+item.hue+'"><b>'+escapeTV(films[i][0])+'</b></span>'
 return '<span class="cover">'+(item?.poster?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="'+escapeTV(item.poster)+'">':icon('tv'))+'</span>'
}
// Keep local favourites and progress independent of a provider's display order.
function includeFilms(data){
 const seen=new Set()
 for(const row of data){
  if(!row||typeof row.title!=='string'||typeof row.url!=='string'||!row.url.startsWith('https://')||seen.has(row.url))continue
  seen.add(row.url)
  const i=films.length,tv=row.kind==='tv',radio=row.kind==='radio'
  additions.set(i,{directory:row.directory===true,station:tv||radio,logo:(tv||radio)&&!row.poster?stationLogos.get(row.title):null,hue:Array.from(row.title).reduce((a,c)=>a+c.charCodeAt(0)*7,0)%360,id:'video:'+row.url,poster:typeof row.poster==='string'&&row.poster.startsWith('https://')?row.poster:''})
  films.push([row.title,tv?'':row.year||'',row.director||'',radio?'Radio':tv?'TV':'Film',row.genre||(tv?'Canale TV':'Film')])
  files.push([row.url])
  values.push(i)
 }
 const prioritize=(a,b)=>Number(!!additions.get(b).poster)-Number(!!additions.get(a).poster)
 const movies=values.filter(i=>films[i][3]==='Film').sort(prioritize)
 const tv=values.filter(isTV).sort(prioritize)
 feature.splice(1,feature.length,...[movies[0],tv[0],movies[1],tv[1]].filter(i=>i!=null))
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
  const version=JSON.stringify(library)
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
let hlsPlayer,loadHls
function stopVideo(){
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
async function startVideo(i){
 const url=files[i][0]
 const issue=()=>{if(playing===i)$('#status').textContent='Video non disponibile. Controlla la rete o la compatibilità del formato.'}
 v.onerror=issue
 try{
  if(/\.m3u8(?:[?#]|$)/i.test(url)&&!v.canPlayType('application/vnd.apple.mpegurl')){
    const Hls=await getHls()
    if(playing!==i)return
    if(!Hls?.isSupported())return issue()
    hlsPlayer=new Hls({maxBufferLength:30})
    hlsPlayer.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)issue()})
    hlsPlayer.attachMedia(v);hlsPlayer.loadSource(url)
  }else v.src=url
  await v.play()
 }catch(err){
   if(err.name==='NotAllowedError'&&playing===i)$('#status').textContent='Premi ▶ per avviare.'
   else issue()
 }
}
document.addEventListener('error',e=>{
 if(e.target.matches?.('.cover img'))e.target.parentElement.innerHTML=icon('tv')
},true)
