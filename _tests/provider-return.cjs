// Test the userscript's per-tab routing and expiry without player/media requests.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const aura='https://www.auratv.it'
const provider='https://www.rakuten.tv/it'
const player=provider+'/player/movies/stream/cold-blood-senza-pace'
const script=fs.readFileSync('aura-return.user.js','utf8')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   const context=await b.newContext()
   const state=new Map()
   await context.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}))
   await context.exposeBinding('readTab',({page})=>state.get(page))
   await context.exposeBinding('saveTab',({page},value)=>state.set(page,value)&&true)
   await context.addInitScript({content:`
     window.GM_getTab=callback=>readTab().then(callback)
     window.GM_saveTab=(value,callback)=>saveTab(value).then(callback)
   `+script})
   const page=await context.newPage()
   page.setDefaultTimeout(4500)
   const other=await context.newPage()
   const button=page.getByRole('button',{name:'Torna ad Aura TV'})
   const launch=async()=>{
     await page.goto(aura+'/')
     await page.evaluate(()=>new Promise(resolve=>{
       document.addEventListener('aura:prepared',()=>resolve(),{once:true})
       document.dispatchEvent(new CustomEvent('aura:prepare',{cancelable:true,detail:JSON.stringify({
         version:1,provider:'rakuten_tv',action:'prepare',id:'gp-5718',slug:'cold-blood-senza-pace'
       })}))
     }))
   }
   await launch()
   await page.goto(player)
   await button.waitFor()
   await other.goto(provider)
   assert.equal(other.url(),provider)
   await button.click()
   await page.waitForURL(aura+'/#film/gp-5718')
   await launch()
   await page.goto(player)
   await button.waitFor()
   await page.evaluate(()=>history.pushState({},'','/it/home'))
   await page.waitForURL(aura+'/#film/gp-5718')
   for(const path of [player+'-altro',provider,player]){
     await launch()
     if(path===player)state.get(page).time-=31000
     await page.goto(path)
     await page.waitForFunction(async()=>!(await readTab())?.slug)
     assert.equal(await button.count(),0)
     assert.equal(page.url(),path)
   }
   console.log('PASS arrow, same-document exit, unrelated tab, wrong player, unarmed and expired launch')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
