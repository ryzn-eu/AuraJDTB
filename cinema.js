const $=q=>document.querySelector(q)
let v=$('#detail video')
const detail=$('#detail'),catalog=$('#catalog'),control=$('#control');
const films=[],files=[]
const profileKey='auraTV:'+window.auraSession.auth.app.options.projectId+':'+window.auraSession.user.uid+':'
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(profileKey+k))??d}catch{return d}};
const write=(k,x)=>{try{localStorage.setItem(profileKey+k,JSON.stringify(x))}catch{}};
const paths={
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', close:'M6 6l12 12M18 6L6 18',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  cast:'M3 8V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6M3 11a9 9 0 0 1 9 9M3 15a5 5 0 0 1 5 5M3 19h1v1H3z',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20a8 6 0 0 1 16 0',
  play:'M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.1',
  back:'M20 12H4M11 5l-7 7 7 7', full:'M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5',
  pip:'M9 20H3V4h18v5M12 12h10v8H12Z', refresh:'M20 10a8.3 8.3 0 1 0-.5 6M20 4v6h-6',
  plus:'M4 12h16M12 4v16', check:'M4 12l5 5L20 6',
  pad:'M8 6h8c4 0 5 5 6 11 0 4-4 3-7-1H9c-3 4-7 5-7 1C3 11 4 6 8 6ZM6 11h4m-2-2v4m7-2v.1m3-2v.1',
  star:'M12 1c1.5 8 3 9.5 11 11-8 1.5-9.5 3-11 11C10.5 15 9 13.5 1 12 9 10.5 10.5 9 12 1Z',
  tv:'M2 5h20v13H2ZM8 21h8', snow:'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M3 14l4 1-1 4M21 10l-4-1 1-4'
}
Object.assign(paths,{play:'M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z',search:'M20 20l-5-5 M17.5 10A7.5 7.5 0 1 1 2.5 10a7.5 7.5 0 0 1 15 0',cast:'M3 8V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6M3 11a9 9 0 0 1 9 9M3 15a5 5 0 0 1 5 5M3 19h1v1H3z',plus:'M12 4v16M4 12h16',check:'M3 12l6 6L21 6',info:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 16v-5M12 7.6v.1',arrow:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',back:'M20 12H4m7-7-7 7 7 7',star:'M12 2l3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z',trend:'M2 18l7-7 4 4 9-10m-7 0h7v7',clock:'M12 6v6l4 2 M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',bookmark:'M6 3h12v18l-6-4-6 4z',home:'M3 10l9-8 9 8v11h-7v-7h-4v7H3z',tv:'M3 5h18v13H3zM8 21h8',box:'M2 4h20v16H2ZM6 4v16M18 4v16M2 9h4M2 15h4M18 9h4M18 15h4',spark:'M10 4c0 6-2 8-8 8 6 0 8 2 8 8 0-6 2-8 8-8-6 0-8-2-8-8Zm9-3v6m-3-3h6',bell:'M18 10a6 6 0 0 0-12 0c0 4-2 5-2 7h16c0-2-2-3-2-7 M10 20q2 3 4 0M12 2v2'})
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','star'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[n]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon))
let fav=read('favorites',[]),historyTV=read('history',{}),view=location.search==='?film'?'Cinema':location.search==='?serie'?'Serie TV':location.search==='?radio'?'Radio':location.search==='?tv'?'TV':'Home',playing=-1,slide=0,maxItems=24
const query=$('#query'),hero=$('#hero'),story=$('#story'),liveBox=$('#live')
const feature=[-1],values=[]
let category=''
const isRadio=i=>films[i]?.[3]==='Radio'
const isTV=i=>films[i]?.[3]==='TV'
const art=cover
const favorite=i=>'<button class="save" data-save="'+i+'">'+icon(fav.includes(filmKey(i))?'check':'plus')+'La mia lista</button>'
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let liveState='pending'
function paintLive(){
 const dot=$('.live-dot')
 if(dot)dot.title=liveState==='off'?'Fuori onda':'Horizon Live'
}

const alerts=read('alerts',{})
let noticeTimer,collections=[],collectionKeys=[]
function notice(message){
 const box=$('.toast')
 ;(story.open?story:document.body).append(box)
 box.textContent=message
 box.classList.remove('none')
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>box.classList.add('none'),3200)
}
function featureView(){hero.innerHTML=heroHTML(feature[slide])}
function rotate(n){
 slide=(n+feature.length)%feature.length
 render()
}
let guide={},guideUpdated=0
function onAir(i){
 const slots=guide[films[i]?.[0]]
 if(!Array.isArray(slots))return
 const now=Date.now()
 const current=slots.filter(p=>p.begin<=now&&now<p.end)
 return current.find(p=>p.image)||current[0]
}
async function refreshGuide(){
 if(document.hidden)return
 if(Date.now()-guideUpdated>1800000){
   try{
     const r=await requestService(service+'/guide',{credentials:'omit',signal:AbortSignal.timeout(18000)})
     if(r.ok){guide=await r.json();guideUpdated=Date.now()}
   }catch{}
 }
 for(const tile of document.querySelectorAll('.tvTile,.radioTile')){
   const i=Number(tile.dataset.film)
   const slot=onAir(i)
   if(tile.dataset.program!==String(slot?.begin||'')){
     const active=document.activeElement===tile
     const next=document.createElement('template')
     next.innerHTML=stationTile(i)
     const button=next.content.firstElementChild
     tile.replaceWith(button)
     if(active)button.focus({preventScroll:true})
   }
 }
}
function stationTile(i){
 const slot=onAir(i),title=escapeTV(films[i][0])
 const picture=slot?.image?'<img class="programme" referrerpolicy="no-referrer" alt="" loading="lazy" src="'+escapeTV(slot.image)+'">':''
 return '<button class="tile '+(isTV(i)?'tvTile':'radioTile')+'" data-film="'+i+'" data-program="'+(slot?.begin||'')+'"><span class="art">'+picture+art(i)+'<span class="playmark">'+icon('play')+'</span><span class="caption"><strong>'+title+'</strong><small>'+(slot?'<i></i>'+escapeTV(slot.title):escapeTV(films[i][4]))+'</small></span></span></button>'
}
function placeholder(i){
 return '<span aria-hidden="true" class="missing" style="--h:'+Number(additions.get(i).hue)+'">'+escapeTV(films[i][0])+'</span>'
}
function portrait(i){
 const item=additions.get(i)
 return placeholder(i)+pictureTag(item.poster||item.art?.portrait,'',item.fallback||item.art?.portrait)+
   (alerts[filmKey(i)]?.unread?'<span class="newflag">Novità</span>':'')
}
function tile(i){
 if(isTV(i)||isRadio(i))return stationTile(i)
 return '<button class="tile" data-film="'+i+'"><span class="poster">'+portrait(i)+(additions.get(i).comingSoon?'<span class="soon-badge">Coming Soon</span>':'')+'</span><strong>'+escapeTV(films[i][0])+'</strong></button>'
}
function keep(i){
 const item=additions.get(i),h=historyTV[filmKey(i)]
 if(!h)return tile(i)
 const remaining=Math.ceil((h.t/h.p-h.t)/60)
 const time=[h.episode,Number.isFinite(remaining)&&remaining>0?remaining+' min rimasti':''].filter(Boolean).join(' · ')
 return '<button class="card tile" data-start="'+i+'" data-key="'+escapeTV(h.episode)+'">'+pictureTag(item.wide||item.backdrop||item.poster,'',item.poster)+
  '<span class="cap"><span class="bubble">'+icon('play')+'</span><span><strong>'+escapeTV(films[i][0])+'</strong><small>'+escapeTV(time)+'</small></span></span><span class="bar"><i style="width:'+Math.min(100,h.p*100)+'%"></i></span></button>'
}
function upcomingShelf(){
 const items=upcomingIDs.slice(0,10)
 if(!items.length)return ''
 const cards=items.map(i=>'<button type="button" class="tile poster" data-film="'+i+'" aria-label="'+escapeTV(films[i][0])+' · Coming Soon">'+portrait(i)+'<span class="soon-badge">Coming Soon</span></button>').join('')
 const arrows=[-1,1].map(n=>'<button class="rank-arrow" data-step="'+n+'" aria-label="'+(n<0?'Titoli precedenti':'Titoli successivi')+'">'+icon(n<0?'left':'right')+'</button>').join('')
 return '<section class="rail trending-row upcoming"><div class="head"><h2>Coming Soon</h2>'+(items.length>6?arrows:'')+'</div><div class="row posters" tabindex="0">'+cards+'</div></section>'
}
function shelves(){
 collections=[]
 const all=values.filter(i=>homeAvailable(i))
 const key=i=>fold(films[i][0]).replace(/[^a-z0-9]/g,'')||filmKey(i)
 const seen=new Set(),artwork=new Set()
 const artKey=i=>{
   const m=additions.get(i)
   const src=m.fallback||m.poster||''
   return src.split('?')[0].split('/').pop()
 }
 const free=i=>!seen.has(key(i))&&(!artKey(i)||!artwork.has(artKey(i)))
 const reserve=i=>{seen.add(key(i));if(artKey(i))artwork.add(artKey(i))}
 if(feature[slide]>=0)reserve(feature[slide])
 const take=(name,ids,kind='',max=6)=>{
   const list=[]
   for(const i of ids){
     if(i==null||!free(i))continue
     reserve(i)
     list.push(i)
     if(list.length===max)break
   }
   if(!list.length)return ''
   if(kind==='rank')ids=list
   if(kind==='festive'&&ids.length===1){
     const i=list[0]
     return '<section class="rail holiday-row"><div class="season-pick"><button class="tile" data-film="'+i+'"><span class="poster">'+portrait(i)+'</span><span><small>'+icon('spark')+' Natale su Aura TV</small><strong>'+escapeTV(films[i][0])+'</strong></span></button><button class="btn hot" data-start="'+i+'" aria-label="Riproduci '+escapeTV(films[i][0])+'">'+icon('play')+'<span>Riproduci</span></button></div></section>'
   }
   const group=collections.push({name,kind,keys:ids.map(filmKey)})-1
   const iconName={resume:'clock',rank:'trend',rated:'star',festive:'spark'}[kind]
   const cards=list.slice(0,max).map((i,n)=>kind==='resume'?keep(i):
    '<button class="tile poster" data-film="'+i+'" aria-label="'+escapeTV(films[i][0])+'">'+portrait(i)+
     (kind==='rank'||kind==='rated'?'<span class="rank"><sup>#</sup>'+(n+1)+'</span>':'')+'</button>').join('')
   const arrows=kind==='rank'&&list.length>6?'<button class="rank-arrow" data-step="-1" aria-label="Film precedenti">'+icon('left')+'</button><button class="rank-arrow" data-step="1" aria-label="Film successivi">'+icon('right')+'</button>':''
   return '<section class="rail'+(kind==='festive'?' holiday-row':kind==='rank'?' trending-row':'')+'"><div class="head"><h2>'+(iconName?icon(iconName):'')+escapeTV(name)+'</h2>'+arrows+'<button data-collection="'+group+'">Vedi tutti '+icon('arrow')+'</button></div><div class="row '+(kind==='resume'?'':'posters')+'">'+cards+'</div></section>'
 }
 const resume=all.filter(i=>homeAvailable(i,true)).sort((a,b)=>historyTV[filmKey(b)].date-historyTV[filmKey(a)].date)
 let html=take('Continua a guardare',resume,'resume',4)
 const movies=all.filter(i=>!isShow(i))
 let holidayRow=''
 if(window.auraSession?.festive){
   const holiday=movies.filter(i=>readyFilm(i)&&/\b(?:natale|christmas|natalizi[aoei]|capodanno|grinch|santa clause?|elf|elfo|schiaccianoci|polar express|befana|uno rosso|sotto il vischio|la famiglia claus)\b/i.test(films[i][0]))
     .sort((a,b)=>Number(!!additions.get(b).poster)-Number(!!additions.get(a).poster))
   holidayRow=take('Natale su Aura TV',holiday,'festive')
 }
 const popular=rankedFilms().filter(free)
 const arrivals=movies.filter(i=>providerLink(additions.get(i)))
   .sort((a,b)=>additions.get(a).providerSource.position-additions.get(b).providerSource.position)
 const fresh=movies.filter(i=>readyFilm(i)&&additions.get(i).archivePost)
 if(popular.length)html+=take('In tendenza',popular,'rank',20)
 html+=take('Gratis su Rakuten TV',arrivals,'rakuten')
 html+=holidayRow
 html+=take('Ultimi arrivi',fresh.length?fresh.slice(0,120):all)
 html+=take('Serie TV',all.filter(isShow))
 const rated=movies.filter(i=>additions.get(i).score).sort((a,b)=>additions.get(b).score-additions.get(a).score)
 if(rated.length)html+=take('I più votati su TMDb',rated.slice(0,100),'rated')
 const byYear=movies.filter(i=>additions.get(i).poster&&Number(films[i][1])>0)
 for(const [name,start,end] of [['Cinema degli anni 2020',2020,2029],['Il meglio degli anni 2010',2010,2019],['Gli anni 2000',2000,2009],['Cult anni 90',1990,1999],['Cinema anni 80',1980,1989],['Classici prima del 1980',1880,1979]]){
   const picks=byYear.filter(i=>+films[i][1]>=start&&+films[i][1]<=end)
     .sort((a,b)=>(additions.get(b).score||0)-(additions.get(a).score||0))
   if(picks.length>=6)html+=take(name,picks.slice(0,120))
 }
 const groups=new Map()
 for(const i of movies)for(const genre of additions.get(i).genres){
   if(!groups.has(genre))groups.set(genre,[])
   groups.get(genre).push(i)
 }
 const ordered=[...groups].filter(([,ids])=>ids.length>=3).sort((a,b)=>b[1].length-a[1].length)
 for(const [name,ids] of ordered)html+=take(name,ids)
 html+=take('Da scoprire',all.filter(free))
 return html
}
function render(){
 const q=fold(query.value),home=view==='Home'
 const hasMovies=values.some(i=>films[i][3]==='Film'&&!isShow(i))
 document.querySelectorAll('[data-nav="Film"]').forEach(b=>b.hidden=!hasMovies)
 document.querySelectorAll('nav button,.mobnav button').forEach(b=>{
   const selected=b.dataset.nav===view
   b.classList.toggle('active',selected)
   if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 })
 hero.hidden=!home
 document.body.dataset.section=view
 $('#browser').className=home?'shelves':'page'
 $('#auraRadio').hidden=view!=='Radio'||!!q||!!category
 $('#filters').hidden=home
 if(home){
   if(feature.some(i=>i>=0&&!homeAvailable(i)))selectFeatures()
   featureView()
   const offset=catalog.querySelector('.trending-row:not(.upcoming) .row')?.scrollLeft
   catalog.innerHTML=shelves()
   const row=catalog.querySelector('.trending-row:not(.upcoming) .row')
   if(row&&offset)row.scrollLeft=offset
   return
 }
 hero.replaceChildren()
 const group=view==='Raccolta'
 const name=group?collectionKeys.name:({TV:'Canali TV',Film:'Film',Avvisi:'I miei avvisi'})[view]||view
 $('#pageHeading').textContent=name
 const position=group?new Map(collectionKeys.keys.map((id,n)=>[id,n])):null
 const data=(view==='La mia lista'?[...values,...upcomingIDs]:values).filter(i=>{
   const item=additions.get(i)
   if(item.child)return false
   if(group)return position.has(filmKey(i))&&homeAvailable(i,collectionKeys.kind==='resume')
   if(view==='Cerca')return true
   if(view==='La mia lista')return fav.includes(filmKey(i))
   if(view==='Avvisi')return !!alerts[filmKey(i)]
   if(view==='Cinema')return films[i][3]==='Film'
   if(view==='Serie TV')return !item.station&&isShow(i)
   if(view==='Film')return films[i][3]==='Film'&&!isShow(i)
   return films[i][3]===view
 })
 const genres=i=>additions.get(i).genres
 const categories=[...new Set(data.flatMap(genres).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'it'))
 if(!categories.includes(category))category=''
 $('#categories').innerHTML=categories.length>1&&!group&&view!=='Cerca'?['',...categories].map(n=>'<button class="'+(category===n?'active':'')+'" data-filter="'+escapeTV(n)+'">'+escapeTV(n||'Tutti')+'</button>').join(''):''
 const ids=data.filter(i=>(!category||genres(i).includes(category))&&(!q||fold([...films[i],...genres(i),additions.get(i).cast].join(' ')).includes(q)))
 if(group)ids.sort((a,b)=>position.get(filmKey(a))-position.get(filmKey(b)))
 if(group||view==='Film'||q)$('#pageHeading').textContent=name+' · '+ids.length.toLocaleString('it-IT')
 if(view==='La mia lista')ids.sort((a,b)=>fav.indexOf(filmKey(a))-fav.indexOf(filmKey(b)))
 const empty=q?'Nessun risultato.':view==='La mia lista'?'La tua lista è vuota.':view==='Avvisi'?'Usa la campanella di una serie per vedere qui i nuovi episodi.':view==='Film'?'Nessun film in catalogo.':'Nessun contenuto disponibile.'
 const card=group&&collectionKeys.kind==='resume'?keep:tile
 catalog.innerHTML=ids.length?'<div class="grid">'+ids.slice(0,maxItems).map(card).join('')+'</div>'+(ids.length>maxItems?'<button class="btn" id="moreFilms">Mostra altri</button>':''):
  '<div class="empty"><p class="soft">'+empty+'</p><button class="btn" data-nav="Home">Torna alla Home</button></div>'
 if(view==='Film'&&!category&&!q)catalog.insertAdjacentHTML('beforeend',upcomingShelf())
}
function navigate(name){
 for(const dialog of document.querySelectorAll('dialog[open]'))hide(dialog)
 view=name;query.value='';category='';maxItems=24;slide=0;render();window.scrollTo(0,0)
 if(name==='Cerca')query.focus()
}
function show(dialog){
 if(dialog.open)return
 if(dialog.showModal)dialog.showModal()
 else {dialog.setAttribute('open','');dialog.open=true;dialog.querySelector('button').focus()}
 dialog.scrollTop=0
}
function hide(dialog){
 if(!dialog||!dialog.open)return
 if(dialog.close)dialog.close()
 else {dialog.removeAttribute('open');dialog.open=false;dialog.dispatchEvent(new Event('close'))}
}
let playbackTicket=0,playbackController,playSession
function playbackError(message){
 const item=additions.get(playing)
 if(item?.ready){
   item.failedKeys??=new Set()
   item.failedKeys.add(item.episode||'')
   selectFeatures()
 }
 revealControls()
 stopVideo()
 v.pause()
 v.removeAttribute('src')
 v.load()
 v.hidden=true
 $('#pip').hidden=true
 $('#status').textContent=message+' '
 const b=document.createElement('button')
 b.textContent='Riprova'
 b.className='btn hot'
 const id=playing
 if(providerLink(additions.get(id))){
   const alt=document.createElement('button')
   alt.className='btn hot'
   alt.dataset.provider=id
   alt.textContent='Prova altra fonte'
   $('#status').append(alt)
 }
 b.onclick=()=>{
   if(additions.get(id))additions.get(id).request=null
   openFilm(id,additions.get(id)?.episode)
 }
 $('#status').append(b)

}
function restoreTime(i){
 const progress=historyTV[filmKey(i)]
 const seek=()=>{
   if(playing===i&&progress&&progress.episode===additions.get(i)?.episode&&Number.isFinite(v.duration)&&progress.t<v.duration-3)v.currentTime=progress.t
 }
 if(v.readyState)seek()
 else v.onloadedmetadata=seek
}
const stage=$('#movieStage')
let idleBar
function revealControls(){
 clearTimeout(idleBar)
 stage.classList.remove('quiet')
 if(detail.classList.contains('movie')&&!v.paused&&!v.ended){
   idleBar=setTimeout(()=>{if(!v.paused)stage.classList.add('quiet')},2800)
 }
}
for(const event of ['pointermove','pointerdown','keydown','focusin'])stage.addEventListener(event,revealControls)
function enterCinema(){
 detail.classList.add('movie','large')
 detail.scrollTop=0
 revealControls()
 // A modal dialog itself cannot enter the Fullscreen API. Its child can.
 if(!document.fullscreenElement&&stage.requestFullscreen&&navigator.userActivation?.isActive!==false){
   stage.requestFullscreen().catch(()=>{}) // Full viewport remains available on mobile.
 }
}
stage.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement)detail.classList.remove('large')
})
window.addEventListener('pageshow',e=>{
 if(e.persisted&&detail.open&&detail.classList.contains('movie'))hide(detail)
})
let launchTicket=0
async function openFilm(i,key,external=false){
 const item=additions.get(i)
 if(!item||item.comingSoon)return
 const launch=++launchTicket
 external=external||!!(providerLink(item)&&!readyFilm(i)&&!item.archiveResult?.inline)
 const url=external&&providerLink(item)
 if(external&&!url)return notice('Disponibilità da verificare.')
 // Native hosts own playback. Browser helpers only assist with external return.
 if(!item.station&&(external||window.AuraTvNative)){
   const fromSheet=story.open,fromView=view
   const current=()=>launch===launchTicket&&item===additions.get(i)&&fromView===view&&
     fromSheet===story.open&&(!fromSheet||sheetState?.i===i)
   try{
     const {preparePlayback}=await import('./playback-host.mjs?v=48')
     if(!current())return
     const host=await preparePlayback(item,url,current)
     if(!host||!current())return
     if(external&&host.open){
       if(providerLink(item)!==url)return notice('Disponibilità da verificare.')
       await host.open()
       return
     }
   }catch{if(current())notice('Impossibile verificare il player. Riprova.');return}
 }
 if(external)return openProvider(item)
 playbackController?.abort()
 playbackController=new AbortController()
 const session=playSession={signal:playbackController.signal,failures:[]}
 const ticket=++playbackTicket
 stopVideo()
 playing=i
 const [title,year,director,cat,genre]=films[i]
 const episode=key||seasonEpisode(i)
 $('#filmName').textContent=[title,episode].filter(Boolean).join(' · ')
 detail.classList.toggle('audio',isRadio(i))
 $('#radioArt').hidden=!isRadio(i)
 $('#radioArt').textContent=isRadio(i)?title:''
 if(isRadio(i)&&item.logo)$('#radioArt').innerHTML=art(i)
 detail.setAttribute('aria-label',cat)
 $('#info').innerHTML='<div><p>'+[year,genre,director,item.station?onAir(i)?.title:''].filter(Boolean).map(escapeTV).join(' · ')+'</p></div>'+favorite(i)
 $('#status').textContent='Caricamento…'
 $('#pip').hidden=isRadio(i)||!document.pictureInPictureEnabled
 v.hidden=false
 show(detail)
 if(item.station)return startVideo(i)
 enterCinema()
 try{
   const {selection}=await playerModule()
   if(session.signal.aborted)return
   session.selection=selection(session.signal,{valid:seconds=>validDuration(i,seconds),
     expectedAudio:!!item.audioLanguage||item.series||item.pending,
     report:attempt=>{if(attempt.state!=='playing')session.failures.push(attempt.state)}})
   const playback=firstVideo(i,session)
   const {urls,key:actual,result}=await movieLinks(i,episode,session.signal,session)
   if(ticket!==playbackTicket||!detail.open)return
   item.episode=actual||undefined
   $('#filmName').textContent=[title,actual].filter(Boolean).join(' · ')
   session.maintenance=!urls.length&&result.maintenance
   session.selection.offer(urls)
   session.selection.finish()
   await playback
 }catch{if(ticket===playbackTicket&&detail.open){playbackController.abort();playbackError('Impossibile caricare il video.')}}
}
const played=new Set()
function bindVideo(){
 const video=v
 video.addEventListener('pause',()=>{if(video===v)revealControls()})
 video.addEventListener('playing',()=>{
   if(video===v)revealControls()
   const id=additions.get(playing)?.playId
   if(video!==v||!id||!validDuration(playing,video.duration)||isTV(playing)||isRadio(playing)||!video.videoWidth)return
   const item=additions.get(playing)
   if(item.failedKeys?.delete(item.episode||''))selectFeatures()
   if(played.has(id))return
   played.add(id)
   requestService(service+'/play?id='+encodeURIComponent(id),{method:'POST',credentials:'omit',keepalive:true}).catch(()=>played.delete(id))
 })
 video.ontimeupdate=()=>{
   if(video!==v||playing<0||v.hidden||!validDuration(playing,v.duration)||isTV(playing)||isRadio(playing)||v.currentTime<=3||!v.duration||!Number.isFinite(v.duration)||v.ended)return
   historyTV[filmKey(playing)]={episode:additions.get(playing)?.episode,t:v.currentTime,p:v.currentTime/v.duration,date:Date.now()}
   write('history',historyTV)
 }
 video.onended=()=>{
   if(video!==v||playing<0||!validDuration(playing,video.duration))return
   delete historyTV[filmKey(playing)]
   write('history',historyTV)

 }
}
bindVideo()
story.onclose=()=>{
 if(story.open)return
 clearFilmReturn()
 const target=sheetState?.i
 cleanupStory()
 render()
 if(view!=='Cerca'||document.activeElement!==query)$('#spot [data-film="'+target+'"], #catalog [data-film="'+target+'"]')?.focus({preventScroll:true})
}
detail.onclose=()=>{
 playSession=null
 clearTimeout(idleBar)
 stage.classList.remove('quiet')
 detail.classList.remove('movie')
 if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{})
 playbackTicket++
 playbackController?.abort()
 const id=playing
 playing=-1
 stopVideo()
 v.onloadedmetadata=null
 v.pause();v.removeAttribute('src');v.load()
 v.hidden=false
 detail.classList.remove('large')
 const restore=document.activeElement
 if(story.open)paintStory()
 else render()
 if(!restore?.isConnected&&!story.open)$('#catalog [data-film="'+id+'"]')?.focus({preventScroll:true})
}
window.addEventListener('aura:season-end',()=>{
 if(view==='Raccolta'&&collectionKeys.kind==='festive'){
   view='Home';category='';query.value='';maxItems=24
 }
 if(view==='Home')render()
})
query.oninput=()=>{maxItems=24;render()}
function showControl(){
 hide($('#help'));show(control)
 if(!window.firebase)$('#state').textContent='Accesso Google non disponibile. Riprova tra poco.'
}
$('#connect').onclick=$('#account').onclick=showControl
$('#find').onclick=()=>{navigate('Cerca');query.focus()}
$('#pip').onclick=async()=>{
 try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await v.requestPictureInPicture()}
 catch{$('#status').textContent='Picture in Picture non disponibile per questo video.'}
}
async function expand(box){
 if(!box)return
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else if(box===detail&&box.classList.contains('movie')){
    if(box.classList.contains('large'))box.classList.remove('large')
    else enterCinema()
  }
  else if(box===detail&&v.webkitEnterFullscreen&&!box.requestFullscreen)v.webkitEnterFullscreen()
  else if(!box.classList.contains('large')&&box.requestFullscreen)await box.requestFullscreen()
  else box.classList.toggle('large')
 }catch{box.classList.toggle('large')}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(b.classList.contains('close'))hide(b.closest('dialog'))
 if(d.live!=null)hide($('#channels'))
 if(d.step){
   const row=b.closest('.trending-row').querySelector('.row')
   row.scrollBy({left:Number(d.step)*row.clientWidth,behavior:reduceMotion.matches?'instant':'smooth'})
 }
 if(d.collection!=null){collectionKeys=collections[Number(d.collection)];navigate('Raccolta')}
 if(d.tab&&sheetState){sheetState.tab=d.tab;paintStory()}
 if(d.show)d.show==='control'?showControl():show($('#'+d.show))
 if(b.id==='moreFilms'){maxItems+=24;render();focusTV(document.querySelectorAll('.tile')[maxItems-24])}
 if(d.filter!=null){category=d.filter;maxItems=24;render();[...document.querySelectorAll('[data-filter]')].find(x=>x.dataset.filter===category)?.focus({preventScroll:true})}
 if(d.nav){navigate(d.nav);if(!b.isConnected)$('#catalog button.tile')?.focus({preventScroll:true})}
 if(d.film!=null){
   const i=Number(d.film)
   if(isTV(i)||isRadio(i))openFilm(i)
   else showStory(i)
 }
 if(d.provider!=null)return openFilm(Number(d.provider),undefined,true)
 if(d.start!=null)openFilm(Number(d.start),d.key)
 if(d.slide!=null){rotate(Number(d.slide));$('#dots [aria-pressed=true]')?.focus({preventScroll:true})}
 if(d.full!=null)expand(b.closest('dialog'))
 if(d.save!=null||d.alert!=null){
   const i=Number(d.save??d.alert),key=filmKey(i),isAlert=d.alert!=null
   if(isAlert){
     if(alerts[key])delete alerts[key]
     else alerts[key]=rememberAlert(i)
     checkAlerts()
     notice(alerts[key]?'Vedrai i nuovi episodi in Avvisi su questo dispositivo.':'Avviso rimosso')
   }else{
     fav=fav.includes(key)?fav.filter(n=>n!==key):[key,...fav]
     write('favorites',fav)
     notice(fav.includes(key)?'Aggiunto alla mia lista':'Rimosso dalla lista')
   }
   const field=isAlert?'alert':'save'
   for(const el of document.querySelectorAll('[data-'+field+'="'+i+'"]')){
     if(el.closest('#detail'))el.innerHTML=icon(fav.includes(key)?'check':'plus')+'La mia lista'
     else{
       const active=document.activeElement===el,root=el.closest('#story')||document
       el.outerHTML=saveButton(i,isAlert)
       if(active)root.querySelector('[data-'+field+'="'+i+'"]')?.focus({preventScroll:true})
     }
   }
   if(view==='La mia lista'||view==='Avvisi')render()
 }
})
story.addEventListener('change',e=>{
 if(e.target.id!=='season'||!sheetState)return
 sheetState.season=Number(e.target.value)
 paintStory()
})
render()
syncFilms()
refreshGuide()
setInterval(refreshGuide,60000)
window.addEventListener('focus',syncFilms)
setInterval(()=>{if(!document.hidden)syncFilms()},900000)
