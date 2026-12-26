// Run against the local site with Playwright, Chromium and ffmpeg.
const {chromium}=require('playwright')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'http://127.0.0.1:8210'
const makeVideo=seconds=>execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=s=160x90:r=5','-f','lavfi','-i','anullsrc=r=16000:cl=mono','-c:a','libopus','-t',String(seconds),'-c:v','libvpx','-f','webm','-live','0','-'])
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  const p=await b.newPage()
  const headers={'Access-Control-Allow-Origin':'*'}
  const calls=[]
  const clips={primary:makeVideo(30),backup:makeVideo(120)}
  await p.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.pathname==='/stations.json')return r.fulfill({json:[]})
   if(url.origin===origin)return r.continue()
   if(url.pathname==='/films')return r.fulfill({headers,json:{films:[{title:'Serie',kind:'film',pending:true,playId:'primary',alternateIDs:['backup'],series:true,firstEpisode:'S1 E1'}]}})
   if(url.pathname==='/media'){
    const id=url.searchParams.get('id')
    if(r.request().method()==='POST')calls.push([id,url.searchParams.get('key')])
    return r.fulfill({headers,json:{episodes:['S1 E1'],streams:['https://example.org/'+id+'.webm']}})
   }
   if(url.hostname==='example.org')return r.fulfill({contentType:'video/webm',body:clips[url.pathname.slice(1,-5)]})
   return r.abort()
  })
  await p.goto(origin)
  await p.evaluate(()=>{
   window.playbackLabels=[]
   const status=document.querySelector('#status')
   new MutationObserver(()=>window.playbackLabels.push(status.textContent)).observe(status,{childList:true,subtree:true,characterData:true})
  })
  await p.locator('#spot [data-start]').first().click({timeout:6000})
  await p.waitForFunction(()=>document.querySelector('#detail video')?.currentTime>0.3,null,{timeout:10000})
  assert.deepEqual(calls.sort(),[['backup','S1 E1'],['primary','S1 E1']])
  assert.match(await p.locator('#detail video').evaluate(v=>v.currentSrc),/backup\.webm$/)
  assert.equal(await p.locator('#detail iframe').count(),0)
  assert.equal(p.context().pages().length,1)
  assert.ok((await p.evaluate(()=>window.playbackLabels)).every(label=>['','Caricamento…','Premi ▶ per avviare.'].includes(label)))
  console.log('Second published source plays after preview rejection')
 }finally{await b.close()}
})()
