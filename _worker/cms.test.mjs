import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {generateKeyPair,SignJWT} from 'jose'
import app,{parse,allowed,manage} from './cms.mjs'
const playlist='#EXTM3U\n#EXTINF:-1 tvg-logo="https://example.org/a.jpg" group-title="Indie, corti",Primo (2026)\nhttps://example.org/1.mp4\n#EXTINF:-1,Duplicate\nhttps://example.org/1.mp4\nhttp://example.org/unsafe\nhttps://example.org/movie/name/password/id\n#EXTINF:-1,Secondo\nhttps://example.org/master.m3u8'
test('M3U metadata, duplicates, unsafe links, JSON, HLS',()=>{
 const data=parse(playlist)
 assert.equal(data.movies[0].genre,'Indie, corti')
 assert.equal(data.movies[0].title,'Primo (2026)')
 assert.equal(data.movies[0].year,'2026')
 assert.equal(data.movies[0].poster,'https://example.org/a.jpg')
 assert.equal(data.movies.length,2)
 assert.equal(data.skipped,3)
 assert.deepEqual(parse(JSON.stringify(data.movies)).movies,data.movies)
 for(const input of ['#EXTM3U\n#EXT-X-TARGETDURATION:5\nhttps://example.org/chunk.ts','https://user:pass@example.org/file','https://example.org/a.mp4?token=hidden','https://localhost/a.mp4','https://127.0.0.1/a','data:invalid','<html>ok</html>'])assert.throws(()=>parse(input))
})
test('staff password login accepts unverified email and still requires the correct Firebase identity',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('RS256')
 const now=Math.floor(Date.now()/1000)
 const claims={email:'dev@infohorizon.it',email_verified:true,auth_time:now,firebase:{sign_in_provider:'password'},
  sub:'local-test',iss:'https://securetoken.google.com/orion-d2c23',aud:'orion-d2c23',iat:now,exp:now+600}
 const check=async patch=>allowed('Bearer '+await new SignJWT({...claims,...patch}).setProtectedHeader({alg:'RS256'}).sign(privateKey),publicKey)
 assert.equal(await check({}),true)
 assert.equal(await check({firebase:{sign_in_provider:'google.com'}}),false)
 assert.equal(await check({email_verified:false}),true)
 assert.equal(await check({email_verified:undefined}),true)
 for(const bad of [{email:'viewer@example.org'},{aud:'other'},{iss:'other'},{exp:now-50},{firebase:{sign_in_provider:'anonymous'}}])assert.equal(await check(bad),false)
 assert.equal(await allowed(null),false)
})
function memory(){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 return {prepare(sql){
  const stmt=db.prepare(sql);let params=[]
  return {bind(...args){params=args;return this},first(){return stmt.get(...params)},all(){return {results:stmt.all(...params)}},run(){return stmt.run(...params)}}
 }}
}
test('draft, publication, deduplication, withdrawal and deletion',async()=>{
 const db=memory()
 const films=async()=>await (await app.fetch(new Request('https://unit.example.org/films'),{DB:db},{waitUntil(){}})).json()
 const {movies}=await manage(db,'preview',{text:playlist})
 const {id}=await manage(db,'save',{movies,name:'Test'})
 assert.equal((await films()).films.length,0)
 const sources=await manage(db,'sources',{})
 assert.equal(sources.sources[0].count,2)
 await manage(db,'publish',{id,publish:true})
 assert.deepEqual((await films()).films,movies)
 await manage(db,'publish',{id,publish:false})
 assert.equal((await films()).films.length,0)
 await manage(db,'remove',{id})
 assert.equal((await manage(db,'sources',{})).sources.length,0)
})
test('separate M3U television channels from Veezie-style film sources',async()=>{
 const db=memory()
 const tv=await manage(db,'preview',{text:playlist,kind:'tv'})
 assert.ok(tv.movies.every(m=>m.kind==='tv'))
 const {id}=await manage(db,'save',{name:'TV',kind:'tv',movies:tv.movies})
 assert.equal((await manage(db,'sources',{})).sources[0].kind,'tv')
 const original=globalThis.fetch
 try{
  globalThis.fetch=async url=>{
   if(url.includes('film1'))return Response.json([{title:'Film uno',url:'https://example.org/1.mp4'}])
   return new Response('<script type="application/ld+json">{"@type":"VideoObject","name":"Film due","contentUrl":"https://example.org/2.mp4"}</script>')
  }
  const f=await manage(db,'preview',{text:'https://example.org/film1\nhttps://example.org/film2',kind:'film'})
  assert.deepEqual(f.movies.map(m=>m.title),['Film uno','Film due'])
  assert.ok(f.movies.every(m=>m.kind==='film'))
  assert.equal((await manage(db,'review',{id})).movies[0].kind,'tv')
 }finally{globalThis.fetch=original}
})

test('Veezie index, multiple hosts, episodes, pagination and cycle',async t=>{
  const base='https://example.org/'
  const pages={
    channel:{movies:base+'movies',series:base+'series'},
    movies:{items:[{title:'Film',links:base+'embed,'+base+'film.mp4'}],next:base+'more'},
    more:{items:[{links:base+'other.webm'}],next:base+'movies'},
    series:{items:[{title:'Serie',isSerieTv:true,url:base+'episodes'}]},
    episodes:'1x02 - https://example.org/e.m3u8'
  }
  t.mock.method(globalThis,'fetch',async url=>{
    const data=pages[url.slice(base.length)]
    return typeof data==='string'?new Response(data):Response.json(data)
  })
  const {collect}=await import('../cms/catalog.mjs')
  const result=await collect(base+'channel')
  assert.deepEqual(result.movies.map(m=>m.title),['Film','other','Serie · 1x02'])
  assert.equal(result.skipped,1)
  await assert.rejects(collect(JSON.stringify({items:[{links:base+'embed'}]})),/player esterni/)
})

test('Channel route restricts URLs, returns title pages separately and detects direct media', async t=>{
  const root='https://guardoseries.autos/'
  const detail=root+'serie/example/'
  const urls=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    urls.push(url)
    assert.equal(options.redirect,'error')
    return new Response(url===detail?'<video src="/film.mp4"></video>':
      '<a href="/serie/example/" oldtitle="Example"></a><a href="https://example.org/serie/other/">Other</a>')
  })
  async function get(url){
    const res=await app.fetch(new Request('https://example.org/channel?url='+encodeURIComponent(url)),{}, {})
    return res.json()
  }
  assert.ok((await get('https://example.org/')).issue)
  assert.ok((await get(root+'admin')).issue)
  const data=await get(root)
  assert.deepEqual(data.titles,[{title:'Example',page:detail}])
  assert.equal(data.movies.length,0)
  assert.equal((await get(detail)).movies[0].url,root+'film.mp4')
  assert.deepEqual(urls,[root+'serie/',detail])
})

test('Radio accepts MP3 and AAC streams and keeps TV distinct',async()=>{
 const text='#EXTM3U\n#EXTINF:-1,Radio test\nhttps://audio.example.org/test.mp3\nhttps://audio.example.org/two.aac'
 const r=await manage(null,'preview',{text,kind:'radio'})
 assert.deepEqual(r.movies.map(x=>x.kind),['radio','radio'])
 assert.throws(()=>parse(text,'tv'))
})
test('Station defaults are national, unique and resilient to unrelated updates',async()=>{
 const {refreshRows}=await import('./stations.mjs')
 const rows=refreshRows('#EXTINF:-1 tvg-id="Rai3.it@SD",Rai 3\nhttps://example.org/rai.m3u8',[])
 assert.equal(rows.filter(x=>x.kind==='tv').length,23)
 assert.equal(rows.filter(x=>x.kind==='radio').length,13)
 assert.equal(new Set(rows.map(x=>x.url)).size,rows.length)
 assert.ok(rows.every(x=>x.url.startsWith('https://')&&!/rai 3|tgcom|news|regionale/i.test(x.title)))
})
test('Recognized Veezie roots are directories, not video streams',async()=>{
 const r=await manage(null,'preview',{kind:'film',text:'https://eurostream.ing/\nhttps://guardoseries.autos/'})
 assert.equal(r.movies.length,2)
 assert.ok(r.movies.every(x=>x.directory))
})
