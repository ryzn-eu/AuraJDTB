// Explicit, local integration check. Real navigation, no intercepted network,
// no test film or substitute media. This check is not playback certification.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin='http://127.0.0.1:3000/'
const player='https://www.rakuten.tv/it/player/movies/stream/cold-blood-senza-pace'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   const context=await browser.newContext({locale:'it-IT'})
   const p=await context.newPage()
   p.setDefaultTimeout(30000)
   await p.goto(origin,{waitUntil:'domcontentloaded'})
   await p.waitForFunction(()=>archiveDone&&providerRows.length>0)
   await p.locator('#find').click()
   await p.locator('#query').fill('Cold blood')
   const tile=p.locator('#catalog .tile').filter({hasText:/Senza pace/i})
   assert.equal(await tile.count(),1)
   await tile.click()
   const plus=p.locator('#story [data-save]')
   await plus.click()
   await p.locator('#story [data-tab="Dettagli"]').click()
   const calls=[]
   p.on('request',r=>{if(r.url().includes('/api/archive'))calls.push(r.url())})
   await Promise.all([p.waitForURL(player,{waitUntil:'domcontentloaded'}),p.locator('#story [data-provider]').click()])
   assert.equal(context.pages().length,1)
   await p.goBack({waitUntil:'domcontentloaded'})
   await plus.waitFor()
   await p.reload({waitUntil:'domcontentloaded'})
   await plus.waitFor()
   assert.equal(p.url(),origin+'#film/gp-5718')
   assert.equal(await plus.getAttribute('aria-pressed'),'true')
   assert.equal(await p.locator('#query').inputValue(),'Cold blood')
   assert.equal(await p.locator('#story [data-tab][aria-pressed=true]').innerText(),'Dettagli')
   assert.deepEqual(calls,[])
   await p.locator('#story .close').click()
   await p.waitForURL(origin)
   assert.equal(await tile.count(),1)
   assert.equal(await p.evaluate(()=>sessionStorage.getItem(returnKey()+':cards')),null)
   console.log('One tab, correct player, sheet restored after Back and reload, no further archive pages.')
 }finally{await browser.close()}
})()
