// Run explicitly against the published application or a local integration server.
// All playback observations are from the application UI. No player simulation.
// CHROMIUM=/usr/bin/chromium node _tests/live-library.cjs [exact title...]
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'https://www.auratv.it'
assert.ok(origin==='https://www.auratv.it'||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
const mainTitle='The One About Matthew Perry'
async function check(page,film){
 const title=film.title
 const entry={title,episode:film.firstEpisode||'',verified:false,requests:0,popups:0,external:false,at:new Date().toISOString()}
 const start=Date.now()
 const popups=page.context().pages().length
 const popup=tab=>{entry.popups++;tab.close().catch(()=>{})}
 const navigation=frame=>{
   if(frame===page.mainFrame()&&!frame.url().startsWith(origin+'/'))entry.external=true
 }
 const monitor=async response=>{
  const u=new URL(response.url())
  if(response.request().method()!=='POST'||!u.pathname.endsWith('/media')||u.searchParams.get('id')!==film.playId)return
  entry.requests++
  entry.http=response.status()
  const data=await response.json().catch(()=>({}))
  entry.key=u.searchParams.get('key')
  entry.direct=data.streams?.length||0
  entry.providers=[...new Set((data.embeds||[]).map(x=>new URL(x).hostname))]
  for(const key of ['blocked','missing','maintenance','matchStatus','languages','playbackStatus','unavailable'])entry[key]=data[key]
 }
 page.on('response',monitor)
 page.on('popup',popup)
 page.on('framenavigated',navigation)
 try{
  await page.locator('#find').click()
  await page.locator('#query').fill(title)
  const cell=page.locator('#catalog .tile').filter({has:page.getByText(title,{exact:true})})
  await cell.first().click()
  await page.locator('#story[open]').waitFor()
  assert.equal(await page.locator('#story').getAttribute('aria-label'),title)
  const button=page.locator('#episodeBox [data-start]')
  if(entry.episode)await page.locator('#season').waitFor()
  assert.equal(await button.getAttribute('data-key'),entry.episode)
  await button.click()
  await page.locator('#detail[open]').waitFor()
  await page.waitForFunction(()=>document.querySelector('#status button')||document.querySelector('#detail video')?.currentTime>0,undefined,{timeout:60000})
  const verify=async()=>{
    assert.equal(new URL(page.url()).origin,origin)
    assert.equal(entry.external,false)
    assert.equal(entry.popups,0)
    assert.equal(page.context().pages().length,popups)
    assert.equal(await page.locator('#detail iframe').count(),0)
    assert.equal(await page.locator('#filmName').innerText(),[title,entry.episode].filter(Boolean).join(' · '))
  }
  await verify()
  if(await page.locator('#status button').count()){
    entry.message=(await page.locator('#status').innerText()).replace(/\s*Riprova$/,'')
    if(entry.requests)assert.equal(entry.key||'',entry.episode)
    return entry
  }
  const sample=()=>page.locator('#detail video').evaluate(v=>{
    const q=v.getVideoPlaybackQuality()
    return {time:v.currentTime,duration:v.duration,width:v.videoWidth,frames:q.totalVideoFrames-q.droppedVideoFrames,paused:v.paused}
  })
  const initial=await sample()
  entry.duration=initial.duration
  assert.ok(Number.isFinite(initial.duration)&&initial.duration>60&&initial.width>0)
  if(title===mainTitle)assert.ok(initial.duration>3000&&initial.duration<4200)
  entry.samples=[]
  for(const t of [0,initial.duration/2,initial.duration-30]){
    if(t)await page.locator('#detail video').evaluate((v,pos)=>{v.currentTime=pos},t)
    await page.waitForFunction(pos=>{
      const v=document.querySelector('#detail video')
      return !v.paused&&!v.seeking&&v.currentTime>=pos&&v.readyState>=2
    },t,{timeout:16000})
    const a=await sample()
    await page.waitForFunction(({time,frames})=>{
      const v=document.querySelector('#detail video')
      const q=v.getVideoPlaybackQuality()
      return !v.paused&&!v.seeking&&v.currentTime-time>3&&q.totalVideoFrames-q.droppedVideoFrames-frames>32
    },a,{timeout:17000})
    const b=await sample()
    assert.ok(b.time>t+2&&b.time<t+25&&b.width>0)
    entry.samples.push({position:t,elapsed:b.time-a.time,frames:b.frames-a.frames})
    await verify()
  }
  entry.verified=true
 }catch(e){
   entry.error=e.message.split('\n')[0].slice(0,120)
 }finally{
   entry.ms=Date.now()-start
   entry.redirected=entry.external||new URL(page.url()).origin!==origin
   entry.frameCount=await page.locator('#detail iframe').count().catch(()=>null)
   page.off('response',monitor)
   page.off('popup',popup)
   page.off('framenavigated',navigation)
   if(!entry.redirected){
     for(const id of ['detail','story']){
       const dialog=page.locator('#'+id+'[open]')
       if(await dialog.count()){
         await dialog.locator('.close').click({timeout:3000}).catch(()=>{})
         await dialog.waitFor({state:'hidden',timeout:3000}).catch(()=>{})
       }
     }
   }
 }
 return entry
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  async function open(){
   const page=await browser.newPage({acceptDownloads:false,viewport:{width:1280,height:720}})
   page.setDefaultTimeout(16000)
   await page.goto(origin,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>document.querySelector('#spot [data-start]'))
   return page
  }
  const first=await open()
  const films=await first.evaluate(()=>staffFilms.filter(m=>m.kind==='film').map(({title,playId,firstEpisode})=>({title,playId,firstEpisode})))
  const only=process.argv.slice(2)
  const queue=films.filter(m=>!only.length||only.includes(m.title)).sort((a,b)=>Number(b.title===mainTitle)-Number(a.title===mainTitle))
  assert.ok(queue.length&&(!only.length||queue.length===only.length))
  const results=[]
  async function worker(page){
   while(queue.length){
     const result=await check(page,queue.shift())
     results.push(result)
     console.log(JSON.stringify(result))
     if(result.error||result.redirected){await page.close();page=await open()}
     await page.waitForTimeout(600)
   }
  }
  const pages=queue.length>1?[first,await open()]:[first]
  await Promise.all(pages.map(worker))
  console.error(JSON.stringify({tested:results.length,verified:results.filter(x=>x.verified).length,errors:results.filter(x=>x.error).length}))
  if(results.some(x=>!x.verified))process.exitCode=1
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
