// One Play gesture on a real published item. A landing page, iframe or promo cannot pass.
const {chromium,webkit,devices}=require('playwright')
const assert=require('node:assert/strict')
async function run(){
 const mobile=process.env.BROWSER==='webkit'
 const browser=mobile?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const page=await browser.newPage({...(mobile?devices['iPhone 14']:{}),acceptDownloads:false})
  const title=process.argv[2]||'The One About Matthew Perry'
  const episode=process.argv[3]||'S1 E1'
  let popups=0
  page.on('popup',tab=>{popups++;tab.close().catch(()=>{})})
  await page.goto('https://www.auratv.it/',{waitUntil:'domcontentloaded'})
  await page.locator('#find:visible,[data-nav="Cerca"]:visible').first().click()
  await page.locator('#query').fill(title)
  await page.locator('#catalog .tile').filter({hasText:title}).first().click()
  await page.locator('#season').waitFor()
  assert.equal(await page.locator('#story').getAttribute('aria-label'),title)
  const button=page.locator('#episodeBox [data-start]')
  assert.equal(await button.getAttribute('data-key'),episode)
  const reply=page.waitForResponse(r=>{
    const url=new URL(r.url())
    return r.request().method()==='POST'&&url.pathname==='/media'&&url.searchParams.get('key')===episode
  },{timeout:45000})
  if(mobile)await button.tap()
  else await button.click()
  const data=await (await reply).json()
  console.log({title,episode,match:data.matchStatus,languages:data.languages,streams:data.streams?.length,provider:data.playbackStatus,blocked:data.blocked,missing:data.missing})
  let first
  for(let n=0;n<45;n++){
   await page.waitForTimeout(1000)
   assert.equal(popups,0)
   assert.equal(page.context().pages().length,1)
   assert.equal(new URL(page.url()).origin,'https://www.auratv.it')
   assert.equal(await page.locator('#detail iframe').count(),0)
   if(await page.locator('#status button').count()){
     assert.equal(await page.evaluate(()=>Object.keys(historyTV).length),0)
     throw Error(await page.locator('#status').innerText())
   }
   const v=await page.locator('#detail video').evaluate(v=>({
     time:v.currentTime,width:v.videoWidth,duration:v.duration,paused:v.paused,
     frames:v.getVideoPlaybackQuality().totalVideoFrames
   }))
   if(!first)first=v
   if(v.width&&!v.paused&&Number.isFinite(v.duration)&&v.duration>2400&&v.duration<4800&&v.time-first.time>6&&v.frames-first.frames>100){
     console.log({title,episode,first,last:v})
     return
   }
  }
  throw Error('Episodio non confermato nel player interno.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
