// Artwork is supplemental. Episode keys and playable links always come from the published catalogue.
const pictureTag=(path,cls='',fallback='',alt='')=>path?'<img referrerpolicy="no-referrer" decoding="async" alt="'+escapeTV(alt)+'" class="'+cls+'" src="'+escapeTV(path)+'" data-fallback="'+escapeTV(fallback)+'">':''
const isShow=i=>additions.get(i)?.series
const episodeSeason=key=>Number(key?.match(/^S(\d+)/)?.[1]||0)
const episodeNo=key=>Number(key?.match(/E(\d+)$/)?.[1]||0)
const inOrder=(a,b)=>episodeSeason(a)-episodeSeason(b)||episodeNo(a)-episodeNo(b)
function sourceURL(i){
 return service+'/media?id='+encodeURIComponent(additions.get(i).playId)
}
async function requestJSON(url,timeout=14000,signal,method='GET'){
 const {lookup,combineSignals}=await import('./stream-engine.mjs')
 const r=await lookup(url,{method,credentials:'omit',redirect:'error',signal:combineSignals(signal,AbortSignal.timeout(timeout))})
 if(!r.ok){
   await r.body?.cancel()
   return {blocked:[401,403,451].includes(r.status),missing:[404,410].includes(r.status),unavailable:true,http:r.status}
 }
 return r.json()
}
const seriesRoot='assets/series/36672/'
const mediaMemo=new Map()
async function artwork(i){
 const item=additions.get(i)
 if(!isShow(i))return {}
 const key=item.seriesID||fold(item.title)
 if(mediaMemo.has(key))return mediaMemo.get(key)
 const fetchArt=async()=>{
   if(item.seriesID===36672){
     const result=await requestJSON(seriesRoot+'art.json')
     for(const a of [...result.cast,...Object.values(result.episodes)])a.pic=seriesRoot+a.pic
     return result
   }
   const name=item.title.replace(/\s*\(\d{4}\)$/,'')
   const origin='https://api.tvmaze.com/'
   let id=item.seriesID
   if(!id){
     const candidates=await requestJSON(origin+'search/shows?q='+encodeURIComponent(name),5000)
     const hits=candidates.map(t=>t.show).filter(t=>fold(t.name)===fold(name)&&(!item.year||t.premiered?.slice(0,4)===item.year))
     if(hits.length!==1)return {}
     id=hits[0].id
   }
   const data=await requestJSON(origin+'shows/'+id+'?embed[]=cast&embed[]=images&embed[]=episodes',8500)
   const {cast=[],images=[],episodes=[]}=data._embedded||{}
   const image=img=>img?.medium?.startsWith('https://static.tvmaze.com/')?img.medium:''
   const background=images.find(x=>x.type==='background'&&x.main)||images.find(x=>x.type==='background')
   const backdrop=background?.resolutions?.original?.url
   const listing=Object.fromEntries(episodes.filter(x=>x.number).map(x=>['S'+x.season+' E'+x.number,{runtime:x.runtime,pic:image(x.image),title:x.name}]))
   return {cast:cast.slice(0,24).map(c=>({name:c.person.name,role:c.character.name,pic:image(c.person.image)})),
     episodes:listing,portrait:image(data.image),landscape:backdrop?.startsWith('https://static.tvmaze.com/')?backdrop:'',
     link:'https://www.tvmaze.com/shows/'+id,year:data.premiered?.slice(0,4),network:data.network?.name||data.webChannel?.name,
     plot:displayTitle((data.summary||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim()}
 }
 const result=fetchArt().catch(()=>({}))
 mediaMemo.set(key,result)
 return result
}
function rememberAlert(i){
 const item=additions.get(i)
 return {latest:item.latest,count:item.episodeCount}
}
function checkAlerts(){
 for(const i of values){
   const key=filmKey(i),record=alerts[key],item=additions.get(i)
   if(!record||!item.latest)continue
   if(!record.latest){alerts[key]=rememberAlert(i);continue}
   if(inOrder(item.latest,record.latest)>0||item.episodeCount>record.count){
     alerts[key]={...rememberAlert(i),unread:true}
     notice('Nuovi episodi di '+films[i][0])
   }
 }
 write('alerts',alerts)
 $('#account').classList.toggle('updates',Object.values(alerts).some(a=>a.unread))
}
function saveButton(i,alert=false){
 const selected=alert?!!alerts[filmKey(i)]:fav.includes(filmKey(i))
 const label=alert?(selected?'Disattiva avvisi':'Avvisami sui nuovi episodi'):(selected?'Rimuovi dalla lista':'Aggiungi alla lista')
 return '<button class="round '+(alert?'alert':'save')+(selected?' saved':'')+'" data-'+(alert?'alert':'save')+'="'+i+'" title="'+label+'" aria-label="'+label+'" aria-pressed="'+selected+'">'+icon(alert?'bell':selected?'check':'plus')+'</button>'
}
function heroHTML(i,sheet=false,episode=''){
 if(i==null||i<0)return '<div class="hero"><div id="spot" class="copy"><h1 class="storyTitle">Aura TV</h1><button class="btn hot primary" data-nav="Serie TV">Esplora serie TV</button></div><div class="slides" id="dots" hidden></div></div>'
 const m=additions.get(i),title=films[i][0],logo=m.seriesID===36672
 const background=logo&&sheet?seriesRoot+'bg2.jpg':m.wide||m.art?.landscape||m.backdrop||m.poster
 const rating=m.score||m.rating
 const genres=m.genres.filter(g=>g!=='Drammatico'||m.genres.length<=2)
 const summary=m.description||m.art?.plot
 const meta=[rating?'<span class="tiny" title="'+(m.score?'TMDb':'TVmaze')+'">'+icon('star')+Number(rating).toLocaleString('it-IT',{maximumFractionDigits:1})+'</span>':'',
  escapeTV(m.year||m.art?.year),m.seasons?Number(m.seasons)+(m.seasons===1?' stagione':' stagioni'):escapeTV(m.duration),
  escapeTV(genres.slice(0,2).join(' · ')||(isShow(i)?'Serie TV':'Film'))].filter(Boolean).join('<i></i>')
 const people=m.art?.cast?.length?m.art.cast.map(x=>x.name):(m.cast||'').split(',').filter(Boolean)
 const credits=sheet&&(people.length||m.director)?'<div class="credits">'+(people.length?'<div><b>Con</b>'+escapeTV(people.slice(0,3).map(x=>x.trim()).join(', '))+'</div>':'')+
   (m.director?'<div><b>'+(isShow(i)?'Creata da':'Regia')+'</b>'+escapeTV(m.director)+'</div>':'')+'</div>':''
 return '<div class="hero'+(logo?'':' other')+'">'+pictureTag(background,'bg',m.poster)+'<div '+(sheet?'':'id="spot" ')+'class="copy">'+
   (sheet?'':'<div class="over">'+icon('spark')+'In primo piano</div>')+
   (logo?pictureTag(seriesRoot+'bg3.jpg','wordmark','',title):'<h1 class="storyTitle">'+escapeTV(title)+'</h1>')+
   '<div class="meta">'+meta+'</div>'+(summary?'<p class="syn">'+escapeTV(summary)+'</p>':'')+credits+
   '<div class="action" '+(sheet?'id="episodeBox"':'')+'><button class="btn hot primary" data-start="'+i+'" data-key="'+escapeTV(episode)+'">'+icon('play')+'Riproduci'+
   (sheet&&episode?'<small>'+escapeTV(episode)+'</small>':'')+'</button>'+
   (sheet?'':'<button class="btn" data-film="'+i+'">'+icon('info')+'Dettagli</button>')+saveButton(i)+(sheet&&m.pending&&isShow(i)?saveButton(i,true):'')+'</div></div>'+
   (sheet?'':'<div class="slides" id="dots"'+(feature.length<2?' hidden':'')+'>'+feature.map((n,k)=>'<button data-slide="'+k+'" class="'+(k===slide?'active':'')+'" aria-pressed="'+(k===slide)+'" aria-label="'+escapeTV(films[n][0])+'"></button>').join('')+'</div>')+'</div>'
}
let sheetState,episodeObserver
function titleData(i,signal){
 const m=additions.get(i)
 if(!m.pending||m.grouped)return Promise.resolve({streams:m.originalLinks||files[i]})
 if(!m.request||m.requestSignal?.aborted||Date.now()-m.requested>120000){
   m.requestSignal=signal
   m.loadingTitle=true
   m.requested=Date.now()
   const ids=[...new Set([m.playId,...m.alternateIDs||[]])]
   m.request=import('./stream-engine.mjs').then(({pool})=>pool(ids,3,id=>requestJSON(service+'/media?id='+encodeURIComponent(id)+'&details=1',26000,signal),signal)).then(rows=>{
     if(m.requestSignal===signal)m.loadingTitle=false
     const all=rows.map(r=>r.value||{unavailable:true})
     const main=all.find(x=>x.episodes?.length)||all.find(x=>!x.unavailable)||all[0]
     const episodes=[...new Set(all.flatMap(x=>x.episodes||[]))].sort(inOrder)
     return {...main,episodes,bySource:new Map(ids.map((id,n)=>[id,all[n]])),titles:Object.assign({},...all.map(x=>x.titles),main.titles),
       streams:[...new Set(all.flatMap(x=>x.streams||[]))]}
   })
 }
 return m.request
}
function updateInfo(i,data){
 const m=additions.get(i),info=data.info||{}
 m.titles={...m.titles,...data.titles}
 const genres=m.genres.length?m.genres:info.genres||[]
 const poster=m.poster||info.poster
 Object.assign(m,info,{genres,poster})
 m.labels=[...new Set([...(data.episodes||[]),...(m.imported?.keys()||[])])].sort(inOrder)
 if(m.labels.length){
    m.series=true
    m.seasons=new Set(m.labels.map(episodeSeason)).size
    m.episodeCount=m.labels.length
    m.latest=m.labels.at(-1)
    m.firstEpisode=m.labels[0]
 }
}
function seasonEpisode(i,num){
 const m=additions.get(i)
 const recent=m.episode||historyTV[filmKey(i)]?.episode
 const labels=m.labels||[]
 if(recent&&(!num||episodeSeason(recent)===num)&&(!labels.length||labels.includes(recent)))return recent
 const available=labels.filter(key=>!num||episodeSeason(key)===num)
 return available.find(key=>episodeNo(key)>0)||available[0]||m.firstEpisode||''
}
function showStory(i){
 const item=additions.get(i)
 if(!item||item.station)return
 const state=sheetState={i,tab:'',season:0,loading:true,controller:new AbortController()}
 story.setAttribute('aria-label',films[i][0])
 if(alerts[filmKey(i)]?.unread){alerts[filmKey(i)].unread=false;checkAlerts()}
 paintStory()
 show(story)
 const active=()=>state===sheetState&&story.open
 titleData(i,state.controller.signal).then(data=>{
   if(!active())return
   updateInfo(i,data)
   state.loading=false
   state.failed=data.unavailable&&!item.labels.length&&!data.streams?.length
   paintStory()
   if(!item.art&&!state.artPending)loadArt()
 }).catch(()=>{
   if(!active())return
   if(item.imported)updateInfo(i,{})
   state.loading=false
   state.failed=true
   paintStory()
 })
 function loadArt(){
   if(!isShow(i))return
   state.artPending=true
   artwork(i).then(art=>{
     item.art=art
     if(active())paintStory()
   })
 }
 if(!item.art)loadArt()
}
function cleanupStory(){
 sheetState?.controller.abort()
 sheetState=null
 episodeObserver?.disconnect()
}
function episodeBody(i,key){
 const m=additions.get(i),entry=m.details?.[key]||{},art=m.art?.episodes?.[key]||{}
 const n=episodeNo(key),pic=art.pic||entry.poster||m.wide||m.backdrop||m.poster
 const title=m.titles?.[key]||(!/^Episodio \d+$/i.test(entry.episodeTitle)?entry.episodeTitle:'')||art.title||'Episodio '+n
 const date=/^\d{4}-\d{2}-\d{2}$/.test(entry.date)?new Date(entry.date+'T12:00Z').toLocaleDateString('it-IT',{dateStyle:'long'}):''
 const description=entry.description||[date,entry.director?'Regia di '+entry.director:''].filter(Boolean).join(' · ')||'Stagione '+episodeSeason(key)+' · Episodio '+n
 return '<span class="still">'+placeholder(i)+pictureTag(pic,'',m.poster)+'<span class="bubble">'+icon('play')+'</span>'+
  (art.runtime?'<span class="runtime">'+Number(art.runtime)+' min</span>':'')+'</span>'+
  '<h3><em>'+String(n).padStart(2,'0')+'</em>'+escapeTV(title)+'</h3><p>'+escapeTV(description)+'</p>'
}
function hydrateEpisodes(i){
 const m=additions.get(i),state=sheetState
 if(!m.pending||!window.IntersectionObserver)return
 m.details??={}
 const queue=[]
 let running=0
 function drain(){
   while(running<3&&queue.length&&state===sheetState){
     const b=queue.shift(),key=b.dataset.key
     state.pending??=new Set()
     if(!b.isConnected||m.details[key]||state.pending.has(key))continue
     state.pending.add(key)
     running++
     requestJSON(sourceURL(i)+'&info=1&key='+encodeURIComponent(key),12000,state.controller.signal).then(result=>{
       if(state!==sheetState||!result.info)return
       m.details[key]=result.info
       const active=story.querySelector('.ep[data-key="'+CSS.escape(key)+'"]')
       if(active)active.innerHTML=episodeBody(i,key)
     }).catch(()=>{}).finally(()=>{running--;state.pending.delete(key);drain()})
   }
 }
 const observer=episodeObserver=new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting){
     observer.unobserve(e.target)
     queue.push(e.target)
   }
   drain()
 },{root:story,rootMargin:'60px'})
 story.querySelectorAll('.ep').forEach(b=>observer.observe(b))
}
function paintStory(){
 const state=sheetState
 if(!state)return
 const {i}=state,m=additions.get(i)
 const labels=m.labels||[]
 const seasons=[...new Set(labels.map(episodeSeason))]
 if(!seasons.includes(state.season))state.season=episodeSeason(seasonEpisode(i))||seasons[0]
 const selected=seasonEpisode(i,state.season)
 const cast=m.art?.cast?.length?m.art.cast.map(x=>({...x})):[]
 for(const name of (m.cast||'').split(',').map(x=>x.trim()).filter(Boolean)){
    if(!cast.some(x=>fold(x.name)===fold(name)))cast.push({name})
 }
 const tabs=[...(labels.length?['Episodi']:[]),...(cast.length?['Cast']:[]),'Dettagli']
 const tab=tabs.includes(state.tab)?state.tab:tabs[0]
 const bar='<div class="tabs">'+tabs.map(t=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'" aria-pressed="'+(tab===t)+'">'+t+'</button>').join('')+'</div>'
 let body=''
 if(tab==='Episodi'){
   const titles=labels.filter(k=>episodeSeason(k)===state.season)
   body='<div class="sbar"><div class="selector"><select aria-label="Stagione" id="season">'+seasons.map(num=>'<option value="'+num+'"'+(num===state.season?' selected':'')+'>Stagione '+num+'</option>').join('')+
    '</select>'+icon('down')+'</div><span>'+titles.length+(titles.length===1?' episodio':' episodi')+'</span></div><div class="episodes">'+
    titles.map(key=>'<button class="ep" data-start="'+i+'" data-key="'+escapeTV(key)+'" aria-label="Riproduci '+escapeTV(key)+'">'+episodeBody(i,key)+'</button>').join('')+'</div>'
 }else if(tab==='Cast'){
   body='<div class="cast">'+cast.map(c=>'<div>'+(c.pic?pictureTag(c.pic):'<span class="initials">'+escapeTV(c.name.split(' ').map(n=>n[0]).slice(0,2).join(''))+'</span>')+
     '<b>'+escapeTV(c.name)+'</b><span>'+escapeTV(c.role)+'</span></div>').join('')+'</div>'
 }else{
   const link=m.link||m.art?.link
   const more=[m.year||m.art?.year,m.network||m.art?.network,m.duration,...m.genres,labels.length?labels.length+' episodi in catalogo':''].filter(Boolean)
   body='<div class="details"><h3>'+escapeTV(films[i][0])+'</h3><p>'+more.map(escapeTV).join(' · ')+'</p>'+
    (m.description||m.art?.plot?'<p>'+escapeTV(m.description||m.art.plot)+'</p>':'')+(m.director?'<p>'+(isShow(i)?'Creazione di ':'Regia di ')+escapeTV(m.director)+'</p>':'')+
    (m.score?'<p>TMDb · '+Number(m.score).toLocaleString('it-IT')+'/10</p>':'')+
    (link?'<a target="_blank" rel="noreferrer" href="'+escapeTV(link)+'">Scheda su TVmaze ↗</a>':'')+'</div>'
 }
 const top=story.scrollTop,focus=document.activeElement
 const selector=focus.id==='season'?'#season':focus.closest('#storyInfo')?['tab','key','save','alert'].map(a=>focus.dataset[a]!=null?'[data-'+a+'="'+CSS.escape(focus.dataset[a])+'"]':'').find(Boolean):''
 episodeObserver?.disconnect()
 $('#storyInfo').innerHTML=heroHTML(i,true,selected)+'<section class="lower">'+bar+
  (state.loading?'<p role="status" class="status">Caricamento scheda…</p>':state.failed?'<p role="status" class="status">Aggiornamento della scheda non disponibile.</p>':'')+body+'</section>'
 if(selector)story.querySelector(selector)?.focus({preventScroll:true})
 story.scrollTop=top
 if(tab==='Episodi')hydrateEpisodes(i)
}
async function movieLinks(i,requested,signal,session){
 const item=additions.get(i)
 if(sheetState?.i===i&&item.loadingTitle&&item.requestSignal===sheetState.controller.signal){
   sheetState.controller.abort()
   sheetState.controller=new AbortController()
 }
 let key=requested||seasonEpisode(i)
 let data={}
 if(!key||!item.pending){
   data=await titleData(i,signal).catch(()=>({unavailable:true}))
   signal?.throwIfAborted()
   updateInfo(i,data)
   key=requested||seasonEpisode(i)
 }
 const direct=key?(item.imported?.get(key)||[]):(item.originalLinks||files[i])
 if(session){
   item.episode=key||undefined
   $('#filmName').textContent=[films[i][0],key].filter(Boolean).join(' · ')
   session.selection.offer([...direct,...(!key?data.streams||[]:[])])
 }
 const needsLookup=id=>{
   if(key)return true
   const row=data.bySource?.get(id)||data
   return !row.blocked&&!row.missing&&!row.http&&(!row.streams?.length||row.embeds?.length)
 }
 const lookups=new Set()
 const add=(id,episode='')=>{
   const path=service+'/media?id='+encodeURIComponent(id)+'&player=40&variant=auto&expand=1'
     +(id===item.playId?'&fallback=1':'')
   lookups.add(path+(episode?'&key='+encodeURIComponent(episode):''))
 }
 if(item.pending&&!item.grouped){
   for(const id of [item.playId,...item.alternateIDs||[]])if(needsLookup(id))add(id,key)
 }
 for(const id of item.importedIDs?.get(key)||[])add(id)
 const queue=[...lookups]
 const responses=[]
 const worker=async()=>{
   while(queue.length&&!signal?.aborted){
     const url=queue.shift()
     const result=await requestJSON(url,28000,signal,'POST').catch(()=>({unavailable:true}))
     responses.push(result)
     if(session&&session===playSession&&!signal?.aborted){
       session.selection.offer(result.streams||[])
     }
   }
 }
 const queueSize=queue.length
 await Promise.all(Array.from({length:Math.min(4,queueSize)},worker))
 const result=responses.find(r=>r.streams?.length)||responses.find(r=>r.playbackStatus==='preview')||responses.find(r=>r.externalPlayer)||responses[0]||data
 const {videoURL,embeddedFilm,matchedVix}=await import('./players.mjs?v=studio40')
 if(session){
   const eligible=responses.filter(r=>key?r.episode===key:!r.episode&&!item.series)
   session.inline=eligible.map(r=>embeddedFilm(r.inline)).find(Boolean)
   session.sameTab=eligible.map(r=>matchedVix(r.sameTab,key)).find(Boolean)
   session.noEpisode=item.series&&!key&&!data.unavailable
   session.denied=responses.some(r=>r.blocked)
 }
 const backup=!key?data.streams||[]:[]
 const urls=[...new Set([...direct,...responses.flatMap(r=>r.streams||[]),...backup].map(videoURL).filter(Boolean))]
 return {urls,key,result}
}
