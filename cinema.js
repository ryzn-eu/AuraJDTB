const $=q=>document.querySelector(q),v=$('video'),detail=$('#detail'),catalog=$('#catalog'),control=$('#control');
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
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','star'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[n]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon))
let fav=read('favorites',[]),historyTV=read('history',{}),view=location.search==='?film'?'Film':location.search==='?radio'?'Radio':location.search==='?tv'?'TV':'Home',playing=-1,slide=0,maxItems=24
const query=$('#query'),hero=$('#hero'),story=$('#story'),liveBox=$('#live')
const feature=[-1],values=[]
let category=''
const isRadio=i=>films[i]?.[3]==='Radio'
const isTV=i=>films[i]?.[3]==='TV'
const metadata=i=>[films[i][1],films[i][4],films[i][2]].filter(Boolean).map(escapeTV).join(' · ')
const art=cover
const favorite=i=>'<button class="save" data-save="'+i+'">'+icon(fav.includes(filmKey(i))?'check':'plus')+'La mia lista</button>'
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let liveState='pending'
function paintLive(){
 const dot=$('.live-dot')
 if(dot)dot.title=liveState==='off'?'Fuori onda':'Horizon Live'
}
function festive(date=new Date()){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
 return day>='2026-12-01'&&day<='2027-01-07'
}
function featureView(){
 const i=feature[slide],empty=i<0,holiday=festive()
 document.body.classList.toggle('holiday',holiday)
 hero.classList.toggle('film',!empty)
 hero.classList.toggle('solo',empty)
 $('#backdrop').innerHTML=!empty&&!holiday&&additions.get(i).poster?art(i):''
 $('.slides').hidden=feature.length===1
 const label=empty?'Aura TV':rankedFilms().includes(i)?'In tendenza':'Cinema'
 const title=empty?(holiday?'Buone <em>feste</em>':'Aura <em>Cinema</em>'):escapeTV(films[i][0])
 const controls=empty?'<button class="primary" data-nav="Film">Esplora Cinema '+icon('right')+'</button>':
   '<button class="primary" data-film="'+i+'">'+icon('info')+'Scheda film</button>'+favorite(i)
 $('#spot').innerHTML='<div class="reveal"><div class="eyebrow">'+icon('star')+label+'</div><h1>'+title+'</h1>'+
   (empty?'':'<p>'+metadata(i)+'</p>')+'<div class="line">'+controls+'</div></div>'
 $('#dots').innerHTML=feature.map((n,k)=>'<button data-slide="'+k+'" aria-label="'+(n<0?'Cinema':escapeTV(films[n][0]))+'" aria-pressed="'+(slide===k)+'"></button>').join('')
}
setInterval(()=>{if(view==='Home'&&document.body.classList.contains('holiday')!==festive())featureView()},30000)
function rotate(n){
 if(feature.length===1)return
 slide=(n+feature.length)%feature.length
 featureView()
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
function tile(i){
 if(isTV(i)||isRadio(i))return stationTile(i)
 const [title,year,,,genre]=films[i],h=historyTV[filmKey(i)]
 return '<button class="tile'+(isRadio(i)?' radioTile':isTV(i)?' tvTile':'')+'" data-film="'+i+'"><span class="art">'+art(i)+'<span class="playmark">'+icon(additions.get(i)?.pending?'info':'play')+'</span><span class="caption"><strong>'+escapeTV(title)+'</strong><small>'+(year?escapeTV(year)+'<i></i>':'')+escapeTV(genre)+'</small></span></span>'+(h?'<progress max="1" value="'+Number(h.p)+'"></progress>':'')+'</button>'
}
function shelf(name,ids,route='',symbol=''){
 if(!ids.length)return ''
 return '<section class="collection"><div class="shelfTitle"><h2>'+(symbol?icon(symbol):'')+name+'</h2>'+(route?'<button data-nav="'+route+'">Vedi tutti '+icon('right')+'</button>':'')+'</div><div class="shelf">'+ids.map(tile).join('')+'</div></section>'
}
function render(){
 const q=query.value.trim().toLowerCase(),home=view==='Home'
 $('nav').querySelectorAll('button').forEach(b=>{
   const selected=b.dataset.nav===view
   b.classList.toggle('active',selected)
   if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 })
 hero.hidden=!home
 document.body.dataset.section=view
 $('#pageHeading').textContent=({Film:'Cinema',TV:'Canali TV',Radio:'Radio',Cerca:'Cerca'})[view]||view
 $('#auraRadio').hidden=view!=='Radio'||!!q||!!category
 document.body.classList.toggle('browsing',!home)
 $('#filters').hidden=home||view==='La mia lista'
 const data=values.filter(i=>view==='Cerca'||(view==='La mia lista'?fav.includes(filmKey(i)):films[i][3]===view))
 const categories=[...new Set(data.map(i=>films[i][4]).filter(Boolean))]
 if(!categories.includes(category))category=''
 $('#categories').innerHTML=categories.length>1?['',...categories].map(n=>'<button class="'+(category===n?'active':'')+'" data-filter="'+escapeTV(n)+'">'+escapeTV(n||'Tutti')+'</button>').join(''):''
 if(home){
  featureView()
  const resume=values.filter(i=>!isTV(i)&&!isRadio(i)&&historyTV[filmKey(i)]).sort((a,b)=>historyTV[filmKey(b)].date-historyTV[filmKey(a)].date).slice(0,6)
  const movies=values.filter(i=>films[i][3]==='Film')
  const popular=rankedFilms()
  const rated=movies.filter(i=>additions.get(i).rating).sort((a,b)=>additions.get(b).rating-additions.get(a).rating)
  const fresh=movies
  const genres=[...new Set(movies.flatMap(i=>additions.get(i).genres))].filter(g=>g&&g!=='Film')
  catalog.innerHTML=shelf('In tendenza',popular.slice(0,10))+
    (movies.some(i=>additions.get(i).pending)?shelf('Disponibili ora',movies.filter(i=>!additions.get(i).pending&&files[i].length).slice(0,10)):'')+
    (popular.length?'':shelf('I più votati su TVmaze',rated.slice(0,10)))+
    shelf('Continua a guardare',resume)+shelf('Ultimi arrivi',fresh.slice(0,10),'Film')+
    genres.map(g=>{
      const ids=movies.filter(i=>additions.get(i).genres.includes(g))
      return ids.length>=2?shelf(escapeTV(g),ids.slice(0,10)):''
    }).join('')
 } else {
  const ids=data.filter(i=>(!category||films[i][4]===category)&&(!q||films[i].join(' ').toLowerCase().includes(q)))
  if(view==='Film')ids.sort((a,b)=>Number(films[b][1])-Number(films[a][1]))
  const name=q?'Risultati':view==='TV'?'Canali TV':view==='Film'?'Cinema':view
  const empty=q?'Nessun risultato':view==='La mia lista'?'La tua lista è vuota':view==='TV'?'Nessun canale disponibile':view==='Film'?'Nessun film disponibile':'Nessun contenuto disponibile'
  catalog.innerHTML=shelf(escapeTV(name),ids.slice(0,maxItems))+(ids.length>maxItems?'<button id="moreFilms">Mostra altri</button>':'')||
    '<div class="empty"><h2>'+empty+'</h2><button data-nav="Home">Torna alla Home</button></div>'
 }
}
function navigate(name){
 view=name;query.value='';category='';maxItems=24;slide=0;render();window.scrollTo(0,0)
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
// Veezie channel imports store individual episodes as "Title · 1x01".
function importedEpisodes(i){
 const episodes=new Map()
 for(const n of values){
   if(films[n][3]!=='Film'||additions.get(n).pending)continue
   const m=films[n][0].match(/^(.+?)\s*·\s*(\d+)x(\d+)$/i)
   if(!m||m[1].toLowerCase()!==films[i][0].toLowerCase())continue
   const key='S'+Number(m[2])+' E'+Number(m[3])
   episodes.set(key,[...new Set([...(episodes.get(key)||[]),...files[n]])])
 }
 return episodes
}
async function loadTitle(i,box){
 const item=additions.get(i)
 const message=document.createElement('div')
 message.setAttribute('role','status')
 message.textContent='Ricerca episodi e video…'
 box.append(message)
 const url='https://aura-tv-cms.dev-ryzn.workers.dev/media?id='+encodeURIComponent(item.playId)
 const load=async path=>{
   const res=await fetch(path,{credentials:'omit',signal:AbortSignal.timeout(36000)})
   if(!res.ok)throw Error()
   return res.json()
 }
 const active=()=>box.isConnected&&story.open
 const retry=(reason,action)=>{
   message.textContent=reason+' '
   const button=document.createElement('button')
   button.textContent='Riprova'
   button.onclick=action
   message.append(button)
 }
 const restart=()=>{box.replaceChildren();loadTitle(i,box)}
 const picker=(label,items)=>{
   const select=document.createElement('select')
   select.setAttribute('aria-label',label)
   items.forEach((name,n)=>select.add(new Option(name,n)))
   box.insertBefore(select,message)
   return select
 }
 try{
   const {embedURL,videoURL,verificationURL}=await import('./players.mjs?v=19')
   const imported=importedEpisodes(i)
   const data=item.pending?await load(url).catch(error=>{if(!imported.size)throw error;return {}}):{streams:item.originalLinks||files[i]}
   if(!active())return
   const remote=data.episodes||[]
   const labels=[...new Set([...remote,...imported.keys()])]
   const select=labels.length?picker('Stagione ed episodio',labels):null
   const last=item.episode||historyTV[filmKey(i)]?.episode
   if(select&&labels.includes(last))select.selectedIndex=labels.indexOf(last)
   let request=0,language
   const choose=async(variant=0)=>{
     const seq=++request
     const episode=select?labels[select.selectedIndex]:''
     const index=remote.indexOf(episode)
     const direct=variant===0?imported.get(episode)||[]:[]
     const again=()=>choose(variant)
     message.textContent='Ricerca video…'
     try{
       const result=index<0?(episode?{}:data):await load(url+'&episode='+index+'&variant='+variant).catch(error=>{
         if(!direct.length)throw error
         return {}
       })
       if(!active()||seq!==request)return
       if(!language&&result.languages?.length>1){
         language=picker('Lingua',result.languages.map(name=>name||'Originale'))
         language.onchange=()=>choose(language.selectedIndex)
       }
       const links=[...new Set([...direct,...result.streams||[],...result.players||[]])]
       const streams=links.map(videoURL).filter(Boolean)
       const players=links.map(embedURL).filter(Boolean)
       const checks=(result.checks||[]).filter(c=>verificationURL(c?.url))
       item.episode=episode
       item.language=language?.selectedOptions[0]?.text||''
       item.checks=checks
       item.players=[...players,...checks.map(c=>c.url)]
       if(!item.pending)item.originalLinks??=files[i]
       files[i]=streams
       if(!streams.length&&!players.length&&!checks.length){
         const reason=result.blocked&&result.missing?'Accesso negato dalla prima fonte. Episodio assente sul secondo player.':
            result.missing?'Il player non trova questo episodio.':result.blocked?'La fonte ha negato l’accesso.':result.unavailable?'Fonte non raggiungibile.':'Nessun video compatibile per questa selezione.'
         return retry(reason,select?again:restart)
       }
       message.replaceChildren()
       const play=(label,player)=>{
         const button=document.createElement('button')
         button.className='primary'
         button.textContent=label
         button.dataset.start=i
         if(player)button.dataset.player=player
         message.append(button)
       }
       if(streams.length)play('▶ Guarda')
       players.forEach((src,n)=>play('Player '+(n+1)+' · '+new URL(src).hostname,src))
       if(checks.length){
         const note=document.createElement('span')
         note.textContent='SafeGo richiede una verifica per queste fonti.'
         message.append(note)
         checks.forEach(c=>play('Verifica · '+c.name,c.url))
       }
     }catch{
       if(active()&&seq===request)retry('Fonte non raggiungibile.',select?again:restart)
     }
   }
   if(select)select.onchange=()=>{
     language?.remove()
     language=null
     choose()
   }
   choose()
 }catch{if(active())retry('Fonte non raggiungibile.',restart)}
}
function showStory(i){
 const item=additions.get(i)
 if(!item)return
 const resolve=item.pending||item.originalLinks||files[i].some(link=>!/^https:\/\/[^?#]+\.(?:mp4|mkv|m3u8|webm|mov|ogv|m4v)(?:[?#]|$)/i.test(link))
 const info=[metadata(i),escapeTV(item.duration)].filter(Boolean).join(' · ')
 $('#storyInfo').innerHTML='<div class="filmSheet"><div class="poster">'+art(i)+'</div><div><div class="eyebrow">Cinema</div>'+
   '<h2>'+escapeTV(films[i][0])+'</h2><p>'+info+'</p>'+
   (item.link?'<p><a style="color:inherit" target="_blank" rel="noopener noreferrer" href="'+escapeTV(item.link)+'">TVmaze'+(item.rating?' · '+item.rating+'/10':'')+'</a> · <a style="color:inherit" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA</a></p>':'')+
   (item.description?'<p class="synopsis">'+escapeTV(item.description)+'</p>':'')+
   (item.cast?'<p>Cast · '+escapeTV(item.cast)+'</p>':'')+
   '<div class="line">'+(resolve?'<div id="episodeBox"></div>':'<button class="primary" data-start="'+i+'">'+icon('play')+'Guarda</button>')+favorite(i)+'</div></div></div>'
 show(story)
 if(resolve)loadTitle(i,$('#episodeBox'))
}
function openFilm(i,player){
 const item=additions.get(i)
 if(player&&!item?.players?.includes(player))return
 hide(story)
 playing=i
 const [title,year,director,cat,genre]=films[i]
 $('#filmName').textContent=[title,item.episode,item.language].filter(Boolean).join(' · ')
 detail.classList.toggle('audio',isRadio(i))
 $('#radioArt').hidden=!isRadio(i)
 $('#radioArt').textContent=isRadio(i)?title:''
 if(isRadio(i)&&additions.get(i)?.logo)$('#radioArt').innerHTML=art(i)
 detail.setAttribute('aria-label',cat)
 $('#info').innerHTML='<div><p>'+[year,genre,director,(isTV(i)||isRadio(i))?onAir(i)?.title:''].filter(Boolean).map(escapeTV).join(' · ')+'</p></div>'+favorite(i)
 $('#status').textContent='';show(detail)
 $('#changeSource').hidden=!player&&!item.players?.length
 $('#pip').hidden=!!player||isRadio(i)||!document.pictureInPictureEnabled
 v.hidden=!!player
 if(player){
   const check=item.checks?.find(c=>c.url===player)
   const frame=document.createElement('iframe')
   frame.id='externalPlayer'
   frame.title=$('#filmName').textContent
   frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation'+(check?' allow-forms':''))
   frame.allow='autoplay; fullscreen; picture-in-picture'
   frame.referrerPolicy='no-referrer'
   frame.src=player
   v.after(frame)
   $('#status').textContent=check?'Verifica su SafeGo per '+check.name+'. Se il riquadro è vuoto o bloccato, cambia fonte.':'Usa i controlli di '+new URL(player).hostname+' per avviare il video.'
   return
 }
 const progress=historyTV[filmKey(i)]
 v.onloadedmetadata=()=>{
   if(!isTV(i)&&!isRadio(i)&&progress&&progress.episode===item.episode&&Number.isFinite(v.duration))v.currentTime=Math.min(v.duration,progress.t)
 }
 startVideo(i)
}
const played=new Set()
v.addEventListener('playing',()=>{
 const id=additions.get(playing)?.playId
 if(!id||played.has(id)||isTV(playing)||isRadio(playing))return
 played.add(id)
 fetch('https://aura-tv-cms.dev-ryzn.workers.dev/play?id='+encodeURIComponent(id),{method:'POST',credentials:'omit',keepalive:true}).catch(()=>played.delete(id))
})
v.ontimeupdate=()=>{if(playing>=0&&!v.hidden&&!isTV(playing)&&!isRadio(playing)&&v.currentTime>3&&v.duration&&Number.isFinite(v.duration)){historyTV[filmKey(playing)]={episode:additions.get(playing)?.episode,t:v.currentTime,p:v.currentTime/v.duration,date:Date.now()};write('history',historyTV)}}
v.onended=()=>{delete historyTV[filmKey(playing)];write('history',historyTV)}
$('#changeSource').onclick=()=>{
 const id=playing
 detail.addEventListener('close',()=>showStory(id),{once:true})
 hide(detail)
}
detail.onclose=()=>{
 const id=playing
 $('#externalPlayer')?.remove()
 v.hidden=false
 playing=-1;stopVideo();v.pause();v.removeAttribute('src');v.load()
 const restore=document.activeElement
 render()
 if(!restore?.isConnected)$('#catalog [data-film="'+id+'"]')?.focus({preventScroll:true})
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
  else if(!box.classList.contains('large')&&box.requestFullscreen)await box.requestFullscreen()
  else box.classList.toggle('large')
 }catch{box.classList.toggle('large')}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(b.classList.contains('close'))hide(b.closest('dialog'))
 if(d.show)d.show==='control'?showControl():show($('#'+d.show))
 if(b.id==='moreFilms'){maxItems+=24;render();focusTV(document.querySelectorAll('.tile')[maxItems-24])}
 if(d.filter!=null){category=d.filter;maxItems=24;render();[...document.querySelectorAll('[data-filter]')].find(x=>x.dataset.filter===category)?.focus({preventScroll:true})}
 if(d.nav){navigate(d.nav);if(!b.isConnected)$('#catalog button.tile')?.focus({preventScroll:true})}
 if(d.film!=null){
   const i=Number(d.film)
   if(isTV(i)||isRadio(i))openFilm(i)
   else showStory(i)
 }
 if(d.start!=null&&story.open)openFilm(Number(d.start),d.player)
 if(d.more!=null)showStory(+d.more)
 if(d.step)rotate(slide+Number(d.step))
 if(d.slide!=null){rotate(Number(d.slide));$('#dots [aria-pressed=true]').focus({preventScroll:true})}
 if(d.full!=null)expand(b.closest('dialog'))
 if(d.save!=null){
  const i=+d.save
  fav=fav.includes(filmKey(i))?fav.filter(n=>n!==filmKey(i)):[filmKey(i),...fav];write('favorites',fav)
  b.innerHTML=icon(fav.includes(filmKey(i))?'check':'plus')+'La mia lista'
  if(view==='La mia lista')render()
  else if(view==='Home')featureView()
 }
})
$('.snow').innerHTML=Array.from({length:32},(_,i)=>'<i style="left:'+((i*37)%99)+'%;animation-delay:-'+((i*7)%17)+'s;animation-duration:'+(9+i%9)+'s"></i>').join('')
render()
syncFilms()
refreshGuide()
setInterval(refreshGuide,60000)
window.addEventListener('focus',syncFilms)
setInterval(()=>{if(!document.hidden)syncFilms()},60000)
