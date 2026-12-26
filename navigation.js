const activeDialog=()=>document.querySelector('dialog[open]:not(#story)')||(story.open?story:null)
function focusTV(node){
 if(!node)return
 node.focus({preventScroll:true})
 const r=node.getBoundingClientRect()
 const top=activeDialog()?4:$('#top').offsetHeight+10
 if(r.top<top||r.bottom>innerHeight-16||r.left<0||r.right>innerWidth)
  node.scrollIntoView({block:'center',inline:'nearest',behavior:reduceMotion.matches?'instant':'smooth'})
}
function move(direction){
 const dialog=activeDialog(),root=dialog||document
 const targets=Array.from(root.querySelectorAll('button:not(:disabled),input,textarea,select,a,video,iframe'))
  .filter(x=>x.offsetWidth&&x.offsetHeight&&!x.closest('[hidden]'))
 const current=document.activeElement
 if(!targets.includes(current))return focusTV(dialog?targets[0]:view==='Home'?$('#spot .primary'):$('.tile')||query)
 const r=current.getBoundingClientRect(),horizontal=direction==='left'||direction==='right'
 const dx=horizontal?(direction==='left'?-1:1):0,dy=horizontal?0:(direction==='up'?-1:1)
 let best=Infinity,next=null
 for(const x of targets){
   if(x===current)continue
   const a=x.getBoundingClientRect()
   const xx=a.left+a.width/2-r.left-r.width/2,yy=a.top+a.height/2-r.top-r.height/2
   const forward=xx*dx+yy*dy,side=Math.abs(xx*dy+yy*dx)
   if(forward<5)continue
   const overlap=horizontal?Math.min(r.bottom,a.bottom)-Math.max(r.top,a.top):Math.min(r.right,a.right)-Math.max(r.left,a.left)
   if(horizontal&&overlap<0)continue
   const score=forward+side*.65+(overlap<0?300+side:0)
   if(score<best){best=score;next=x}
 }
 if(next)focusTV(next)
}
function command(c){
 const panel=activeDialog()
 if(c==='back'||c==='home'){
  if(document.fullscreenElement && c==='back'){document.exitFullscreen();return}
  if(panel)hide(panel)
  if(c==='home'||!panel){navigate('Home');focusTV($('#spot .primary'))}
  return
 }
 if(document.activeElement.matches('select')&&['left','right'].includes(c)){
   const select=document.activeElement
   const index=select.selectedIndex+(c==='left'?-1:1)
   if(index>=0&&index<select.length){select.selectedIndex=index;select.dispatchEvent(new Event('change'));return}
 }
 if(['up','down','right','left'].includes(c)){move(c);return}
 if(c==='full'&&panel?.classList.contains('theater')){expand(panel);return}
 if(detail.open&&!v.hidden){
   if(c==='toggle'||(c==='ok'&&document.activeElement===v)){
     v.paused?v.play().catch(()=>$('#status').textContent='Avvia il video sul televisore.'):v.pause()
     return
   }
   if(c==='ff'||c==='rew')v.currentTime=Math.max(0,v.currentTime+(c==='ff'?10:-10))
   if(c==='plus'||c==='minus')v.volume=Math.max(0,Math.min(1,v.volume+(c==='plus'?.1:-.1)))
   if(c==='mute')v.muted=!v.muted
 }
 if(c==='ok'||c==='toggle'){
   if(document.activeElement.matches('button,a,input')&&(!panel||panel.contains(document.activeElement)))document.activeElement.click()
   else if(!panel)(view==='Home'?$('#spot .primary'):$('.tile'))?.click()
   else if(liveBox.open)$('#screenBox iframe')?.focus()
 }
 if((c==='prev'||c==='next')&&!panel&&view==='Home'){
    rotate(slide+(c==='next'?1:-1));focusTV($('#spot .primary'))
 }
}
const keyActions={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Escape:'back',BrowserBack:'back',GoBack:'back',MediaPlayPause:'toggle',MediaPlay:'toggle',MediaRewind:'rew',MediaFastForward:'ff',Enter:'ok'}
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey)return
 let action=keyActions[e.key]||({10009:'back',461:'back',4:'back',13:'ok',37:'left',38:'up',39:'right',40:'down',179:'toggle'})[e.keyCode]
 if(e.target.matches("textarea,select"))return
 if(e.target.matches('input')){
   if(action==='back'){e.preventDefault();e.target.blur();return}
   if(!['up','down'].includes(action))return
 }
 if(!action||e.target===v&&action!=='back')return
 if(action==='back'&&!activeDialog()&&view==='Home')return
 e.preventDefault()
 document.body.classList.add('spatial')
 if(!e.repeat||['up','down','left','right'].includes(action))command(action)
})
document.addEventListener('pointerdown',()=>document.body.classList.remove('spatial'))
window.addEventListener('scroll',()=>$('#top').classList.toggle('scrolled',window.scrollY>35),{passive:true})
// Only poll while a physical gamepad is connected.
let polling=false,lastButton='',nextPress=0
function gamepadLoop(now){
 let pad
 try{pad=Array.from(navigator.getGamepads()).find(p=>p&&p.connected)}catch{}
 if(!pad){polling=false;return}
 requestAnimationFrame(gamepadLoop)
 if(document.hidden)return
 const b=pad.buttons,x=pad.axes[0],y=pad.axes[1]
 const action=b[0]?.pressed?'ok':b[1]?.pressed?'back':b[4]?.pressed?'prev':b[5]?.pressed?'next':
    b[12]?.pressed||y<-.58?'up':b[13]?.pressed||y>.58?'down':b[14]?.pressed||x<-.58?'left':b[15]?.pressed||x>.58?'right':''
 if(action&&(action!==lastButton||now>nextPress&&['up','down','left','right'].includes(action))){
   document.body.classList.add('spatial')
   command(action);nextPress=now+(action===lastButton?185:420)
 }
 lastButton=action
}
function startGamepad(){if(!polling){polling=true;requestAnimationFrame(gamepadLoop)}}
window.addEventListener('gamepadconnected',startGamepad)
if(navigator.getGamepads)startGamepad()
