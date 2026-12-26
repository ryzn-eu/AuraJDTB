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
  await page.locator('#catalog .tile').filter({hasText:title}).first().click()
  assert.equal(await page.locator('#storyInfo h2').innerText(),title)
  const episodes=page.getByLabel('Stagione ed episodio')
  await episodes.waitFor()
  if(await episodes.locator('option:checked').innerText()!==episode)await episodes.selectOption({label:episode})
  await page.waitForFunction(()=>document.querySelector('#episodeBox button'))
  assert.equal(await episodes.locator('option:checked').innerText(),episode)
  const choices=await page.locator('#episodeBox [data-start]').evaluateAll(buttons=>buttons.map(button=>({
   label:button.textContent,verification:!!button.dataset.player&&new URL(button.dataset.player).hostname==='safego.cc'
  })))
  console.log(title,episode,choices)
  const selected=choices.findIndex(option=>!option.verification)
  assert.ok(selected>=0,'Nessun flusso o player avviabile senza verifica. Riproduzione non confermata.')
  await page.locator('#episodeBox [data-start]').nth(selected).click()
  assert.ok((await page.locator('#filmName').innerText()).includes(title+' · '+episode))
  const frame=page.locator('#externalPlayer')
  const video=await frame.count()?page.frameLocator('#externalPlayer').locator('video:visible').first():page.locator('#detail video:visible')
  await video.waitFor({timeout:20000})
  const sample=()=>video.evaluate(v=>({
    time:v.currentTime,duration:v.duration,paused:v.paused,width:v.videoWidth,
    frames:v.getVideoPlaybackQuality().totalVideoFrames
  }))
  const first=await sample()
  if(first.paused)await video.click()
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
