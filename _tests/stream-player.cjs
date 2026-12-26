// Controlled media only. Run after serving the checkout on 127.0.0.1:8210.
const {chromium}=require('playwright')
const {execFileSync}=require('node:child_process')
const {mkdtempSync,readFileSync,existsSync,writeFileSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,basename,extname}=require('node:path')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'http://127.0.0.1:8210'
const dir=mkdtempSync(join(tmpdir(),'aura-controlled-'))
function make(...args){
 execFileSync('ffmpeg',['-loglevel','error',...args],{cwd:dir})
}
async function run(){
 make('-f','lavfi','-i','testsrc2=size=160x90:rate=12','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','90',
   '-c:v','libx264','-preset','ultrafast','-g','24','-c:a','aac','-movflags','+faststart','full.mp4')
 make('-i','full.mp4','-c','copy','-t','30','clip.mp4')
 make('-i','full.mp4','-c','copy','-an','silent.mp4')
 make('-i','full.mp4','-c','copy','-f','hls','-hls_time','4','-hls_list_size','0','ts.m3u8')
 make('-i','full.mp4','-c','copy','-f','hls','-hls_segment_type','fmp4','-hls_time','4','-hls_list_size','0','frag.m3u8')
 make('-i','full.mp4','-c','copy','-f','dash','-seg_duration','4','dash.mpd')
 writeFileSync(join(dir,'broken.m3u8'),'#EXTM3U\n#EXT-X-TARGETDURATION:90\n#EXTINF:90,\ngone.ts\n#EXT-X-ENDLIST\n')
 for(const file of ['full.mp4','ts.m3u8','frag.m3u8','dash.mpd']){
   const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name','-of','json',file],{cwd:dir}))
   assert.ok(Number(info.format.duration)>=89)
   assert.deepEqual(info.streams.map(s=>s.codec_name).sort(),['aac','h264'])
   console.log('ffprobe',file,info.format.duration,'H.264 + AAC')
 }
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  const p=await b.newPage({viewport:{width:1280,height:720}})
  const issues=[],calls=[]
  p.on('pageerror',e=>issues.push(e.message))
  let links=[],wait=false,cancelled=false
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Range','Access-Control-Expose-Headers':'Content-Range','Accept-Ranges':'bytes'}
  const media='https://media.example.org/'
  p.on('requestfailed',req=>{if(req.url().includes('/media?id=show')&&req.method()==='POST')cancelled=true})
  await p.route('**/*',async r=>{
    const u=new URL(r.request().url()),file=basename(u.pathname)
    if(u.pathname==='/stations.json')return r.fulfill({json:[]})
    if(u.origin===origin)return r.continue()
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers})
    if(file==='films')return r.fulfill({headers,json:{films:[{title:'Controlled test',kind:'film',series:true,pending:true,playId:'show',firstEpisode:'S1 E1'}]}})
    if(file==='media'){
      calls.push('lookup')
      if(wait)return
      return r.fulfill({headers,json:{episodes:['S1 E1'],streams:links.map(x=>media+x)}})
    }
    if(u.origin+'/'!==media)return r.abort()
    calls.push(file)
    if(file==='slow.mp4')return
    if(file==='denied.m3u8')return r.fulfill({status:403,headers})
    if(file==='bad.m3u8'||file==='bad.mp4')return r.fulfill({headers,contentType:'text/html',body:'<html>not media</html>'})
    if(!existsSync(join(dir,file)))return r.fulfill({status:404,headers})
    const contentType=({'.m3u8':'application/vnd.apple.mpegurl','.mpd':'application/dash+xml','.ts':'video/mp2t','.m4s':'video/iso.segment'})[extname(file)]||'video/mp4'
    const body=readFileSync(join(dir,file))
    const range=r.request().headers().range?.match(/bytes=(\d+)-(\d*)/)
    if(!range)return r.fulfill({headers,contentType,body})
    const start=+range[1],end=Math.min(+range[2]||body.length-1,body.length-1)
    return r.fulfill({status:206,headers:{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+body.length},contentType,body:body.subarray(start,end+1)})
  })
  await p.goto(origin)
  const click=async list=>{
    links=list
    calls.length=0
    await p.locator('#spot [data-start]').first().click({timeout:5000})
  }
  const close=async()=>{
    await p.mouse.move(30,40)
    await p.locator('#detail .close').click({timeout:4000})
    await p.waitForFunction(()=>!detail.open&&!activeVideo&&playbackController.signal.aborted&&!v.hasAttribute('src')&&v.paused&&v.networkState===0,null,{timeout:3500})
    assert.equal(p.context().pages().length,1)
    assert.equal(await p.locator('#detail iframe').count(),0)
    assert.equal(new URL(p.url()).origin,origin)
  }
  for(const file of ['full.mp4','ts.m3u8','frag.m3u8','dash.mpd']){
    await click([file])
    await p.waitForFunction(()=>!!activeVideo&&v.currentTime>0.3||!!document.querySelector('#status button'),null,{timeout:20000})
    const state=await p.evaluate(()=>({failures:playSession.failures,format:activeVideo?.stream.format,duration:v.duration}))
    console.log('start',file,state)
    assert.ok(state.duration>89&&state.duration<91)
    for(const pos of [0,45,84]){
      const frames=await p.evaluate(n=>{if(n)v.currentTime=n;return v.getVideoPlaybackQuality().totalVideoFrames},pos)
      await p.waitForFunction(({pos,frames})=>!v.paused&&!v.seeking&&!v.error&&v.currentTime>pos+.5&&v.currentTime<pos+6&&v.getVideoPlaybackQuality().totalVideoFrames>frames+3,{pos,frames},{timeout:12000})
    }
    await close()
    await p.evaluate(()=>{historyTV={}})
    console.log('seek, frames, close OK',file)
  }
  await click(['clip.mp4','denied.m3u8','bad.m3u8','full.mp4'])
  await p.waitForFunction(()=>activeVideo?.stream.url.endsWith('/full.mp4')&&v.currentTime>.4)
  assert.ok(await p.evaluate(()=>playSession.failures.includes('short')))
  assert.equal(calls.filter(x=>x==='denied.m3u8').length,1)
  await close()
  console.log('clip, denied, bad manifest → MP4 OK')
  await click(['full.mp4','ts.m3u8'])
  await p.waitForFunction(()=>activeVideo&&v.currentTime>.4)
  const first=await p.evaluate(()=>{const url=activeVideo.stream.url;v.dispatchEvent(new Event('error'));return url})
  await p.waitForFunction(url=>activeVideo&&activeVideo.stream.url!==url&&v.currentTime>.4,first)
  await close()
  console.log('fallback after playback error OK')
  await click(['broken.m3u8'])
  await p.locator('#status button').waitFor({timeout:18000})
  assert.ok(calls.includes('gone.ts'))
  assert.equal(calls.filter(x=>x==='lookup').length,1)
  await close()
  console.log('missing segment, exhaustion OK')
  const failures=await p.evaluate(async base=>{
    const {probe}=await import('./stream-player.mjs?v=39')
    const result=[]
    for(const file of ['bad.mp4','clip.mp4','silent.mp4','slow.mp4','full.mp4?exp=1100000000']){
      const player=await probe(base+file,{inspect:file!=='slow.mp4',expectedAudio:true,valid:s=>s>60,timeout:file==='slow.mp4'?300:6000,report:a=>result.push(a.state)})
      player?.stop()
    }
    return result
  },media)
  assert.deepEqual(failures,['type','short','audio','timeout','expired'])
  console.log('staff probe',failures)
  wait=true
  await click(['full.mp4'])
  await p.waitForTimeout(300)
  assert.ok(calls.includes('lookup'))
  await close()
  await p.waitForTimeout(500)
  assert.equal(cancelled,true)
  assert.deepEqual(issues,[])
  console.log('outstanding lookup cancelled OK')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>rmSync(dir,{recursive:true,force:true}))
