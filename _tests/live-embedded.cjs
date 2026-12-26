// One Play gesture, one tab, no embedded player in Aura. Run explicitly against production.
// BROWSER=webkit node _tests/live-embedded.cjs 'The One About Matthew Perry'
const {chromium,webkit,devices}=require('playwright')
const assert=require('node:assert/strict')
async function run(){
 const mobile=process.env.BROWSER==='webkit'
 const browser=mobile?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const page=await browser.newPage({...(mobile?devices['iPhone 14']:{}),acceptDownloads:false})
  const title=process.argv[2]||'The One About Matthew Perry'
  let popups=0
  page.on('popup',tab=>{popups++;tab.close().catch(()=>{})})
  await page.goto('https://www.auratv.it/',{waitUntil:'domcontentloaded'})
  await page.locator('#find:visible,[data-nav="Cerca"]:visible').first().click()
  await page.locator('#query').fill(title)
  await page.locator('#catalog .tile').filter({hasText:title}).first().click()
  const button=page.locator('#episodeBox [data-start]')
  const episode=await button.getAttribute('data-key')
  if(mobile)await button.tap()
  else await button.click()
  const first=new Map()
  for(let n=0;n<45;n++){
   await page.waitForTimeout(1000)
   assert.equal(popups,0)
   assert.equal(page.context().pages().length,1)
   const host=new URL(page.url()).hostname
   assert.ok(['www.auratv.it','vixsrc.to'].includes(host))
   if(host==='www.auratv.it')assert.equal(await page.locator('#detail iframe').count(),0)
   for(const frame of page.frames()){
    if(frame!==page.mainFrame()&&!frame.url().startsWith('https://vixsrc.to/'))continue
    const sample=await frame.locator('video').evaluateAll(vs=>vs.map(v=>({
     time:v.currentTime,width:v.videoWidth,duration:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames
    }))).catch(()=>[])
    for(const v of sample){
     if(!first.has(frame))first.set(frame,v)
     const start=first.get(frame)
     if(v.width&&Number.isFinite(v.duration)&&v.duration>600&&v.time-start.time>6&&v.frames-start.frames>100){
      console.log(title,episode,host,v)
      return
     }
    }
   }
  }
  throw Error('Playback not confirmed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
