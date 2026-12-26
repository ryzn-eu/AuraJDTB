// Explicit production check. Uses the real catalog and clicks the provider's Play button once.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const page=await browser.newPage({acceptDownloads:false})
  const title=process.argv[2]||'The One About Matthew Perry'
  await page.goto('https://www.auratv.it/',{waitUntil:'domcontentloaded'})
  await page.locator('#find').click()
  await page.locator('#query').fill(title)
  await page.locator('#catalog .tile').filter({hasText:title}).first().click()
  await page.locator('#episodeBox [data-start][data-key="S1 E1"]').click()
  const frame=page.locator('#detail iframe.externalPlayer')
  await frame.waitFor()
  assert.match(await frame.getAttribute('src'),/^https:\/\/uqload\.vc\/e\//)
  const permissions=(await frame.getAttribute('sandbox')).split(' ')
  assert.ok(permissions.includes('allow-forms'))
  assert.ok(!permissions.some(p=>/popups|top-navigation|downloads/.test(p)))
  const inner=page.frameLocator('#detail iframe.externalPlayer')
  await inner.locator('#vid_play').click()
  const video=inner.locator('video').first()
  await video.waitFor({state:'attached'})
  const sample=()=>video.evaluate(v=>({time:v.currentTime,width:v.videoWidth,duration:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames}))
  const first=await sample()
  for(let n=0;n<40;n++){
   await page.waitForTimeout(1000)
   const last=await sample()
   if(last.width&&Number.isFinite(last.duration)&&last.duration>600&&last.time-first.time>6&&last.frames-first.frames>100){
    console.log(title,first,last)
    await page.locator('#detail .close').click()
    await frame.waitFor({state:'detached'})
    return
   }
  }
  throw Error('Episode did not advance')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
