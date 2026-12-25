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
    if(url.pathname==='/stations.json')return r.fulfill({json:[]})
    if(url.pathname==='/stations')return r.abort()
    if(url.origin===origin)return r.continue()
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization'}
    if(url.hostname==='www.gstatic.com')return r.fulfill({contentType:'text/javascript',body:`
      window.firebase=window.firebase||(()=>{
        const user={emailVerified:false,email:'dev@infohorizon.it',getIdToken:async()=>'test'}
        let change
        const staff={
          async setPersistence(mode){if(mode!=='session')throw Error('wrong persistence')},
          onAuthStateChanged(f){change=f;f(sessionStorage.staff?user:null)},
          async signInWithEmailAndPassword(email,password){
            if(email!==user.email||password!=='local-fixture')throw Error('wrong input')
            sessionStorage.staff='1';await change(user)
          },
          async signOut(){delete sessionStorage.staff;await change(null)}
        }
        const auth=()=>({currentUser:sessionStorage.listener?user:null,onAuthStateChanged:f=>f(sessionStorage.listener?user:null)})
        auth.Auth={Persistence:{SESSION:'session'}}
        return {apps:[{}],auth,database:()=>({}),initializeApp:(config,name)=>({auth:()=>name==='aura-tv-staff'?staff:null})}
      })()
    `})
    if(url.hostname!=='aura-tv-cms.dev-ryzn.workers.dev')return r.abort()
    if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204})
    if(url.pathname==='/films'){
      const res=await mod.default.fetch(new Request(url),{DB},{waitUntil(){}})
      return r.fulfill({json:await res.json(),headers})
    }
    const result=await mod.manage(DB,url.pathname.split('/').pop(),r.request().postDataJSON())
    return r.fulfill({json:result,headers})
  })
  await p.goto(origin)
  await p.getByRole('link',{name:'Staff',exact:true}).click()
  await p.waitForURL(origin+'/cms/')
  assert.equal(await p.locator('#workspace').isVisible(),false)
  assert.equal(await p.locator('#google').count(),0)
  await p.fill('#credentials [name=email]','dev@infohorizon.it')
  await p.fill('#credentials [name=password]','local-fixture')
  await p.click('#credentials button')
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
  assert.equal(await p.locator('.tile').count(),0)
  await p.goto(origin+'/cms/')
  await p.click('[data-kind=tv]')
  await p.fill('#name','Test TV')
  await p.fill('#source','#EXTM3U\n#EXTINF:-1 group-title="Cinema",Canale TV\nhttps://media.example.org/canale.m3u8')
  await p.click('#import [type=submit]')
  await p.locator('#save').waitFor()
  await p.click('#save')
  const row=p.locator('article').filter({hasText:'Test TV'})
  await row.getByText('Pubblica',{exact:true}).click()
  await row.getByText('Pubblicata',{exact:true}).waitFor()
  await p.goto(origin)
  await p.locator('.tile').filter({hasText:'Canale TV'}).waitFor()
  assert.equal(await p.locator('#dots button').count(),2)
  await p.click('[data-nav="Film"]')
  assert.equal(await p.locator('.tile').count(),0)
  await p.click('nav [data-nav="TV"]')
  assert.equal(await p.locator('.tile').count(),1)
  await p.goto(origin+'/cms/')
  await p.click('[data-kind=tv]')
  await row.getByText('Ritira',{exact:true}).click()
  await row.getByText('Bozza privata',{exact:true}).waitFor()
  await p.goto(origin)
  assert.equal(await p.locator('.tile').count(),0)
  assert.ok(await p.locator('.slides').isHidden())
  assert.ok(await p.locator('#spot [data-live]').isVisible())
  await p.goto(origin+'/cms/')
  await p.click('[data-kind=radio]')
  await p.fill('#name','Test Radio')
  await p.fill('#source','#EXTM3U\n#EXTINF:-1,Radio Test\nhttps://media.example.org/stream.mp3')
  await p.click('#import [type=submit]')
  await p.click('#save')
  await p.locator('article').filter({hasText:'Test Radio'}).getByText('Pubblica',{exact:true}).click()
  await p.getByText('Pubblicata',{exact:true}).waitFor()
  await p.goto(origin+'/?radio')
  await p.locator('.tile').filter({hasText:'Radio Test'}).click()
  assert.ok(await p.locator('#radioArt').isVisible())
  await p.click('#detail .close')
  await p.click('#auraRadio')
  assert.ok(await p.locator('#control').isVisible())
  await p.click('#control .close')
  await p.evaluate(()=>sessionStorage.listener='1')
  await p.reload()
  await p.click('#auraRadio')
  assert.ok(await p.locator('#live.radioMode').isVisible())
  assert.deepEqual(issues,[])
  console.log('Private preview → publish → Film → withdraw OK on local test data')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)})
