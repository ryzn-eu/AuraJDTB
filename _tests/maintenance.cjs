// Run with the project served locally. No live player or catalog requests.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'http://127.0.0.1:8210'
const uq='https://uqload.vc/e/abcdefghijkl'
const alternative='https://vixsrc.to/tv/123/1/1/'
const second='https://mload.cam/?v=ValidId12'
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const ctx=await b.newContext({viewport:{width:375,height:720},hasTouch:true})
  const p=await ctx.newPage()
  const headers={'Access-Control-Allow-Origin':'*'}
  let embeds=[uq,second,'https://vixsrc.to.invalid/tv/123/1/1/']
  await ctx.route('**/*',r=>{
   const url=r.request().url()
   if(url===origin+'/stations.json')return r.fulfill({json:[]})
   if(url.startsWith(origin+'/'))return r.continue()
   if(url.endsWith('/films'))return r.fulfill({headers,json:{films:[{title:'Serie',kind:'film',pending:true,playId:'test',series:true,firstEpisode:'S1 E1'}]}})
   if(url.includes('/media?'))return r.fulfill({headers,json:{episodes:['S1 E1'],streams:[],embeds,maintenance:true}})
   if(url===alternative)return r.fulfill({contentType:'text/html',body:'Episode'})
   return r.abort()
  })
  p.setDefaultTimeout(7500)
  await p.goto(origin)
  await p.waitForFunction(()=>values.length===1)
  await p.locator('#spot [data-start]').first().tap()
  await p.locator('#status button').waitFor()
  assert.equal(await p.locator('#status').textContent(),'Video in manutenzione. Riprova')
  assert.equal(await p.locator('#detail iframe').count(),0)
  assert.equal(ctx.pages().length,1)
  assert.equal(await p.evaluate(()=>document.fullscreenElement?.id),'movieStage')
  await p.locator('#detail .close').click()
  await p.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#detail').open)
  embeds=[alternative]
  await p.locator('#spot [data-start]').first().tap()
  await p.locator('#status button').waitFor()
  assert.equal(new URL(p.url()).origin,origin)
  assert.equal(await p.locator('#detail iframe').count(),0)
  assert.equal(await p.evaluate(()=>validDuration(0,30)),false)
  assert.equal(await p.evaluate(()=>Object.keys(historyTV).length),0)
  assert.equal(ctx.pages().length,1)
  console.log('Fullscreen, maintenance, short-clip rejection and close OK')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
