// Run explicitly with Playwright. No fixtures, no routing, no alternate videos.
// CHROMIUM=/usr/bin/chromium node _tests/live-episode.cjs
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const title='Yellowjackets'
const episode='S1 E1'
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const page=await browser.newPage({acceptDownloads:false})
  page.setDefaultTimeout(45000)
  await page.goto('https://www.auratv.it/',{waitUntil:'domcontentloaded'})
  await page.locator('#find').click()
  await page.locator('#query').fill(title)
  await page.locator('#catalog .tile').filter({hasText:title}).first().click()
  assert.equal(await page.locator('#story').getAttribute('aria-label'),title)
  await page.selectOption('#season','1')
  const button=page.locator('#episodeBox [data-start]')
  assert.equal(await button.getAttribute('data-key'),episode)
  assert.equal(await page.locator('#story [data-player],#story iframe').count(),0)
  assert.match(await page.locator('.ep[data-key="S1 E1"] h3').innerText(),/Passato presente/)
  const response=page.waitForResponse(r=>{
    const url=new URL(r.url())
    return url.pathname==='/media'&&url.searchParams.get('key')===episode&&url.searchParams.get('variant')==='auto'
  })
  await button.click()
  const data=await (await response).json()
  await page.waitForFunction(()=>document.querySelector('#status button')||document.querySelector('#detail video').currentTime>0)
  assert.ok((await page.locator('#filmName').innerText()).includes(title+' · '+episode))
  assert.equal(await page.locator('#detail iframe').count(),0)
  console.log({title,episode,streams:data.streams.length,blocked:data.blocked,missing:data.missing,status:await page.locator('#status').innerText()})
  assert.ok(data.streams.length>0,'Nessun flusso diretto. Riproduzione non confermata.')
  const video=page.locator('#detail video:visible')
  await video.waitFor({timeout:20000})
  const sample=()=>video.evaluate(v=>({
    time:v.currentTime,duration:v.duration,paused:v.paused,width:v.videoWidth,
    frames:v.getVideoPlaybackQuality().totalVideoFrames
  }))
  const first=await sample()
  assert.ok(!first.paused,'È stato richiesto un secondo tocco.')
  for(let n=0;n<20;n++){
    await new Promise(resolve=>setTimeout(resolve,1000))
    const last=await sample()
    if(!last.paused&&last.width>0&&last.time-first.time>3&&last.frames-first.frames>24&&
       Number.isFinite(last.duration)&&last.duration>2400&&last.duration<4800){
     console.log({first,last})
     return
    }
  }
  throw Error('Avanzamento, fotogrammi o durata incompatibili con un episodio completo.')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
