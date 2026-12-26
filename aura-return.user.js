// ==UserScript==
// @name         Auratv Fallback
// @namespace    https://www.auratv.it/
// @version      1.1.0
// @description  Torna al film di Aura TV quando esci dal player Rakuten TV nella stessa scheda.
// @match        https://www.auratv.it/*
// @match        https://www.rakuten.tv/*
// @noframes
// @run-at       document-start
// @grant        GM_getTab
// @grant        GM_saveTab
// @grant        GM.getTab
// @grant        GM.saveTab
// ==/UserScript==

;(()=>{
 'use strict'
 if(window!==window.top)return
 // Tampermonkey has callbacks, Safari Userscripts uses Promise-based APIs.
 const getTab=typeof GM_getTab==='function'?GM_getTab:cb=>GM.getTab().then(cb).catch(()=>{})
 const saveTab=typeof GM_saveTab==='function'?GM_saveTab:(value,cb)=>GM.saveTab(value).then(cb).catch(()=>{})
 const aura='https://www.auratv.it'
 const valid=s=>typeof s?.id==='string'&&/^[a-z0-9-]{1,60}$/.test(s.id)&&
   typeof s.slug==='string'&&/^[a-z0-9][a-z0-9_-]{0,179}$/.test(s.slug)
 if(location.origin===aura){
   window.addEventListener('pageshow',()=>saveTab({}))
   document.addEventListener('aura:prepare',event=>{
     let data
     try{data=JSON.parse(event.detail)}catch{return}
     if(!valid(data)||data.provider!=='rakuten_tv'||data.action!=='prepare'||data.version!==1)return
     event.preventDefault()
     saveTab({id:data.id,slug:data.slug,time:Date.now(),player:false},
       ()=>document.dispatchEvent(new CustomEvent('aura:prepared',{detail:event.detail})))
   })
   return
 }
 if(location.origin!=='https://www.rakuten.tv')return
 // Isolated per tab. Never inspect media, page text, cookies or account data.
 let timer,button,live=true
 function stop(){
   clearInterval(timer)
   button?.remove()
   button=null
 }
 function watch(state){
   if(!live||!valid(state))return
   const player='/it/player/movies/stream/'+state.slug
   const validTime=()=>Number.isFinite(state.time)&&Date.now()>=state.time&&
     Date.now()-state.time<(state.player?21600000:30000)
   function finish(back){
     stop()
     saveTab({})
     if(back)location.replace(aura+'/#film/'+state.id)
   }
   function check(){
     if(!validTime())return finish(false)
     const path=location.pathname.replace(/\/$/,'')
     if(path!==player)return finish(state.player===true&&['','/it','/it/home'].includes(path))
     if(!state.player){
       state.player=true
       saveTab(state)
     }
     if(document.body&&!button?.isConnected){
       button=document.createElement('button')
       button.type='button'
       button.textContent='← Aura TV'
       button.setAttribute('aria-label','Torna ad Aura TV')
       button.style.cssText='all:initial;position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483647;cursor:pointer;background:#100e20e8;color:white;border:1px solid #ffffff44;padding:11px 17px;border-radius:28px;font:600 15px system-ui'
       button.onclick=e=>{
         if(e.isTrusted&&validTime()&&location.pathname.replace(/\/$/,'')===player)finish(true)
       }
       document.body.append(button)
     }
   }
   timer=setInterval(check,350)
   check()
 }
 window.addEventListener('pagehide',()=>{live=false;stop()})
 window.addEventListener('pageshow',e=>{if(e.persisted){live=true;getTab(watch)}})
 getTab(watch)
})()
