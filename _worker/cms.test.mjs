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
 const published=(await films()).films
 assert.deepEqual(published.map(({playId,...movie})=>movie),movies)
 const req=new Request('https://unit.example.org/play?id='+published[1].playId,{method:'POST',headers:{Origin:'https://www.auratv.it'}})
 assert.equal((await app.fetch(req,{DB:db},{})).status,204)
 assert.deepEqual((await films()).trending,[published[1].playId])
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
  const {collect}=await import('./catalog.mjs')
  const result=await collect(base+'channel')
  assert.deepEqual(result.movies.map(m=>m.title),['Film','other','Serie · 1x02'])
  assert.equal(result.skipped,1)
  await assert.rejects(collect(JSON.stringify({items:[{links:base+'embed'}]})),/player esterni/)
})

test('Only staff can import, the public channel resolver has been retired',async()=>{
 for(const route of ['preview','save','publish','sync','sources','review','remove','auto']){
  const req=new Request('https://example.org/admin/'+route,{method:'POST'})
  assert.equal((await app.fetch(req,{},{})).status,403)
 }
 assert.equal((await app.fetch(new Request('https://example.org/channel?url=https://example.com/'),{},{})).status,404)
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
test('No website or directory appears as a film',async()=>{
 const rows=parse(JSON.stringify([{url:'https://example.org/'},{url:'https://example.org/a.mp4',directory:true},{url:'https://example.org/movie.mp4'}]))
 assert.equal(rows.movies.length,1)
 assert.equal(rows.skipped,2)
})
test('Alternate film streams stay ordered through preview and save',async()=>{
 const db=memory()
 const text=JSON.stringify({items:[{title:'One',links:'https://example.org/a.mp4,https://example.org/2.m3u8',poster:'https://example.org/poster.jpg',description:'Synopsis'},{title:'One',url:'https://example.org/3.mp4'}]})
 const {movies}=await manage(db,'preview',{text})
 assert.equal(movies.length,1)
 const {id}=await manage(db,'save',{movies,name:'Test'})
 const item=(await manage(db,'review',{id})).movies[0]
 assert.deepEqual(item.streams,['https://example.org/a.mp4','https://example.org/2.m3u8','https://example.org/3.mp4'])
 assert.equal(item.description,'Synopsis')
 assert.equal(item.poster,'https://example.org/poster.jpg')
})

test('Guide handles a broadcast crossing midnight and escaped artwork URLs',async()=>{
 const {schedule}=await import('./guide.mjs')
 const xml='<programme start="20261225234000 +0100" stop="20261226010000 +0100" channel="Canale.5.it"><title>Film</title><icon src="https://example.org/a.jpg?x=1&amp;y=2"/></programme>'
 const rows=await schedule(new Response(xml).body,Date.parse('2026-12-25T23:30:00Z'))
 assert.equal(rows['Canale 5'][0].image,'https://example.org/a.jpg?x=1&y=2')
})
