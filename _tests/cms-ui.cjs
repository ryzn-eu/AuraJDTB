const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.AURA_TEST_ORIGIN||'http://127.0.0.1:8210'
const {DatabaseSync}=require('node:sqlite')
const {readFileSync}=require('node:fs')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 const mod=await import('../_worker/cms.mjs')
 const memory=new DatabaseSync(':memory:')
 memory.exec(readFileSync('_worker/schema.sql','utf8'))
 const DB={prepare(sql){
  const stmt=memory.prepare(sql)
  let args=[]
  return {bind(...arr){args=arr;return this},all(){return {results:stmt.all(...args)}},first(){return stmt.get(...args)},run(){return stmt.run(...args)}}
 }}
 try{
  const p=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'})
  const issues=[]
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',async r=>{
    const url=new URL(r.request().url())
    if(url.origin===origin)return r.continue()
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization'}
    if(url.hostname==='www.gstatic.com')return r.fulfill({contentType:'text/javascript',body:'window.firebase={initializeApp(){},database:()=>({}),auth:()=>({onAuthStateChanged:f=>f({emailVerified:true,email:"dev@infohorizon.it",getIdToken:async()=>"test"})})}'})
    if(url.hostname!=='aura-tv-cms.dev-ryzn.workers.dev')return r.abort()
    if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204})
    if(url.pathname==='/films'){
      const res=await mod.default.fetch(new Request(url),{DB},{waitUntil(){}})
      return r.fulfill({json:await res.json(),headers})
    }
    const result=await mod.manage(DB,url.pathname.split('/').pop(),r.request().postDataJSON())
    return r.fulfill({json:result,headers})
  })
  await p.goto(origin+'/cms/')
  await p.locator('#workspace').waitFor()
  await p.fill('#name','Test M3U')
  await p.fill('#source','#EXTM3U\n#EXTINF:-1 group-title="Cinema",Prova 2026\nhttps://media.example.org/video.mp4')
  await p.click('#import [type=submit]')
  await p.locator('#save').waitFor()
  assert.match(await p.locator('#count').textContent(),/1 film/)
  await p.click('#save')
  await p.getByText('Bozza privata',{exact:true}).waitFor()
  p.on('dialog',d=>d.accept())
  await p.getByText('Pubblica',{exact:true}).click()
  await p.getByText('Pubblicata',{exact:true}).waitFor()
  await p.getByText('Vedi titoli',{exact:true}).click()
  assert.ok((await p.locator('#sources li').textContent()).includes('Prova 2026'))
  await p.setViewportSize({width:390,height:844})
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
  await p.goto(origin+'/?film')
  await p.getByText('Prova 2026',{exact:true}).waitFor()
  await p.goto(origin+'/cms/')
  await p.getByText('Ritira',{exact:true}).click()
  await p.getByText('Bozza privata',{exact:true}).waitFor()
  await p.goto(origin+'/?film')
  assert.equal(await p.locator('.tile').count(),11)
  assert.deepEqual(issues,[])
  console.log('Private preview → publish → Film → withdraw OK on local test data')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)})
