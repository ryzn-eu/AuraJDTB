// Install the web app only on request. The browser always owns confirmation.
;(()=>{
 if(window.top!==window)return
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 const android=/Android/.test(navigator.userAgent)
 const standalone=matchMedia('(display-mode: standalone)')
 const buttons=[...document.querySelectorAll('[data-install-app]'),
   ...document.getElementById('cinemaApp')?.content.querySelectorAll('[data-install-app]')||[]]
 let invitation,installed=false
 function update(){
   for(const button of buttons){
     button.hidden=installed||standalone.matches||!!navigator.standalone||(!invitation&&!ios&&!android)
     button.textContent=invitation?'Installa Aura TV':'Aggiungi alla schermata Home'
     button.nextElementSibling.hidden=true
   }
 }
 window.addEventListener('beforeinstallprompt',event=>{
   event.preventDefault()
   invitation=event
   update()
 })
 window.addEventListener('appinstalled',()=>{installed=true;invitation=null;update()})
 standalone.addEventListener?.('change',update)
 for(const button of buttons)button.addEventListener('click',async()=>{
   if(invitation){
     const event=invitation
     invitation=null
     try{await event.prompt();await event.userChoice;update();return}catch{update()}
   }
   const hint=button.nextElementSibling
   hint.textContent=ios?'In Safari tocca Condividi, poi “Aggiungi alla schermata Home”.':
     'Apri il menu ⋮ del browser e scegli “Aggiungi alla schermata Home” o “Installa app”.'
   hint.hidden=!hint.hidden
 })
 update()
})()
