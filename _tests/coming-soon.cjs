const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert')
;(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/chromium'})
try{
const p=await b.newPage(),errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.route('**/*',r=>r.request().url().startsWith('https://images.metahub.space/')?r.fulfill({path:'assets/posters/07f3777f-075b-462b-91fd-670691d43221.jpg'}):r.abort())
await p.setContent(fs.readFileSync('index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,''))
await p.evaluate(()=>{
window.auraSession={auth:{app:{options:{projectId:'test'}}},user:{uid:'test'},api:async url=>Response.json(url.endsWith('/films')?{films:[],comingSoon:Array.from({length:12},(_,i)=>({title:'Test '+i,playId:'p'+i,poster:'https://example.org/'+i+'.jpg',description:'Trama',cast:'Cast Uno',year:'2025'}))}:[])}
document.body.append(document.querySelector('#cinemaApp').content)
document.querySelector('#welcome').remove()
})
await p.addStyleTag({path:'cinema.css'})
for(const f of ['posters','library','sheets','cinema'])await p.addScriptTag({path:f+'.js'})
await p.waitForTimeout(300)
assert.equal(await p.locator('.upcoming,#catalog [data-film]').count(),0)
await p.evaluate(()=>navigate('Film'))
assert.equal(await p.locator('.upcoming .poster').count(),10)
assert.equal(await p.locator('.upcoming [data-start]').count(),0)
for(const width of [1440,390]){
await p.setViewportSize({width,height:820})
await p.locator('.upcoming .poster').first().click({timeout:3000})
assert(await p.locator('#story').isVisible())
assert.equal(await p.locator('#story [data-start]').count(),0)
assert(await p.locator('#story').getByText('Anthony Russo, Joe Russo').first().isVisible())
assert.equal(await p.evaluate(()=>values.length),0)
const plus=p.locator('#story [data-save]')
await plus.click()
assert.equal(await plus.getAttribute('aria-pressed'),String(width===1440))
await p.locator('#story .close').click()
await p.waitForTimeout(150)
await p.evaluate(()=>{view='La mia lista';render()})
assert.equal(await p.locator('#catalog .soon-badge').count(),width===1440?1:0)
await p.evaluate(()=>{view='Cerca';render()})
assert.equal(await p.locator('#catalog [data-film]').count(),0)
await p.evaluate(()=>{view='Film';render()})
assert(await p.locator('.upcoming .poster img').first().evaluate(i=>i.naturalWidth>0))
console.log(width,await p.locator('.upcoming .poster').first().boundingBox())
assert(await p.locator('.upcoming .row').evaluate(e=>e.scrollWidth>e.clientWidth))
}
assert(await p.evaluate(()=>{upcomingIDs.length=0;render();return !document.querySelector('.upcoming')}))
await p.evaluate(async()=>{
 let lookups=0
 window.auraSession.api=async url=>{
   if(url.includes('/archive?post=')){lookups++;return Response.json({inline:'https://uqload.vc/e/abcdefghijkl'})}
   if(url.endsWith('/films'))return Response.json({films:[],archive:{version:42},comingSoon:[{title:'Isola'}]})
   if(url.endsWith('/archive'))return Response.json({cards:[[88,'Isola','2020','img.jpg',[],6]],next:88})
   if(url.endsWith('/archive?before=88'))return Response.json({cards:[[70,'Alba','2021','img.jpg',[],7]],next:null})
   return Response.json([])
 }
 lastCheck=0
 await syncFilms()
 if(values.length!==2||upcomingIDs.length!==10||lookups)throw Error('catalogue')
 const i=values.find(i=>films[i][0]==='Isola')
 showStory(i)
 const first=await titleData(i)
 const second=await titleData(i)
 if(!first.inline||first.inline!==second.inline||lookups!==1||!story.querySelector('[data-start]'))throw Error('lookup')
})
assert.deepEqual(errors,[])
}finally{await b.close()}
})()
