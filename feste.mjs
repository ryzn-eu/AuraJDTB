// Home-only decorations and music for the 2026 launch. No changes to the player.
export function decorate(){
 const doc=document,body=doc.body
 const css=doc.createElement('link')
 css.rel='stylesheet'
 css.href=new URL('./feste.css?v=45',import.meta.url).href
 doc.head.append(css)
 const abort=new AbortController()
 const {signal}=abort
 const head=doc.querySelector('#top')
 const trim=doc.createElement('div')
 trim.id='winterTrim'
 trim.setAttribute('aria-hidden','true')
 trim.hidden=true
 const strand=Array.from({length:36},(_,n)=>{
   const x=(n+.5)*40,y=2+Math.sin((x%360)*Math.PI/360)*11
   return '<circle cx="'+x+'" cy="'+y.toFixed(1)+'" r="'+(n%3===0?2.45:1.75)+'"/>'
 }).join('')
 trim.innerHTML='<svg viewBox="0 0 1440 28" preserveAspectRatio="none"><path d="M0 2 q180 22 360 0 q180 22 360 0 q180 22 360 0 q180 22 360 0" fill="none" stroke="#cf976c80" />'+strand+'</svg>'
 head.prepend(trim)
 const snow=doc.createElement('div')
 snow.id='winterSnow'
 snow.setAttribute('aria-hidden','true')
 snow.hidden=true
 const layers=[35,22,10]
 for(const [index,count] of layers.entries()){
   const layer=doc.createElement('div')
   const flakes=[]
   for(let j=0;j<count;j++){
     const x=(j*61+index*33)%100
     const y=(j*43+index*23)%100
     flakes.push('radial-gradient(circle at '+x+'% '+y+'%,#fff '+(index*.45+.45)+'px,transparent '+(index*1.3+1.6)+'px)')
   }
   layer.style.backgroundImage=flakes.join(',')
   snow.append(layer)
 }
 doc.querySelector('#hero').before(snow)

 const toggle=doc.createElement('button')
 toggle.id='winterMusic'
 toggle.type='button'
 toggle.hidden=true
 toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="waves" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/><path class="mute" d="m16 10 5 5m0-5-5 5"/></svg><span>Musica</span>'
 head.querySelector('.tools').prepend(toggle)
 const key='auraTV:festive-2026:mute'
 let muted=false,blocked=false,attempt=0,starting=false
 try{muted=localStorage.getItem(key)==='yes'}catch{}
 const track=new Audio()
 track.preload='none'
 track.volume=.48
 track.loop=true
 track.src=new URL('./assets/feste/AuraTV-Natale.mp3',import.meta.url).href
 const home=()=>body.dataset.section==='Home'
 const active=()=>home()&&!signal.aborted&&!doc.hidden&&!doc.querySelector('dialog[open]')
 function paint(){
   const on=!muted&&!blocked
   toggle.setAttribute('aria-pressed',String(on))
   toggle.title=on?'Disattiva la musica di Natale':'Attiva la musica di Natale'
   toggle.setAttribute('aria-label',toggle.title)
 }
 function pause(){
   attempt++
   starting=false
   track.pause()
 }
 function play(){
   if(!active()||muted||starting||!track.paused)return
   const id=++attempt
   starting=true
   track.play().then(()=>{
     if(id!==attempt)return
     starting=false
     blocked=false
     paint()
     if(!active()||muted)pause()
   }).catch(()=>{
     if(id!==attempt)return
     starting=false
     blocked=true
     paint()
   })
 }
 function sync(){
   trim.hidden=snow.hidden=toggle.hidden=!home()
   body.classList.toggle('winter-home',home())
   if(active()&&!muted)play()
   else pause()
 }
 toggle.addEventListener('click',()=>{
   muted=!(blocked||muted)
   blocked=false
   try{localStorage.setItem(key,muted?'yes':'no')}catch{}
   paint()
   sync()
 },{signal})
 // Mobile browsers may require a gesture. A playback request always takes priority.
 function gesture(event){
   if(!event.isTrusted||event.target.closest?.('#winterMusic,[data-start],[data-live],[data-film],[data-show],[data-collection],dialog'))return
   if(event.type==='keydown'&&!event.key.startsWith('Arrow'))return
   if(active()&&track.paused&&!muted)play()
 }
 doc.addEventListener('click',gesture,{signal})
 doc.addEventListener('keydown',gesture,{signal})
 doc.addEventListener('visibilitychange',sync,{signal})
 window.addEventListener('pagehide',pause,{signal})
 window.addEventListener('pageshow',sync,{signal})
 const observer=new MutationObserver(sync)
 observer.observe(body,{attributes:true,attributeFilter:['data-section']})
 for(const dialog of doc.querySelectorAll('dialog'))observer.observe(dialog,{attributes:true,attributeFilter:['open']})
 paint()
 sync()
 return ()=>{
   abort.abort()
   observer.disconnect()
   pause()
   track.removeAttribute('src')
   track.load()
   body.classList.remove('winter-home')
   css.remove()
   toggle.remove()
   trim.remove()
   snow.remove()
   try{localStorage.removeItem(key)}catch{}
 }
}
