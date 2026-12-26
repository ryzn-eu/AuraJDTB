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
// A catalogue card, an external offer or a successful detail lookup does not
// prove playback. Use the same URL validators as movieLinks, without probing
// thousands of pages when Home opens.
let homeFormats
function homeEntry(m,key){
 const entry=m?.ready?.[key]
 if(!homeFormats||!entry||m.station||m.child||m.comingSoon||m.noPlayer||m.failedKeys?.has(key))return false
 if(entry.mode==='direct')return !!homeFormats.videoURL(entry.url)
 return entry.mode==='inline'&&m.verifiedInline===true&&!!homeFormats.embeddedFilm(entry.url)
}
function readyFilm(i){
 const m=additions.get(i)
 return !m?.series&&homeEntry(m,'')
}
function homeEpisodes(m){
 return Object.keys(m.ready||{}).filter(k=>/^S\d{1,3} E\d{1,4}$/.test(k)&&homeEntry(m,k)).sort(inOrder)
}
function homeAvailable(i,resume=false){
 const m=additions.get(i)
 if(!m||m.child||m.comingSoon||films[i][3]!=='Film')return false
 if(!resume&&!m.series&&m.providerSource?.playbackStatus==='AVOD'&&providerLink(m))return true
 if(!m.ready)return false
 const saved=resume&&historyTV[filmKey(i)]
 if(resume&&!saved)return false
 if(!m.series)return !saved?.episode&&readyFilm(i)
 const episodes=homeEpisodes(m)
 return resume?episodes.includes(saved.episode):episodes.length>0
}
function rankedFilms(){
 const ids=new Map(values.filter(i=>films[i][3]==='Film').map(i=>[additions.get(i).playId,i]))
 return trends.map(id=>ids.get(id)).filter(i=>i!=null&&readyFilm(i))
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
const requestService=(url,options)=>window.auraSession.api(url,options)
const localArt=new Set([32158,34685,39065,41632,48945,50701,67,75025,77060,78665])
const fold=text=>String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").toLowerCase().trim()
const upcomingIDs=[]
function includeFilms(data){
 const seen=new Set()
 for(const row of data){
  if(!row||row.directory||typeof row.title!=='string')continue
  const pending=row.kind==='film'&&(row.pending===true||!!row.ready)&&!!row.playId
  const key=pending?'catalog:'+row.playId:row.url
  if(!pending&&!row.url?.startsWith('https://')||seen.has(key))continue
  seen.add(key)
  const i=films.length,tv=row.kind==='tv',radio=row.kind==='radio'
  const title=displayTitle(row.title)
  const info=!row.providerAdded&&!row.archivePost&&!tv&&!radio&&Object.hasOwn(posterIndex,title)?posterIndex[title]:{}
  const genreNames={'Televisione film':'Film TV',Romance:'Romantico','Sci-Fi & Fantasy':'Fantascienza e fantasy','Action & Adventure':'Azione e avventura','War & Politics':'Guerra e politica',Comedy:'Commedia',Animation:'Animazione',Family:'Famiglia'}
  const genres=[...new Set([...(row.genres||[]).map(g=>Object.hasOwn(genreNames,g)?genreNames[g]:g),...(row.genre&&!['Videoteca','Film'].includes(row.genre)?[row.genre]:[]),...info.genres||[]])]
  const seriesID=Number(info.link?.split('/')[4])||0
  const wide=seriesID===36672?'assets/series/36672/bg9.jpg':localArt.has(seriesID)?'assets/series/'+seriesID+'.jpg':''
  const poster=typeof row.poster==='string'&&row.poster.startsWith('https://')?row.poster:''
  // A new source cover must supersede the bundled copy, even when the play ID stays the same.
  const cached=info.poster?.includes(row.playId)&&(!poster||poster===info.sourcePoster)?info.poster:''
  const proxy=!row.archivePost&&row.playId&&poster&&/^https:\/\/(eurostream\.buzz|eurostreamings\.digital|image\.tmdb\.org|guardoseries\.autos|cdn\.streamingcommunityz\.prof|img\.(?:cine-blog01\.info|il-geniodellostreaming\.guru|animeworld\.ac|saturncdn\.net|guardaseriex\.fun|casa-cinema\.fun|filmsenzalimit\.uno))\//.test(poster)?service+'/cover?id='+row.playId+'&v='+encodeURIComponent(poster.split('/').pop().split('?')[0]):''
  additions.set(i,{...row,genres,rating:info.rating,link:info.link,seriesID,series:!!(row.series||seriesID||row.seasons||/ · \d+x\d+$/.test(title)),
    station:tv||radio,logo:(tv||radio)&&!poster?stationLogos.get(row.title):null,
    hue:Array.from(row.title).reduce((a,c)=>a+c.charCodeAt(0)*7,0)%360,pending,id:'video:'+key,
    wide,poster:cached||proxy||poster||info.poster||'',fallback:cached?poster:(info.poster||poster)})
  films.push([title,tv?'':row.year||'',row.director||'',radio?'Radio':tv?'TV':'Film',genres[0]||(tv?'Canale TV':radio?'Radio':row.series?'Serie TV':'Film')])
  files.push([...new Set([row.url,...(Array.isArray(row.streams)?row.streams:[])])].filter(url=>typeof url==='string'&&url.startsWith('https://')))
  if(row.comingSoon)upcomingIDs.push(i)
  else values.push(i)
 }
 const identity=(i,title)=>[fold(title),films[i][1],additions.get(i).language||'UNKNOWN'].join('|')
 const titles=new Map(values.filter(i=>!additions.get(i).archivePost&&films[i][3]==='Film').map(i=>[identity(i,films[i][0]),i]))
 for(const i of values){
   const match=films[i][0].match(/^(.+?)\s*·\s*(\d+)x(\d+)$/i)
   if(!match||films[i][3]!=='Film')continue
   const key=identity(i,match[1])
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
 selectFeatures()
}
function selectFeatures(){
 const movies=values.filter(i=>homeAvailable(i))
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
   const r=await requestService(url,{credentials:'omit',signal:AbortSignal.timeout(6000)})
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
// The catalogue keeps Aura IDs. The public player is a top-level destination only.
let providerRows=[]
function providerLink(m){
 const src=m?.providerSource
 if(src?.provider!=='rakuten_tv'||src.type!=='external'||!Number.isFinite(src.expires)||src.expires<=Date.now()||
    typeof src.id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,179}$/.test(src.id))return ''
 return 'https://www.rakuten.tv/it/player/movies/stream/'+src.id
}
// Keep a single back-stack entry, even when the browser discards Aura's page.
// Never retain media URLs, access tokens, player sessions or account records.
function returnKey(){return profileKey+'providerReturn'}
function returnState(){
 try{
   const previous=JSON.parse(sessionStorage.getItem(returnKey())||'null')
   const age=Date.now()-previous?.saved
   if(age>=0&&age<21600000&&previous.id===initialFilm)return previous
 }catch{}
}
// Some app shells discard the browsing context or omit the fragment on return.
// Reopen the last sheet once, only for this account and an unqualified home URL.
function installedAura(){return matchMedia('(display-mode: standalone)').matches||!!navigator.standalone}
function pendingFilm(){
 if(location.hash)return location.hash.match(/^#film\/([a-z0-9-]{1,60})$/)?.[1]
 if(!installedAura()||location.pathname!=='/'||location.search)return
 try{
   const key=returnKey()+':resume'
   const last=JSON.parse(localStorage.getItem(key)||'null')
   if(!last)return
   localStorage.removeItem(key)
   const age=Date.now()-last.saved
   if(age>=0&&age<21600000&&/^[a-z0-9-]{1,60}$/.test(last.id))return last.id
 }catch{}
}
function restoreArchive(index){
 // Only after a fresh authenticated /films response confirms version and size.
 if(!index?.version||!returnState())return
 try{
   const saved=JSON.parse(sessionStorage.getItem(returnKey()+':cards')||'null')
   if(saved?.version!==index.version||!Array.isArray(saved.cards)||saved.cards.length!==index.count)return
   if(!saved.cards.every((c,n)=>Array.isArray(c)&&Number.isSafeInteger(c[0])&&c[0]>0&&
     (!n||c[0]<saved.cards[n-1][0])&&typeof c[1]==='string'&&typeof c[2]==='string'&&
     typeof c[3]==='string'&&Array.isArray(c[4])&&c[4].every(g=>typeof g==='string')))return
   archiveRows=saved.cards
   archiveDone=true
 }catch{}
}
function rememberFilm(m){
 const id=m.playId
 if(typeof id!=='string'||!/^[a-z0-9-]{1,60}$/.test(id))return false
 const previous={id,view,query:query.value.slice(0,160),category,maxItems,scrollY:window.scrollY,
   tab:sheetState?.tab,top:story.scrollTop,collection:view==='Raccolta'?collectionKeys.name:'',saved:Date.now()}
 try{
   sessionStorage.setItem(returnKey(),JSON.stringify(previous))
   if(archiveDone&&archiveVersion)sessionStorage.setItem(returnKey()+':cards',JSON.stringify({version:archiveVersion,cards:archiveRows}))
 }catch{/* Storage may be disabled or full. The film ID remains in history. */}
 if(installedAura())try{localStorage.setItem(returnKey()+':resume',JSON.stringify({id,saved:previous.saved}))}catch{}
 try{history.replaceState(history.state,'','#film/'+id)}catch{}
 return true
}
function openProvider(m){
 const url=providerLink(m)
 if(!url||m.comingSoon)return notice('Disponibilità da verificare.')
 if(!rememberFilm(m))return
 try{
   // In a preview frame a _self navigation would put the player inside an
   // iframe, which the provider forbids. Never request a new tab or window.
   if(window!==window.top)throw Error('embedded')
   location.assign(url)
 }catch{
   notice('Apri Aura nel browser per avviare il film nella stessa scheda.')
 }
}
function restoreFilm(){
 if(!initialFilm)return
 const i=values.find(i=>additions.get(i).playId===initialFilm||additions.get(i).providerKey===initialFilm)
 if(i==null)return
 const previous=returnState()
 const group=previous?.collection&&collections.find(c=>c.name===previous.collection)
 if(previous&&(group||['Home','Cerca','Film','Cinema','La mia lista'].includes(previous.view))){
   if(group)collectionKeys=group
   view=group?'Raccolta':previous.view
   query.value=String(previous.query||'').slice(0,160)
   category=previous.category||''
   maxItems=Math.min(2400,Math.max(24,Number(previous.maxItems)||24))
   render()
   window.scrollTo(0,Number(previous.scrollY)||0)
 }
 try{history.replaceState(history.state,'','#film/'+initialFilm)}catch{}
 initialFilm=''
 showStory(i)
 if(previous){
   if(['Dettagli','Cast'].includes(previous.tab)){sheetState.tab=previous.tab;paintStory()}
   story.scrollTop=Number(previous.top)||0
   story.querySelector('[data-provider]')?.focus({preventScroll:true})
 }
}
function clearFilmReturn(){
 if(!/^#film\/[a-z0-9-]{1,60}$/.test(location.hash))return
 try{
   const key=returnKey()+':resume'
   const last=JSON.parse(localStorage.getItem(key)||'null')
   if(last&&location.hash==='#film/'+last.id)localStorage.removeItem(key)
 }catch{}
 try{
   sessionStorage.removeItem(returnKey())
   sessionStorage.removeItem(returnKey()+':cards')
 }catch{}
 try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
}
let offerStamp=0
async function syncOffers(remote){
 const info=remote.rakuten
 if(!info){
   offerStamp=0
   providerRows=Array.isArray(remote.sources)?remote.sources:[]
   return
 }
 if(offerStamp===info.stamp&&providerRows.length===info.total)return
 try{
   const r=await requestService(service+'/films?rakuten=it',{signal:AbortSignal.timeout(12000)})
   if(!r.ok)throw Error('catalogue')
   const {cards,expires,total}=await r.json()
   if(!Array.isArray(cards)||cards.length!==total||!Number.isFinite(expires)||expires<=Date.now())throw Error('expired')
   const items=cards.map(([number,id,title,year,minutes,poster,genres,description,backdrop],n)=>{
     const source={provider:'rakuten_tv',id,expires,type:'external',playbackStatus:'AVOD',position:n}
     if(!Number.isSafeInteger(number)||number<=0||!providerLink({providerSource:source})||!title||!Array.isArray(genres))throw Error('card')
     return {playId:'rt-'+number,source,status:'AVAILABLE_EXTERNAL',added:info.stamp,created:true,
       metadata:{title,year,duration:minutes+' min',poster,genres,description,backdrop}}
   })
   providerRows=items
   offerStamp=info.stamp
 }catch{
   lastCheck=0
   providerRows=providerRows.filter(p=>p.source?.expires>Date.now())
 }
}
function mergeProviders(rows){
 if(!providerRows.length)return rows
 const existing=new Map(),titles=new Map()
 const titleId=m=>fold(m.title).replace(/\s*\(\d{4}\)$/,'').replace(/[^a-z0-9]/g,'')+'|'+m.year
 for(const m of rows){
   if(m.series||m.kind!=='film'||m.comingSoon)continue
   existing.set(m.playId,m)
   if(m.archivePost)existing.set('gp-'+m.archivePost,m)
   const key=titleId(m)
   if(m.year)titles.set(key,titles.has(key)?null:m)
 }
 const output=new Map(),created=[]
 for(const {playId,source,metadata,added,status,created:isNew} of providerRows){
   const extra={providerKey:playId,providerSource:source,providerStatus:status}
   if(!providerLink(extra))continue
   const current=existing.get(playId)||(isNew&&titles.get(titleId(metadata)))
   // Only one unambiguous title + year may reuse the archive ID and progress.
   if(current&&!output.has(current)){
     const merged={...current,...extra,providerInfo:metadata}
     for(const k of ['poster','genres','description','duration','backdrop'])if(!merged[k]?.length&&metadata[k])merged[k]=metadata[k]
     output.set(current,merged)
   }else if(isNew){
     created.push({...metadata,...extra,playId,pending:true,kind:'film',providerAdded:added})
   }
 }
 return [...rows.map(m=>output.get(m)||m),...created]
}
let initialFilm
let lastCatalog='',staffFilms=[],checking=false,lastCheck=0
let archiveVersion=0,archiveRows=[],archiveNext=null,archiveDone=false
function joinArchive(){
 const identity=m=>fold(m.title).replace(/\s*\(\d{4}\)$/,'')+'|'+(m.year||'')
 const matches=new Map(staffFilms.filter(m=>m.kind==='film'&&!m.series).map(m=>[identity(m),m]))
 const verified=new Map(staffFilms.filter(m=>m.archivePost).map(m=>[m.archivePost,m]))
 const rows=[],merged=new Set()
 for(const [post,title,year,file,genres,score] of archiveRows){
   const poster=file?'https://image.tmdb.org/t/p/w500/'+file:''
   const movie={title,year,poster,genres,score,kind:'film',pending:true,archivePost:post,playId:'gp-'+post}
   const known=verified.get(post)||matches.get(identity(movie))
   if(known&&(!known.archivePost||known.archivePost===post)&&!merged.has(known)){
     merged.add(known)
     rows.push({...known,archivePost:post,poster:poster||known.poster,genres:genres.length?genres:known.genres,score:score||known.score})
   }else rows.push(movie)
 }
 return rows.concat(staffFilms.filter(m=>!merged.has(m)))
}
// Editorial selection of upcoming cinema releases. Never infer absence from a missing player row.
const previews=[
 ['tt21361444','Avengers: Secret Wars','Anthony Russo, Joe Russo','Azione','Fantascienza'],
 ['tt6113186','Shrek 5','Brad Ableson, Walt Dohrn, Conrad Vernon','Animazione','Commedia'],
 ['tt19850008','The Batman: Part II','Matt Reeves','Crime','Drammatico'],
 ['tt26680923','Frozen III','Jennifer Lee','Animazione','Famiglia'],
 ['tt16360004','Spider-Man: Beyond the Spider-Verse','Bob Persichetti, Justin K. Thompson','Animazione','Azione'],
 ['tt29873948','The Legend of Zelda','Wes Ball','Avventura','Fantasy'],
 ['tt16744566','Sonic 4 – Il film','Jeff Fowler','Commedia','Famiglia'],
 ['tt32561550','Godzilla x Kong: Supernova','Grant Sputore','Fantascienza','Azione'],
 ['tt28069611','Star Wars: Starfighter','Shawn Levy','Fantascienza','Avventura'],
 ['tt32328070','The Lord of the Rings: The Hunt for Gollum','Andy Serkis','Fantasy','Avventura'],
 ['tt37833661','Man of Tomorrow','James Gunn','Fantascienza','Azione'],
 ['tt33088418','Incredibles 3','Peter Sohn','Animazione','Famiglia']
]
function upcomingTitles(catalogue=staffFilms){
 const identity=t=>fold(t).replace(/\s*\(\d{4}\)$/,'').replace(/[^a-z0-9]/g,'')
 const seen=new Set(catalogue.filter(m=>m.kind==='film').map(m=>identity(m.title)))
 return previews.filter(([,title])=>!seen.has(identity(title))).slice(0,10)
   .map(([id,title,director,...genres])=>({title,director,genres,kind:'film',pending:true,
     poster:'https://images.metahub.space/poster/medium/'+id+'/img',playId:'soon-'+id,comingSoon:true,noPlayer:true}))
}
function renderLibrary(stations){
 if(playing>=0||$('dialog[open]')){lastCheck=0;return}
 const version=JSON.stringify([staffFilms,stations,trends,archiveVersion,archiveRows.length,offerStamp||providerRows,providerRows.length])
 if(version===lastCatalog)return
 const previous=additions.get(feature[slide])?.playId
 additions.clear()
 films.length=values.length=files.length=0
 upcomingIDs.length=0
 const catalogue=mergeProviders(joinArchive())
 includeFilms([...catalogue,...stations,...upcomingTitles(catalogue)])
 if(previous)slide=Math.max(0,feature.findIndex(i=>additions.get(i)?.playId===previous))
 checkAlerts()
 lastCatalog=version
 const focused=document.activeElement
 render()
 if(!focused.isConnected)($('#catalog .tile')||$('#spot .primary'))?.focus({preventScroll:true})
}
async function syncFilms(){
 if(checking||playing>=0||Date.now()-lastCheck<900000)return
 if(initialFilm===undefined)initialFilm=pendingFilm()||''
 checking=true;lastCheck=Date.now()
 try{
  const [stations,remote]=await Promise.all([nationalList(),requestService(service+'/films',{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null)])
  if(Array.isArray(remote?.films)){
    if(!homeFormats&&remote.films.some(m=>m.ready)){
      try{homeFormats=await import('./players.mjs?v=43')}catch{lastCheck=0}
    }
    await syncOffers(remote)
    staffFilms=remote.films.filter(f=>f.kind!=='film'||f.linked||Object.keys(f.ready||{}).length)
    trends=remote.trending||[]
    const version=remote.archive?.version||0
    if(archiveVersion!==version){
      archiveVersion=version
      archiveRows=[]
      archiveNext=null
      archiveDone=false
      restoreArchive(remote.archive)
    }
  }else lastCheck=0
  if(archiveVersion&&!archiveDone){
    if(providerRows.length&&!initialFilm)renderLibrary(stations)
    // Show the newest batch first. Fetch only metadata in the background,
    // resuming at the last successful cursor after a network interruption.
    try{
      do{
        const r=await requestService(service+'/archive'+(archiveNext?'?before='+archiveNext:''),{signal:AbortSignal.timeout(12000)})
        if(!r.ok)break
        const {cards,next}=await r.json()
        if(!Array.isArray(cards)||next&&(!Number.isSafeInteger(next)||next>=(archiveNext||Infinity)))break
        archiveRows.push(...cards)
        if(!archiveNext&&next)renderLibrary(stations)
        archiveNext=next
        archiveDone=!next
      }while(archiveNext)
    }catch{/* Keep the pages already received. */}
  }
  if(archiveVersion&&!archiveDone)lastCheck=0
  renderLibrary(stations)
  restoreFilm()
 }finally{checking=false}
}
let hlsPlayer,generation=0,startTimer,activeVideo
const playerModule=()=>import('./stream-player.mjs?v=43')
function stopVideo(){
 generation++
 document.getElementById('inlineFilm')?.remove()
 activeVideo?.stop()
 activeVideo=null
 $('#tracks').replaceChildren()
 clearTimeout(startTimer)
 v.onplaying=null
 v.onwaiting=null
 if(hlsPlayer){hlsPlayer.destroy();hlsPlayer=null}
 v.onerror=null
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
     const Hls=await (await playerModule()).getHls()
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
 if(item?.station)return true
 const minutes=Number(item.art?.episodes?.[item.episode]?.runtime||String(item.duration||'').match(/^(\d+)\s*min/i)?.[1])
 return Number.isFinite(seconds)&&seconds>Math.max(60,minutes>0?minutes*30:0)
}
function showTracks({video,hls,dash}){
 const box=$('#tracks')
 box.replaceChildren()
 function selector(label,items,selected,change,off=false){
   if(!items.length||!off&&items.length<2)return
   const select=document.createElement('select')
   select.setAttribute('aria-label',label)
   if(off)select.add(new Option('Senza sottotitoli','-1'))
   items.forEach((t,n)=>select.add(new Option(/^[a-z]{2,3}(-[a-z]{2})?$/i.test(t.language||t.lang||'')?(t.language||t.lang):label+' '+(n+1),n)))
   select.value=String(selected)
   select.onchange=()=>change(Number(select.value))
   box.append(select)
 }
 if(dash){
   const audio=dash.getAudioLanguages()
   selector('Audio',audio.map(language=>({language})),audio.indexOf(dash.getVariantTracks().find(t=>t.active)?.language),n=>dash.selectAudioLanguage(audio[n]))
   const subs=dash.getTextTracks()
   selector('Sottotitoli',subs,dash.isTextTrackVisible()?subs.findIndex(t=>t.active):-1,n=>{
     if(n>=0)dash.selectTextTrack(subs[n])
     dash.setTextTrackVisibility(n>=0)
   },true)
 }else if(hls){
   selector('Audio',hls.audioTracks,hls.audioTrack,n=>{hls.audioTrack=n})
   selector('Sottotitoli',hls.subtitleTracks,hls.subtitleTrack,n=>{hls.subtitleTrack=n},true)
 }else{
   const audio=Array.from(video.audioTracks||[])
   selector('Audio',audio,audio.findIndex(t=>t.enabled),n=>audio.forEach((t,k)=>{t.enabled=k===n}))
 }
}
const openedFilms=new Set()
async function firstVideo(i,session){
 const {signal,selection}=session
 const active=()=>!signal.aborted&&session===playSession&&playing===i&&detail.open
 const winner=await selection.next()
 if(!active()){winner?.stop();return}
 if(!winner&&session.inline){
   const frame=document.createElement('iframe')
   frame.id='inlineFilm'
   frame.title=$('#filmName').textContent
   frame.sandbox='allow-scripts allow-forms allow-same-origin allow-presentation'
   frame.allow='autoplay; fullscreen; picture-in-picture; camera none; microphone none; geolocation none'
   frame.referrerPolicy='origin'
   const item=additions.get(i)
   if(item.verifiedInline&&!openedFilms.has(item.archivePost)){
     openedFilms.add(item.archivePost)
     requestService(service+'/play?open='+item.archivePost,{method:'POST',keepalive:true}).catch(()=>openedFilms.delete(item.archivePost))
   }
   frame.src=session.inline
   v.hidden=true
   $('#pip').hidden=true
   $('#status').textContent=''
   v.after(frame)
   signal.addEventListener('abort',()=>frame.remove(),{once:true})
   return
 }
 if(!winner)return playbackError(session.noEpisode?'Non ci sono ancora episodi disponibili.':
   session.maintenance?'Video in manutenzione.':session.denied?'Le fonti non consentono la riproduzione.':'Video momentaneamente non disponibile.')
 const previous=v
 activeVideo=winner
 v=winner.video
 v.controls=true
 v.volume=previous.volume
 v.muted=previous.muted
 previous.replaceWith(v)
 previous.pause()
 previous.removeAttribute('src')
 previous.load()
 bindVideo()
 showTracks(winner)
 if(v.currentTime>0)v.currentTime=0
 if(session.resume>0&&session.resume<v.duration-3)v.currentTime=session.resume
 else restoreTime(i)
 const current=()=>active()&&activeVideo===winner
 const retry=(_reason,position)=>{
   if(!current())return
   session.resume=position||v.currentTime||0
   stopVideo()
   $('#status').textContent='Caricamento…'
   firstVideo(i,session).catch(()=>{if(active())playbackError('Video momentaneamente non disponibile.')})
 }
 v.onwaiting=()=>{
   if(!current()||v.paused||v.ended)return
   clearTimeout(startTimer)
   startTimer=setTimeout(()=>{if(current()&&!v.paused&&!v.ended&&v.readyState<3)retry()},15000)
 }
 v.onplaying=()=>{
   if(!current())return
   clearTimeout(startTimer)
   $('#status').textContent=''
 }
 winner.setFailure(retry)
 if(!current())return
 startTimer=setTimeout(retry,12000)
 try{await v.play()}catch(e){
   if(!current())return
   if(e.name==='NotAllowedError'){clearTimeout(startTimer);$('#status').textContent='Premi ▶ per avviare.'}
   else if(e.name!=='AbortError'||!v.paused)retry()
   else clearTimeout(startTimer)
 }
}
document.addEventListener('error',e=>{
 const image=e.target
 if(image.matches?.('.upcoming .poster img')){
   // Keep the title and its sheet accessible if artwork is temporarily offline.
   image.remove()
   return
 }
 if(image.matches?.('.programme'))image.remove()
 else if(image.matches?.('img[data-fallback]')){
   const fallback=image.dataset.fallback
   delete image.dataset.fallback
   if(fallback&&image.getAttribute('src')!==fallback)image.src=fallback
   else image.remove()
 }else if(image.matches?.('.poster img,.still img,.hero img,.card img,.cast img'))image.remove()
 else if(image.matches?.('.cover img'))image.parentElement.textContent=image.closest('[data-film]')?.getAttribute('aria-label')||''
},true)
