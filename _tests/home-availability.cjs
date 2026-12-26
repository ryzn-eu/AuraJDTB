// Regression for newly indexed rows, saved episodes and mixed player types.
// Supply AURA_LISTING and AURA_CARDS to exercise a private catalogue export.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const origin='https://www.auratv.it'
const direct={mode:'direct',url:'https://example.org/a.mp4'}
const inline={mode:'inline',url:'https://uqload.vc/e/abcdefghijkl'}
const movie=(playId,props)=>({kind:'film',title:playId,year:'2026',playId,pending:true,...props})
const real=!!process.env.AURA_LISTING
const cards=real?require(process.env.AURA_CARDS).map(c=>c.card):[[23,'Archivio','2026','',[],9],[22,'Natale al mare','2025','',[],8]]
const listing=real?require(process.env.AURA_LISTING):{archive:{version:1},films:[
 movie('ok',{ready:{'':direct}}),movie('ok2',{ready:{'':inline},verifiedInline:true}),
 movie('serie',{series:true,firstEpisode:'S1 E1',ready:{'S1 E1':{mode:'sameTab',url:'https://example.org/'},'S1 E2':direct}}),
 movie('err',{ready:{'':inline}}),movie('pagina',{ready:{'':{mode:'direct',url:'https://example.org/info'}}}),
 movie('scaduto',{noPlayer:true,ready:{'':direct}}),movie('pending',{linked:true}),
 movie('err2',{series:true,ready:{'S1 E1':inline}})
],trending:['ok','err','pagina','pending','ok2','scaduto']}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
 const p=await b.newPage(),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin!==origin)return r.abort()
   if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,'')})
   if(/\.(?:m?js|css)$/.test(url.pathname))return r.fulfill({path:'.'+url.pathname})
   return r.abort()
 })
 await p.goto(origin)
 await p.evaluate(({listing,cards})=>{
   window.auraSession={auth:{app:{options:{projectId:'test'}}},user:{uid:'test'},festive:true,api:async url=>{
     if(url.endsWith('/films'))return Response.json(listing)
     if(url.endsWith('/archive'))return Response.json({cards:cards.slice(0,1),next:cards[0][0]})
     if(url.includes('/archive?before='))return Response.json({cards:cards.slice(1),next:null})
     return Response.json([])
   }}
   document.body.append(document.querySelector('#cinemaApp').content)
   document.querySelector('#welcome').remove()
 },{listing,cards})
 for(const f of ['posters','library','sheets','cinema'])await p.addScriptTag({url:origin+'/'+f+'.js'})
 await p.waitForFunction(()=>archiveDone&&!checking,null,{timeout:10000})
 const stats=await p.evaluate(()=>{
   const eligible=values.filter(i=>homeAvailable(i))
   const allowed=new Set(eligible.map(filmKey))
   const stats={catalog:values.length,eligible:eligible.length,ranks:document.querySelectorAll('.trending-row .rank').length}
   for(let n=0;n<feature.length;n++){
     rotate(n)
     const shown=[...feature,...Array.from(document.querySelectorAll('#catalog [data-film],#catalog [data-start]'),e=>+(e.dataset.film??e.dataset.start))]
     if(shown.some(i=>!allowed.has(filmKey(i)))||collections.some(c=>c.keys.some(k=>!allowed.has(k))))throw Error('Unverified recommendation')
   }
   return stats
 })
 console.log(stats)
 if(real){
   assert.equal(stats.eligible,listing.films.length)
   assert.ok(stats.ranks>=15)
 }else{
   assert.equal(stats.eligible,3)
   assert.deepEqual(await p.evaluate(()=>{
     const find=id=>values.find(i=>additions.get(i).playId===id)
     const i=find('serie'),film=find('ok')
     historyTV[filmKey(i)]={episode:'S1 E1',p:.3}
     const next=seasonEpisode(i),resume=homeAvailable(i,true)
     historyTV[filmKey(i)].episode='S1 E2'
     const valid=homeAvailable(i,true)
     collectionKeys={kind:'rank',keys:[filmKey(film),filmKey(find('pagina'))]}
     navigate('Raccolta')
     const count=catalog.querySelectorAll('[data-film]').length
     playing=film
     playbackError('Errore')
     playing=-1
     render()
     return [next,resume,valid,count,catalog.querySelectorAll('[data-film]').length,feature.includes(film)]
   }),['S1 E2',false,true,1,0,false])
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
