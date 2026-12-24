const $=q=>document.querySelector(q),v=$('video'),detail=$('#detail'),catalog=$('#catalog'),control=$('#control');
const films=[
 ['A Christmas Carol',1910,'J. Searle Dawley','Natale','Cinema muto'],
 ['Santa Claus vs Cupid',1915,'Alan Crosland','Natale','Commedia'],
 ['The Adventure of the Wrong Santa Claus',1914,'Charles M. Seay','Natale','Commedia'],
 ['La signora delle camelie',1915,'Gustavo Serena','Cinema italiano','Drammatico'],
 ['La presa di Roma',1905,'Filoteo Alberini','Cinema italiano','Frammento storico'],
 ['Dollari e fraks',1919,'Emilio Ghione','Cinema italiano','Cinema muto'],
 ['FALLO',2019,'Francesco Finarolli · GAZÈR','Corti e indie','Drammatico'],
 ['EXECUTE',2024,'Vincent Chang Deng','Film IA','Fantascienza']
];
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
const festive=()=>{const d=new Date();return d.getMonth()===11&&d.getDate()>=15||d.getMonth()===0&&d.getDate()<=6}
let fav=read('favorites',[]),historyTV=read('history',{}),view=location.search==='?film'?'Esplora':'Home',playing=-1,slide=0,maxItems=24
const query=$('#query'),hero=$('#hero'),story=$('#story'),liveBox=$('#live')
const feature=[-1,festive()?0:3,7]
const values=films.map((_,i)=>i),categories=['Esplora','Novità','Natale','Cinema italiano','Corti e indie','Film IA']
const art=i=>i>=8?cover(i):'<span class="picture" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*50+'%"></span>'
const favorite=i=>'<button class="save" data-save="'+i+'">'+icon(fav.includes(filmKey(i))?'check':'plus')+'La mia lista</button>'
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let liveState='pending'
function paintLive(){
 const flag=$('#onair')
 if(!flag)return
 flag.className='signal '+liveState
 flag.innerHTML='<i class="bars"><b></b><b></b><b></b><b></b><b></b></i>'+({on:'In diretta',off:'Fuori onda',pending:'Diretta TV',manual:'Diretta TV',unknown:'Diretta TV'}[liveState])
 $('#watchText').textContent=liveState==='off'?'Verifica diretta':'Guarda ora'
}
function featureView(){
 const i=feature[slide],isLive=i<0
 hero.classList.toggle('film',!isLive)
 $('#backdrop').innerHTML=isLive?'':art(i)
 const watch=isLive?'data-live':'data-film="'+i+'"'
 const heading=isLive?'<span id="onair"></span><h1>Horizon <em>Live</em></h1><p>Horizon Broadcast Division</p>':
  '<div class="eyebrow">'+icon('star')+(films[i][3]==='Natale'?'Natale su Aura TV':'In primo piano')+'</div><h1>'+films[i][0]+'</h1><p>'+films[i][1]+' &nbsp;·&nbsp; '+films[i][4]+' &nbsp;·&nbsp; '+films[i][2]+'</p>'
 $('#spot').innerHTML='<div class="reveal">'+heading+'<div class="line"><button class="primary" '+watch+'>'+icon('play')+'<span id="watchText">Guarda ora</span></button><button data-more="'+i+'">'+icon('info')+'Dettagli</button></div></div>'
 $('#dots').innerHTML=feature.map((n,k)=>'<button data-slide="'+k+'" aria-label="'+(n<0?'Horizon Live':films[n][0])+'" aria-pressed="'+(slide===k)+'"></button>').join('')
 if(isLive)paintLive()
}
function rotate(n){
 slide=(n+feature.length)%feature.length
 featureView()
}
function tile(i){
 const [title,year,,,genre]=films[i],h=historyTV[filmKey(i)]
 return '<button class="tile" data-film="'+i+'"><span class="art">'+art(i)+'<span class="playmark">'+icon('play')+'</span><span class="caption"><strong>'+escapeTV(title)+'</strong><small>'+(year?escapeTV(year)+'<i></i>':'')+escapeTV(genre)+'</small></span></span>'+(h?'<progress max="1" value="'+Number(h.p)+'"></progress>':'')+'</button>'
}
function shelf(name,ids,route='',symbol=''){
 if(!ids.length)return ''
 return '<section class="collection"><div class="shelfTitle"><h2>'+(symbol?icon(symbol):'')+name+'</h2>'+(route?'<button data-nav="'+route+'">Vedi tutti '+icon('right')+'</button>':'')+'</div><div class="shelf">'+ids.map(tile).join('')+'</div></section>'
}
function render(){
 const q=query.value.trim().toLowerCase(),home=view==='Home'
 $('nav').querySelectorAll('button').forEach(b=>{
   const selected=b.dataset.nav===(categories.includes(view)?'Esplora':view)
   b.classList.toggle('active',selected)
   if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 })
 hero.hidden=!home
 document.body.classList.toggle('browsing',!home)
 $('#filters').hidden=home||view==='La mia lista'
 $('#categories').innerHTML=categories.map(n=>'<button class="'+(view===n?'active':'')+'" data-nav="'+n+'">'+(n==='Esplora'?'Tutti':n)+'</button>').join('')
 if(home){
  featureView()
  const resume=values.filter(i=>historyTV[filmKey(i)]).sort((a,b)=>historyTV[filmKey(b)].date-historyTV[filmKey(a)].date).slice(0,6)
  catalog.innerHTML=shelf('Continua a guardare',resume)+
    (festive()?shelf('Natale su Aura TV',[0,1,2],'Natale','snow'):'')+
    shelf('Ultimi arrivi',values.filter(i=>i>=11).slice(0,3),'Novità','star')+
    shelf('Film recenti',[8,9,10],'Esplora')+
    shelf('Cinema italiano',[3,4,5],'Cinema italiano')+
    shelf('Corti e nuove visioni',[6,7],'Esplora','star')+
    (!festive()?shelf('Classici d’inverno',[0,1,2],'Natale','snow'):'')
 } else {
  const ids=values.filter(i=>view==='La mia lista'?fav.includes(filmKey(i)):(view==='Esplora'||films[i][3]===view)&&(!q||films[i].join(' ').toLowerCase().includes(q)))
  if(view==='Esplora')ids.sort((a,b)=>Number(films[b][1])-Number(films[a][1]))
  catalog.innerHTML=shelf(q?'Risultati':view==='Esplora'?'Tutti i film':view,ids.slice(0,maxItems))+(ids.length>maxItems?'<button id="moreFilms">Mostra altri film</button>':'')||
    '<div class="empty"><h2>'+(view==='La mia lista'?'La tua lista è vuota':'Nessun film trovato')+'</h2><button data-nav="Esplora">Esplora il catalogo</button></div>'
 }
}
function navigate(name){
 view=name;maxItems=24;query.value='';slide=0;render();window.scrollTo(0,0)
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
function showStory(i){
 $('#storyInfo').innerHTML=i<0?'<h2>Horizon Live</h2><p>La diretta di Horizon Broadcast Division su Aura TV, trasmessa da BEAM. Attiva l’audio e la modalità Picture in Picture dai controlli del player sui dispositivi compatibili.</p><button class="primary" data-live>'+icon('play')+'Guarda ora</button>':
  '<h2>'+films[i][0]+'</h2><p>'+films[i][1]+' · '+films[i][4]+' · '+films[i][2]+'</p><div class="line"><button class="primary" data-film="'+i+'">'+icon('play')+'Guarda</button>'+favorite(i)+'</div>'
 show(story)
}
function openFilm(i){
 hide(story);playing=i
 const [title,year,director,cat,genre]=films[i]
 $('#filmName').textContent=title
 $('#info').innerHTML='<div><p>'+[year,genre,director].filter(Boolean).map(escapeTV).join(' · ')+'</p>'+credits(i)+'</div>'+favorite(i)
 $('#status').textContent='';show(detail)
 $('#pip').hidden=!document.pictureInPictureEnabled
 v.onloadedmetadata=()=>{if(historyTV[filmKey(i)]&&Number.isFinite(v.duration))v.currentTime=Math.min(v.duration,historyTV[filmKey(i)].t)}
 startVideo(i)
}
v.ontimeupdate=()=>{if(playing>=0&&v.currentTime>3&&v.duration&&Number.isFinite(v.duration)){historyTV[filmKey(playing)]={t:v.currentTime,p:v.currentTime/v.duration,date:Date.now()};write('history',historyTV)}}
v.onended=()=>{delete historyTV[filmKey(playing)];write('history',historyTV)}
detail.onclose=()=>{
 const id=playing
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
$('#find').onclick=()=>{navigate('Esplora');query.focus()}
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
 if(d.nav){navigate(d.nav);if(!b.isConnected)$('#catalog button.tile')?.focus({preventScroll:true})}
 if(d.film!=null)openFilm(+d.film)
 if(d.more!=null)showStory(+d.more)
 if(d.step)rotate(slide+Number(d.step))
 if(d.slide!=null){rotate(Number(d.slide));$('#dots [aria-pressed=true]').focus({preventScroll:true})}
 if(d.full!=null)expand(b.closest('dialog'))
 if(d.save!=null){
  const i=+d.save
  fav=fav.includes(filmKey(i))?fav.filter(n=>n!==filmKey(i)):[filmKey(i),...fav];write('favorites',fav)
  b.innerHTML=icon(fav.includes(filmKey(i))?'check':'plus')+'La mia lista'
  if(view==='La mia lista')render()
 }
})
$('.snow').innerHTML=Array.from({length:32},(_,i)=>'<i style="left:'+((i*37)%99)+'%;animation-delay:-'+((i*7)%17)+'s;animation-duration:'+(9+i%9)+'s"></i>').join('')
includeFilms(recentFilms,true)
render()
syncFilms()
window.addEventListener('focus',syncFilms)
setInterval(()=>{if(!document.hidden)syncFilms()},60000)
