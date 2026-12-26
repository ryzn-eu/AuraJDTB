// Run with Playwright and a local HTTP server serving the project root.
// Only local files and synthetic playback metadata are used.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'http://127.0.0.1:8210'
const channel='https://beamstream.gg/76639a48-3792-464d-b309-66497d7ccd54'
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const p=await b.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
  const channelTag='<iframe src="'+channel+'"></iframe>'
  let manifest=channelTag,id='a'.repeat(32),loaded=0
  const headers={'Access-Control-Allow-Origin':'*'}
  const issues=[]
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',r=>{
   const url=r.request().url()
   if(url.endsWith('/stations.json'))return r.fulfill({json:[]})
   if(url==='https://aura-tv-cms.dev-ryzn.workers.dev/films')return r.fulfill({json:{films:[
     {title:'Test film',url:'https://example.org/a.mp4',director:'Regista',kind:'film'},
     {title:'Test TV',url:'https://example.org/tv.m3u8',kind:'tv'}
   ]},headers})
   if(url.startsWith(origin+'/'))return r.continue()
   if(url.startsWith(channel+'/embed/')){loaded++;return r.fulfill({contentType:'text/html',body:'<p>Test video</p>'})}
   if(url.startsWith('https://raw.githubusercontent.com/ryzn-eu/hubsoft-ios/main/ipa/beam.html?t='))return r.fulfill({body:manifest,headers})
   if(url==='https://aura-tv-live.dev-ryzn.workers.dev/status')return r.fulfill({json:{live:!!id,id},headers})
   return r.abort()
  })
  await p.addInitScript(()=>{
    const pad={axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false})),connected:true}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
    window.press=async n=>{
      pad.buttons[n].pressed=true
      await new Promise(resolve=>requestAnimationFrame(resolve))
      pad.buttons[n].pressed=false
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }
  })
  await p.goto(origin)
  await p.waitForFunction(()=>liveState==='on'&&values.length===2)
  assert.equal(await p.locator('.tile').count(),0) // The only film is already in the hero.
  await p.evaluate(()=>press(13))
  assert.ok(await p.evaluate(()=>document.activeElement.matches('#spot .primary')))
  await p.click('nav [data-live]')
  const check=code=>p.waitForFunction(token=>document.querySelector('#screenBox iframe')?.src.endsWith('/'+token),code)
  await check(id)
  const update=()=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await update()
  await p.waitForTimeout(140)
  assert.equal(loaded,1)
  id='b'.repeat(32);await update();await check(id)
  const manual='d'.repeat(32)
  manifest='<iframe src="'+channel+'/embed/'+manual+'?test=1" onload="throw 1"></iframe>'
  await update();await check(manual)
  manifest='<iframe src="https://invalid.example/embed/'+manual+'"></iframe>'
  await update();await check(id)
  manifest=channelTag;id=null;await update()
  await p.waitForFunction(()=>liveState==='off'&&!document.querySelector('#screenBox iframe'))
  id='c'.repeat(32);await update();await check(id)
  await p.evaluate(()=>press(1))
  await p.waitForFunction(()=>!liveBox.open&&!document.querySelector('#screenBox iframe'))
  await p.evaluate(()=>press(5))
  assert.ok(await p.evaluate(()=>document.activeElement.matches('#spot [data-start]')))
  await p.keyboard.press('ArrowRight')
  assert.ok(await p.evaluate(()=>document.activeElement.matches('#spot [data-film]')))
  await p.keyboard.press('ArrowRight')
  assert.ok(await p.evaluate(()=>document.activeElement.matches('#spot [data-save]')))
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Enter')
  await p.click('#story [data-save]')
  await p.keyboard.press('Escape')
  await p.click('nav [data-nav="La mia lista"]')
  assert.equal(await p.locator('.tile').count(),1)
  await p.click('#find')
  await p.locator('#query').fill('Regista')
  assert.equal(await p.locator('.tile').count(),1)
  const updated=await p.evaluate(()=>{
    const title='Yellowjackets',playId=posterIndex[title].poster.split('/').pop().split('.')[0]
    const before=values.length
    const original={kind:'film',title,pending:true,playId,poster:posterIndex[title].sourcePoster}
    includeFilms([original])
    const first=additions.get(before)
    includeFilms([{...original,poster:'https://image.tmdb.org/t/p/w185/next.jpg'}])
    const second=additions.get(before+1)
    return {first:first.poster,second:second.poster,same:first.id===second.id}
  })
  assert.ok(updated.same)
  assert.match(updated.first,/^assets\/posters\//)
  assert.match(updated.second,/\/cover\?id=.+&v=next.jpg$/)
  assert.deepEqual(issues,[])
  console.log('Manifest overrides, updates, offline recovery, gamepad, keyboard and list OK')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)})
