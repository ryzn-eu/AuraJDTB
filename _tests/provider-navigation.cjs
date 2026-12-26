// Explicit, local integration check. Real navigation, no intercepted network,
// no test film or substitute media. This check is not playback certification.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const origin='http://127.0.0.1:3000/'
const player='https://www.rakuten.tv/it/player/movies/stream/cold-blood-senza-pace'
const home='https://www.rakuten.tv/it'
;(async()=>{
 const {extensionZip,extensionId}=await import('../_dev/auratv/bundle.mjs')
 const tmp=fs.mkdtempSync(path.resolve(__dirname,'.test-auratv-'))
 const ext=path.join(tmp,'extension')
 let context
 try{
   const zip=path.join(tmp,'AuraTv.zip')
   fs.writeFileSync(zip,extensionZip(tmp))
   execFileSync('unzip',['-q',zip,'-d',ext])
   context=await chromium.launchPersistentContext('',{
     executablePath:process.env.CHROMIUM,channel:process.env.CHROMIUM?undefined:'chromium',
     headless:true,locale:'it-IT',ignoreDefaultArgs:['--disable-extensions'],
     args:['--disable-extensions-except='+ext,'--load-extension='+ext]
   })
   const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000})
   assert.equal(worker.url(),'chrome-extension://'+extensionId+'/rientro.js')
   const state=()=>worker.evaluate(()=>chrome.storage.session.get(null))
   const p=context.pages()[0]||await context.newPage()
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
   const launch=async()=>{
     await Promise.all([p.waitForURL(player,{waitUntil:'domcontentloaded'}),p.locator('#story [data-provider]').click()])
     assert.equal(Object.values(await state())[0]?.player,true)
   }
   await launch()
   const separate=await context.newPage()
   await separate.goto(home,{waitUntil:'domcontentloaded'})
   assert.ok(separate.url().startsWith(home))
   assert.equal(Object.values(await state())[0]?.player,true)
   await separate.close()
   // Exercise the real URL transition reported by the viewer. This does not
   // click an in-video arrow, which requires playback on a supported platform.
   await p.goto(home,{waitUntil:'commit'})
   await p.waitForURL(origin+'#film/gp-5718',{waitUntil:'domcontentloaded'})
   await plus.waitFor()
   assert.equal(await plus.getAttribute('aria-pressed'),'true')
   assert.equal(await p.locator('#query').inputValue(),'Cold blood')
   assert.equal(await p.locator('#story [data-tab][aria-pressed=true]').innerText(),'Dettagli')
   assert.deepEqual(await state(),{})
   if(process.env.AURA_SHOT)await p.screenshot({path:process.env.AURA_SHOT})
   await launch()
   assert.equal(context.pages().length,1)
   await p.goBack({waitUntil:'domcontentloaded'})
   await plus.waitFor()
   assert.deepEqual(await state(),{})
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
   console.log('AuraTv: player to home, separate tab, browser Back, reload, sheet and archive checks passed.')
 }finally{
   await context?.close()
   fs.rmSync(tmp,{recursive:true,force:true})
 }
})()
