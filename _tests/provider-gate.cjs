// Test real Aura navigation on mobile and desktop without an extension.
// The isolated destination only exercises Back, not provider playback.
const {chromium,firefox,devices}=require('playwright')
const assert=require('node:assert/strict')
const origin='http://127.0.0.1:3000/'
const player='https://www.rakuten.tv/it/player/movies/stream/cold-blood-senza-pace'
;(async()=>{
 const ff=process.env.BROWSER==='firefox'
 const b=await (ff?firefox:chromium).launch({executablePath:ff?undefined:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   for(const profile of ff?['Firefox']:['Pixel 7','iPhone 13','Desktop Chrome']){
     const p=await b.newPage({...devices[profile],locale:'it-IT'})
     const errors=[]
     p.on('pageerror',e=>errors.push(e.message))
     p.setDefaultTimeout(16000)
     if(!process.env.LIVE_DESTINATION)await p.route('https://www.rakuten.tv/**',r=>r.fulfill({contentType:'text/html',body:'<title>Navigation check</title>'}))
     await p.route('https://image.tmdb.org/**',r=>r.abort())
     await p.goto(origin,{waitUntil:'domcontentloaded'})
     await p.waitForFunction(()=>archiveDone&&!checking)
     await p.evaluate(()=>navigate('Cerca'))
     await p.locator('#query').fill('Cold blood')
     const tile=p.locator('#catalog .tile').filter({hasText:/Senza pace/i})
     await tile.click()
     const external=p.locator('#story [data-provider]')
     await external.waitFor()
     if(profile==='Pixel 7')assert.equal(await p.locator('.returnHelp a').count(),0)
     await p.locator('#story [data-tab="Dettagli"]').click()
     await Promise.all([p.waitForURL(player,{waitUntil:'domcontentloaded'}),external.click()])
     assert.equal(p.context().pages().length,1)
     await p.goBack({waitUntil:'domcontentloaded'})
     for(let round=0;round<2;round++){
       await external.waitFor()
       assert.equal(p.url(),origin+'#film/gp-5718')
       assert.equal(await p.locator('#query').inputValue(),'Cold blood')
       assert.equal(await p.locator('#story [data-tab][aria-pressed=true]').innerText(),'Dettagli')
       if(!round)await p.reload({waitUntil:'domcontentloaded'})
     }
     await p.locator('#story .close').click()
     await p.waitForURL(origin)
     assert.equal(await tile.count(),1)
     // Isolate the third-party iframe. Verify Aura opens its own player with no extension.
     await p.route('https://uqload.vc/**',r=>r.abort())
     await p.evaluate(()=>openFilm(values.find(i=>readyFilm(i)&&!providerLink(additions.get(i)))))
     await p.locator('#detail[open] #inlineFilm').waitFor({state:'attached'})
     assert.equal(await p.locator('#installAura').count(),0)
     assert.deepEqual(errors,[])
     console.log('PASS',profile,'same tab, Back, reload, search and internal player')
     await p.close()
   }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
