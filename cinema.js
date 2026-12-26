const $=q=>document.querySelector(q)
let v=$('#detail video')
const detail=$('#detail'),catalog=$('#catalog'),control=$('#control');
const films=[],files=[]
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('auraTV:'+k))??d}catch{return d}};
const write=(k,x)=>{try{localStorage.setItem('auraTV:'+k,JSON.stringify(x))}catch{}};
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
     const r=await fetch('https://aura-tv-cms.dev-ryzn.workers.dev/guide',{credentials:'omit',signal:AbortSignal.timeout(18000)})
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
 return '<button class="tile" data-film="'+i+'"><span class="poster">'+portrait(i)+'</span><strong>'+escapeTV(films[i][0])+'</strong></button>'
}
function keep(i){
 const item=additions.get(i),h=historyTV[filmKey(i)]
 if(!h)return tile(i)
 const remaining=Math.ceil((h.t/h.p-h.t)/60)
 const time=[h.episode,Number.isFinite(remaining)&&remaining>0?remaining+' min rimasti':''].filter(Boolean).join(' · ')
 return '<button class="card tile" data-start="'+i+'" data-key="'+escapeTV(h.episode)+'">'+pictureTag(item.wide||item.backdrop||item.poster,'',item.poster)+
  '<span class="cap"><span class="bubble">'+icon('play')+'</span><span><strong>'+escapeTV(films[i][0])+'</strong><small>'+escapeTV(time)+'</small></span></span><span class="bar"><i style="width:'+Math.min(100,h.p*100)+'%"></i></span></button>'
}
function shelves(){
 collections=[]
 const all=values.filter(i=>films[i][3]==='Film'&&!additions.get(i).child)
 const key=i=>fold(films[i][0]).replace(/[^a-z0-9]/g,'')||filmKey(i)
 const seen=new Set(feature[slide]>=0?[key(feature[slide])]:[])
 const free=i=>!seen.has(key(i))
 const take=(name,ids,kind='',max=6)=>{
   const list=ids.filter(i=>i!=null&&free(i)&&seen.add(key(i)))
   if(!list.length)return ''
   const group=collections.push({name,kind,keys:list.map(filmKey)})-1
   const iconName={resume:'clock',rank:'trend',rated:'star'}[kind]
   const cards=list.slice(0,max).map((i,n)=>kind==='resume'?keep(i):
    '<button class="tile poster" data-film="'+i+'" aria-label="'+escapeTV(films[i][0])+'">'+portrait(i)+
     (kind==='rank'||kind==='rated'?'<span class="rank"><sup>#</sup>'+(n+1)+'</span>':'')+'</button>').join('')
   return '<section class="rail"><div class="head"><h2>'+(iconName?icon(iconName):'')+escapeTV(name)+'</h2><button data-collection="'+group+'">Vedi tutti '+icon('arrow')+'</button></div><div class="row '+(kind==='resume'?'':'posters')+'">'+cards+'</div></section>'
 }
 const resume=all.filter(i=>historyTV[filmKey(i)]).sort((a,b)=>historyTV[filmKey(b)].date-historyTV[filmKey(a)].date)
 let html=take('Continua a guardare',resume,'resume',4)
 const popular=rankedFilms().filter(i=>all.includes(i)&&free(i))
 const rating=i=>Number(additions.get(i).rating)
 const rated=all.filter(i=>free(i)&&rating(i)).sort((a,b)=>rating(b)-rating(a))
 if(popular.length)html+=take('In tendenza',popular,'rank')
 else if(rated.length)html+=take('I più votati su TVmaze',rated.slice(0,10),'rated')
 html+=take('Ultimi arrivi',all.filter(free).slice(0,12))
 const remaining=all.filter(free)
 const groups=new Map()
 for(const i of remaining)for(const genre of additions.get(i).genres){
   if(!groups.has(genre))groups.set(genre,[])
   groups.get(genre).push(i)
 }
 // Distribute overlapping genres, keeping an entry in one collection only.
 const ordered=[...groups].filter(([,ids])=>ids.length>=3).sort((a,b)=>a[1].length-b[1].length)
 for(const [name,ids] of ordered){
   const pool=ids.filter(free)
   if(pool.length>=3)html+=take(name,pool.slice(0,9))
 }
 html+=take('Da scoprire',remaining.filter(free))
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
   featureView()
   catalog.innerHTML=shelves()
   return
 }
 hero.replaceChildren()
 const group=view==='Raccolta'
 const name=group?collectionKeys.name:({TV:'Canali TV',Film:'Film',Avvisi:'I miei avvisi'})[view]||view
 $('#pageHeading').textContent=name
 const data=values.filter(i=>{
   const item=additions.get(i)
   if(item.child)return false
   if(group)return collectionKeys.keys.includes(filmKey(i))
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
 if(group)ids.sort((a,b)=>collectionKeys.keys.indexOf(filmKey(a))-collectionKeys.keys.indexOf(filmKey(b)))
 if(view==='La mia lista')ids.sort((a,b)=>fav.indexOf(filmKey(a))-fav.indexOf(filmKey(b)))
 const empty=q?'Nessun risultato.':view==='La mia lista'?'La tua lista è vuota.':view==='Avvisi'?'Usa la campanella di una serie per vedere qui i nuovi episodi.':view==='Film'?'Nessun film in catalogo.':'Nessun contenuto disponibile.'
 const card=group&&collectionKeys.kind==='resume'?keep:tile
 catalog.innerHTML=ids.length?'<div class="grid">'+ids.slice(0,maxItems).map(card).join('')+'</div>'+(ids.length>maxItems?'<button class="btn" id="moreFilms">Mostra altri</button>':''):
  '<div class="empty"><p class="soft">'+empty+'</p><button class="btn" data-nav="Home">Torna alla Home</button></div>'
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
 b.onclick=()=>{
   if(additions.get(id))additions.get(id).request=null
   openFilm(id,additions.get(id)?.episode)
 }
 const session=playSession
 if(session?.remaining&&detail.open&&additions.get(id)?.pending){
   const seconds=Math.min(120,10*2**session.round++)
   $('#status').append('Nuovo tentativo tra '+seconds+' s. ')
   startTimer=setTimeout(()=>{
     if(!detail.open||session!==playSession||playing!==id)return
     if(!additions.get(id).labels?.length)additions.get(id).request=null
     openFilm(id,additions.get(id).episode,session)
   },seconds*1000)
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
async function openFilm(i,key,session){
 const item=additions.get(i)
 if(!item)return
 playbackController?.abort()
 playSession=session||{blocked:new Set(),round:0,remaining:0}
 playbackController=new AbortController()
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
   const {urls,key:actual,result}=await movieLinks(i,episode,playbackController.signal,playSession)
   if(ticket!==playbackTicket||!detail.open)return
   item.episode=actual||undefined
   $('#filmName').textContent=[title,actual].filter(Boolean).join(' · ')
   if(!urls.length){
      const reason=result.maintenance?'La fonte è in manutenzione. Riprova più tardi.':
       result.playbackStatus==='preview'?'La fonte ha restituito solo una clip. '+(actual?'Episodio':'Film')+' completo non disponibile.':
       result.playbackStatus==='no-playlist'?'La fonte non ha restituito il video.':
       result.blocked&&result.missing?'Accesso negato da una fonte. Video assente su un’altra.':
       result.missing?'Video assente alla fonte.':result.blocked?'Una fonte ha negato l’accesso. Nessun altro video disponibile.':
       result.externalPlayer?'Il sito offre solo il proprio player per questo episodio.':
       result.playbackStatus==='no-provider'?'Le fonti non offrono un flusso per il player interno.':
       result.unavailable?'Le fonti non sono raggiungibili.':'Nessun flusso video disponibile per questo titolo.'
      return playbackError(reason)
   }
   item.originalLinks??=files[i]
   files[i]=urls
   if(urls.length>1||item.pending||item.importedIDs?.has(actual))return await firstVideo(i,urls)
   v.onloadedmetadata=()=>restoreTime(i)
   startVideo(i)
 }catch{if(ticket===playbackTicket&&detail.open)playbackError('Impossibile caricare il video.')}
}
const played=new Set()
function bindVideo(){
 const video=v
 video.addEventListener('pause',()=>{if(video===v)revealControls()})
 video.addEventListener('playing',()=>{
   if(video===v)revealControls()
   const id=additions.get(playing)?.playId
   if(video!==v||!id||!validDuration(playing,video.duration)||played.has(id)||isTV(playing)||isRadio(playing)||!video.videoWidth)return
   played.add(id)
   fetch(service+'/play?id='+encodeURIComponent(id),{method:'POST',credentials:'omit',keepalive:true}).catch(()=>played.delete(id))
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
 if(d.start!=null)openFilm(Number(d.start),d.key)
 if(d.slide!=null){rotate(Number(d.slide));$('#dots [aria-pressed=true]').focus({preventScroll:true})}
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
setInterval(()=>{if(!document.hidden)syncFilms()},60000)
