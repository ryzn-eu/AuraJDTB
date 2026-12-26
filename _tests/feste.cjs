// Run with Node and Playwright. Serve the app from this checkout only.
// Optional AURA_CARDS points to a local export of the catalogue for visual QA.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const assert=require('node:assert/strict')
const origin='http://127.0.0.1:8215'
const end=Date.parse('2027-01-09T23:00:00Z')
const real=process.env.AURA_CARDS
const cards=real?JSON.parse(readFileSync(real,'utf8')).map(m=>m.card):
 Array.from({length:15},(_,i)=>[i+10,(i<7?'Natale ':'Film ')+i,2026,'',['Commedia'],8])
const listing=real?JSON.parse(readFileSync(process.env.AURA_LISTING,'utf8')):{
 films:cards.slice(0,6).map(([post,title,year])=>({kind:'film',title,year,archivePost:post,verifiedInline:true,
   pending:true,playId:'gp-'+post,ready:{'':{mode:'inline',url:'https://uqload.vc/e/abcdefghijkl'}}})),
 trending:[],archive:{version:1,count:cards.length}
}
const config=`
 const viewer={uid:'local-qa',getIdToken:async()=>'local-test'}
 window.firebase={initializeApp(options){const app={options,auth:()=>({
   app,currentUser:viewer,onAuthStateChanged(fn){queueMicrotask(()=>fn(viewer));return ()=>{}}
 })};return app}}
`
async function test(browser,mode){
 const errors=[]
 const p=await browser.newPage({viewport:{width:1440,height:940},timezoneId:'America/New_York',serviceWorkers:'block',reducedMotion:mode==='free'?'no-preference':'reduce'})
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>errors.push(e.message))
 let checks=0,loads=0
 const remaining=mode==='boundary'?4800:86400000
 await p.addInitScript(()=>{
   const Native=window.Audio
   window.Audio=function(){window.track=new Native();return window.track}
 })
 await p.route('**/*',async r=>{
   const url=new URL(r.request().url()),path=url.pathname
   if(url.origin===origin){
     if(path.includes('feste'))loads++
     return r.fulfill({path:join(__dirname,'..',path==='/'?'index.html':path)})
   }
   if(url.hostname==='www.gstatic.com')return r.fulfill({contentType:'text/javascript',body:path.includes('app-compat')?config:''})
   if(url.hostname==='aura-tv-cms.dev-ryzn.workers.dev'){
     const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}
     const json=data=>r.fulfill({json:data,headers})
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers})
     if(path==='/access'){
       checks++
       if(mode==='locked')return r.fulfill({json:{allowed:false,now:end,reason:'license'},status:403,headers})
       if(mode==='paid'||mode==='boundary'&&checks>1)return json({allowed:true,now:end,until:end+86400000})
       return json({allowed:true,free:true,now:end-remaining,until:end})
     }
     if(path==='/films')return json(listing)
     if(path==='/archive'&&url.searchParams.has('post'))return json({info:{description:'Trama della scheda'}})
     if(path==='/archive'){
       const start=url.searchParams.has('before')?1000000-Number(url.searchParams.get('before')):0
       const next=start+800
       return json({cards:cards.slice(start,next),next:next<cards.length?1000000-next:null})
     }
     if(path==='/stations')return json([{kind:'tv',title:'Canale',url:'https://example.org/canale.m3u8'}])
     return json({})
   }
   if(real&&url.hostname==='image.tmdb.org'&&url.protocol==='https:'){
     try{
       const image=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)})
       if(image.ok)return r.fulfill({contentType:'image/jpeg',body:Buffer.from(await image.arrayBuffer())})
     }catch{}
   }
   return r.abort()
 })
 await p.goto(origin+'/',{waitUntil:'domcontentloaded'})
 if(mode==='locked'){
   await p.waitForSelector('#license')
   assert.equal(await p.locator('#gateTitle').innerText(),'Attiva Aura+')
   assert.equal(loads,0)
 }else{
   await p.waitForSelector('#catalog .rail')
   if(mode==='free'||mode==='boundary'){
     await p.waitForSelector('#winterMusic')
     await p.waitForSelector('.holiday-row button[data-film]')
     if(mode==='boundary'){
       assert.equal(await p.locator('#winterSnow div').first().evaluate(e=>getComputedStyle(e).animationName),'none')
       await p.waitForSelector('#winterMusic',{state:'detached'})
       assert.equal(await p.locator('.holiday-row,#winterSnow,#winterTrim,link[href*="feste.css"]').count(),0)
       assert.equal(await p.evaluate(()=>track.paused&&!track.getAttribute('src')&&!auraSession.festive),true)
       await p.waitForTimeout(300)
       assert.ok(checks>1)
     }else{
       await p.waitForFunction(()=>archiveDone)
       if(real){
         assert.ok(await p.locator('.trending-row [data-film]').count()>=15)
         assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.holiday-row [data-film],.trending-row [data-film]')].every(b=>readyFilm(+b.dataset.film))))
         console.log('trend',await p.locator('.trending-row .rank').count(),'season',await p.locator('.holiday-row [data-film]').count())
       }else assert.equal(await p.locator('.holiday-row [data-film]').count(),5) // The sixth film is featured in the hero.
       for(const [width,height] of [[1440,940],[1024,768],[820,960],[691,800],[390,844],[320,640]]){
         await p.setViewportSize({width,height})
         const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
         const right=await p.locator('#account').evaluate(el=>el.getBoundingClientRect().right)
         console.log('viewport',width,'overflow',overflow,'margin',Math.round(width-right))
         if(real&&[1440,691,390,320].includes(width))await p.screenshot({path:'/tmp/feste-'+width+'.png'})
         assert.ok(right<=width&&overflow===0)
       }
       await p.setViewportSize({width:1440,height:940})
       if(await p.evaluate(()=>track.paused))await p.click('#winterMusic')
       await p.waitForFunction(()=>track.currentTime>0&&!track.paused)
       await p.click('#winterMusic')
       assert.equal(await p.evaluate(()=>track.paused),true)
       await p.click('#winterMusic')
       await p.waitForFunction(()=>!track.paused)
       await p.click('.holiday-row [data-film]')
       await p.waitForSelector('#story[open]')
       assert.equal(await p.evaluate(()=>track.paused),true)
       await p.click('#story .close')
       await p.waitForFunction(()=>!track.paused)
       if(real){
         await p.click('.trending-row [data-step="1"]')
         await p.waitForFunction(()=>document.querySelector('.trending-row .row').scrollLeft>0)
         await p.click('.trending-row [data-collection]')
         assert.ok(await p.locator('.grid [data-film]').count()>=15)
       }else{
         await p.click('.holiday-row [data-collection]')
         assert.equal(await p.locator('.grid [data-film]').count(),6)
       }
       assert.equal(await p.evaluate(()=>track.paused),true)
       console.log('collection',await p.innerText('#pageHeading'))
       await p.click('#top .navlogo')
       await p.waitForFunction(()=>!track.paused)
       await p.click('#top nav [data-nav="Film"]')
       assert.equal(await p.evaluate(()=>track.paused&&document.querySelector('#winterMusic').hidden),true)
       await p.click('#top .navlogo')
       await p.waitForFunction(()=>!track.paused)
       await p.click('#winterMusic')
       await p.reload({waitUntil:'domcontentloaded'})
       await p.waitForSelector('#winterMusic')
       assert.equal(await p.evaluate(()=>track.paused&&document.querySelector('#winterMusic').getAttribute('aria-pressed')==='false'),true)
     }
   }else{
     assert.equal(loads,0)
     assert.equal(await p.locator('#winterMusic,.holiday-row').count(),0)
   }
 }
 assert.deepEqual(errors,[])
 await p.close()
 console.log('PASS',mode)
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{for(const mode of (real?['free']:['paid','locked','boundary','free']))await test(b,mode)}
 finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
