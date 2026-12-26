// Run explicitly against the published application or a local integration server.
// All playback observations are from the application UI. No player simulation.
// CHROMIUM=/usr/bin/chromium node _tests/live-library.cjs [exact title...]
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'https://www.auratv.it'
assert.ok(origin==='https://www.auratv.it'||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
let local
const mainTitle='The One About Matthew Perry'
async function check(page,film){
 const title=film.title
 const entry={title,episode:film.firstEpisode||'',verified:false,requests:0,popups:0,external:false,at:new Date().toISOString()}
 const ids=[film.playId,...film.alternateIDs||[]]
 entry.available=ids.length
 entry.resolvers=[]
 entry.transfers=[]
 const cdp=await page.context().newCDPSession(page)
 const codecs=new Set()
 cdp.on('Media.playerPropertiesChanged',({properties})=>{
   for(const prop of properties.filter(x=>['kVideoTracks','kAudioTracks'].includes(x.name))){
     try{for(const t of JSON.parse(prop.value))if(/^[\w. -]{1,24}$/.test(t.codec))codecs.add(t.codec)}catch{}
   }
 })
 await cdp.send('Media.enable')
 const start=Date.now()
 const popups=page.context().pages().length
 const popup=tab=>{entry.popups++;tab.close().catch(()=>{})}
 const navigation=frame=>{
   if(frame===page.mainFrame()&&!frame.url().startsWith(origin+'/'))entry.external=true
 }
 const monitor=async response=>{
  const u=new URL(response.url())
  if(response.request().resourceType()==='media'||/\.uqload\.vc$/.test(u.hostname)||/\.(?:m3u8|ts|m4s|mpd)$/.test(u.pathname)){
    const type=response.headers()['content-type']?.split(';')[0]
    const transfer={host:u.hostname,http:response.status(),type}
    if(!type?.startsWith('image/')&&!entry.transfers.some(t=>t.host===transfer.host&&t.http===transfer.http&&t.type===type))entry.transfers.push(transfer)
  }
  if(response.request().method()!=='POST'||u.pathname!=='/media'||!ids.includes(u.searchParams.get('id')))return
  entry.requests++
  entry.http=response.status()
  const data=await response.json().catch(()=>({}))
  entry.key=u.searchParams.get('key')
  entry.resolvers.push({source:ids.indexOf(u.searchParams.get('id'))+1,http:response.status(),key:entry.key,
    hosts:(data.streams||[]).map(x=>new URL(x).hostname),embeds:[...new Set((data.embeds||[]).map(x=>new URL(x).hostname))],provider:data.provider,extractor:data.extractor,status:data.playbackStatus,externalPlayer:data.externalPlayer,
    blocked:data.blocked,missing:data.missing,unavailable:data.unavailable})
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
  await page.waitForFunction(()=>!sheetState.loading)
  if(!entry.episode&&(film.series||await page.locator('#story .ep[data-key]').count()))entry.episode=await page.locator('#story .ep[data-key]').first().getAttribute('data-key',{timeout:3500})||''
  if((film.series||entry.episode)&&process.env.AURA_REQUIRE_E1)assert.equal(entry.episode,'S1 E1')
  if(entry.episode)await page.locator('#season').waitFor()
  assert.equal(await button.getAttribute('data-key'),entry.episode)
  await button.click()
  await page.locator('#detail[open]').waitFor()
  await page.waitForFunction(()=>document.querySelector('#status button,#inlineFilm')||document.querySelector('#detail video')?.currentTime>0,undefined,{timeout:60000})
  let surface=page
  const inline=page.locator('#inlineFilm')
  if(await inline.count()){
    entry.embedded=true
    assert.match(await inline.getAttribute('src'),/^https:\/\/uqload\.vc\/e\//)
    assert.equal(await inline.getAttribute('sandbox'),'allow-scripts allow-forms allow-same-origin allow-presentation')
    const form=page.frameLocator('#inlineFilm').locator('form[action="/dl"] button')
    await form.click({timeout:10000})
    const frame=await (await inline.elementHandle()).contentFrame()
    await frame.waitForFunction(()=>document.querySelector('video')?.currentTime>0,undefined,{timeout:20000})
    assert.equal(new URL(frame.url()).origin,'https://uqload.vc')
    surface=frame
  }
  const media=surface.locator(entry.embedded?'video':'#detail video').first()
  const verify=async()=>{
    assert.equal(new URL(page.url()).origin,origin)
    assert.equal(entry.external,false)
    assert.equal(entry.popups,0)
    assert.equal(page.context().pages().length,popups)
    assert.equal(await page.locator('#detail iframe').count(),entry.embedded?1:0)
    assert.equal(await page.locator('#filmName').innerText(),[title,entry.episode].filter(Boolean).join(' · '))
  }
  await verify()
  if(await page.locator('#status button').count()){
    entry.states=await page.evaluate(()=>typeof playSession!=='undefined'?playSession?.failures:undefined)
    entry.message=(await page.locator('#status').innerText()).replace(/\s*Riprova$/,'')
    if(entry.requests)assert.equal(entry.key||'',entry.episode)
    return entry
  }
  const sample=()=>media.evaluate(v=>{
    const q=v.getVideoPlaybackQuality()
    return {time:v.currentTime,duration:v.duration,width:v.videoWidth,frames:q.totalVideoFrames-q.droppedVideoFrames,paused:v.paused,audioBytes:v.webkitAudioDecodedByteCount,subtitles:v.textTracks.length,error:v.error?.code}
  })
  const initial=await sample()
  entry.duration=initial.duration
  entry.initial=initial
  if(entry.embedded)assert.ok(initial.duration>3600)
  assert.ok(Number.isFinite(initial.duration)&&initial.duration>60&&initial.width>0)
  if(title===mainTitle)assert.ok(initial.duration>3000&&initial.duration<4200)
  entry.samples=[]
  for(const t of [0,initial.duration/2,initial.duration-30]){
    if(t)await media.evaluate((v,pos)=>{v.currentTime=pos},t)
    await surface.waitForFunction(pos=>{
      const v=document.querySelector('#detail video')||document.querySelector('video')
      return !v.paused&&!v.seeking&&v.currentTime>=pos&&v.readyState>=2
    },t,{timeout:16000})
    const a=await sample()
    await surface.waitForFunction(({time,frames})=>{
      const v=document.querySelector('#detail video')||document.querySelector('video')
      const q=v.getVideoPlaybackQuality()
      return !v.paused&&!v.seeking&&v.currentTime-time>3&&q.totalVideoFrames-q.droppedVideoFrames-frames>32
    },a,{timeout:17000})
    const b=await sample()
    assert.ok(!b.error&&b.time>t+2&&b.time<t+25&&b.width>0)
    assert.ok(b.audioBytes>a.audioBytes)
    entry.samples.push({position:t,elapsed:b.time-a.time,frames:b.frames-a.frames,audioBytes:b.audioBytes-a.audioBytes})
    await verify()
  }
  entry.verified=true // Three samples only, never a full viewing.
 }catch(e){
   entry.error=e.message.split('\n')[0].replace(/https?:\S+/g,'[url]').slice(0,120)
 }finally{
   entry.codecs=entry.transfers.length||entry.duration?[...codecs]:[]
   await cdp.detach().catch(()=>{})
   if(local)entry.diagnostics=local.attempts(ids)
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
         if(id==='detail')await page.mouse.move(40,40)
         await dialog.locator('.close').click({timeout:2500}).catch(()=>page.keyboard.press('Escape'))
         await dialog.waitFor({state:'hidden',timeout:3000}).catch(()=>{})
       }
     }
     entry.closed=await page.waitForFunction(()=>!document.querySelector('#inlineFilm')&&!detail.open&&playing===-1&&v.paused&&!v.hasAttribute('src')&&v.networkState===0&&(typeof attempts==='undefined'?!activeVideo:!attempts.size)&&!!playbackController?.signal.aborted,null,{timeout:2500}).then(()=>true,()=>false)
     if(!entry.closed)entry.verified=false
   }
 }
 return entry
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  if(process.env.AURA_LOCAL_CATALOG)local=await require('./local-worker.cjs')(browser,origin,process.env.AURA_LOCAL_CATALOG)
  async function open(){
   const page=await browser.newPage({acceptDownloads:false,viewport:{width:1280,height:720}})
   if(local)await local.attach(page)
   page.setDefaultTimeout(16000)
   await page.goto(origin,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>document.querySelector('#spot [data-start]'))
   return page
  }
  const first=await open()
  const films=await first.evaluate(()=>staffFilms.filter(m=>m.kind==='film').map(({title,playId,firstEpisode,series,alternateIDs})=>({title,playId,firstEpisode,series,alternateIDs})))
  const only=process.argv.slice(2)
  const queue=films.filter(m=>!only.length||only.includes(m.title)).sort((a,b)=>Number(b.title===mainTitle)-Number(a.title===mainTitle))
  for(const title of only.filter(t=>!films.some(f=>f.title===t))){
    console.log(JSON.stringify({title,absent:true}))
    process.exitCode=1
  }
  if(!queue.length)return
  const results=[]
  async function worker(page){
   while(queue.length){
     const result=await check(page,queue.shift())
     results.push(result)
     console.log(JSON.stringify(result))
     if(result.error||result.redirected||!result.closed){await page.close();page=await open()}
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
