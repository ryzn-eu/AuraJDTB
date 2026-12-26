import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {generateKeyPair,SignJWT} from 'jose'
import {catalogueService as app,maintain,parse,allowed,manage} from './cms.mjs'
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
test('Keep language variants separate, preserve mirrors and follow only supported targets',async t=>{
  const {discover}=await import('./episodes.mjs')
  const home=new URL('https://eurostream.buzz/serie/')
  const markup=`<div>STAGIONE 1 ITA</div>
  1&#215;01 Uno <a href="https://clicka.cc/path">A</a><a href="https://uprot.net/other">B</a><br />
  1x01 Uno <a href="https://media.example.org/1.mp4">C</a><br>
  <div>STAGIONE 1 (SUB ITA)</div>
  1×01 One <a href="https://media.example.org/sub.m3u8">D</a>`
  const calls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url)
    return Response.redirect(url.includes('clicka.cc')?'https://mixdrop.co/e/example':'https://elsewhere.example.org/landing')
  })
  assert.deepEqual((await discover(markup,home,null)).episodes,['S1 E1'])
  const it=await discover(markup,home,0)
  assert.deepEqual(it.languages,['ITA','SUB ITA'])
  assert.deepEqual(it.streams,['https://media.example.org/1.mp4'])
  assert.equal(it.players,undefined)
  assert.deepEqual((await discover(markup,home,0,1)).streams,['https://media.example.org/sub.m3u8'])
  assert.deepEqual(calls,['https://clicka.cc/path','https://uprot.net/other','https://mixdrop.co/e/example'])
})
test('Keep a missing file distinct from a working player, match episode numbers on the other published channel',async t=>{
  const db=memory()
  const a=await manage(db,'save',{name:'Uno',cards:[{page:'https://eurostream.buzz/serie/',title:'Serie'}]})
  const b=await manage(db,'save',{name:'Due',cards:[{page:'https://guardoseries.autos/serie/diversa/',title:'Diversa'}]})
  await manage(db,'publish',{id:a.id,publish:true})
  const [movie]=(await manage(db,'review',{id:a.id})).movies
  const get=async()=>await (await app.fetch(new Request('https://example.org/media?id='+movie.playId+'&episode=0'),{DB:db},{})).json()
  const urls=[]
  let missing=true
  t.mock.method(globalThis,'fetch',async url=>{
    urls.push(url)
    if(url.includes('eurostream'))return new Response('1x01 <a href="https://clicka.cc/ep">Host</a>')
    if(url.includes('clicka.cc'))return new Response('',{status:403})
    if(url.includes('/serie/'))return new Response('<title>Serie | Canale</title><a href="/episodio/serie-stagione-1-episodio-2"></a><a href="/episodio/serie-stagione-1-episodio-1"></a>')
    if(url.endsWith('episodio-1/'))return new Response('<iframe data-src="https://loadm.cam/#ep1"></iframe>')
    if(url==='https://loadm.cam/api/public/resolve?file1=ep1&host=loadm.cam')return missing?new Response('',{status:404}):Response.json({url:'https://example.org/episode.m3u8'})
    throw Error('unexpected URL')
  })
  assert.ok((await get()).blocked)
  assert.equal(urls.length,2)
  await manage(db,'publish',{id:b.id,publish:true})
  const item=await get()
  assert.ok(item.missing&&item.blocked)
  assert.equal(item.players,undefined)
  missing=false
  assert.deepEqual((await get()).streams,['https://example.org/episode.m3u8'])
  assert.equal(urls.some(x=>x.endsWith('episodio-2/')),false)
})
test('Veezie player links survive import and publication, unsafe destinations do not',async()=>{
  const {embedURL}=await import('../players.mjs')
  const db=memory()
  const url='https://mixdrop.co/e/example'
  for(const u of ['https://mixdrop.co.example.com/e/example','https://mixdrop.co/e/x?token=hidden','https://loadm.cam/#x?token=secret','javascript:alert(1)','https://example.org/'])assert.equal(embedURL(u),'')
  const {movies}=await manage(db,'preview',{text:JSON.stringify({items:[{title:'Film',links:url}]})})
  const {id}=await manage(db,'save',{movies,name:'Test'})
  assert.deepEqual((await manage(db,'review',{id})).movies[0].streams,[url])
})
test('Interactive steps stay on the provider, with no form submission or false stream',async t=>{
  const {discover}=await import('./episodes.mjs')
  const url='https://safego.cc/safe.php?url=example01=='
  const html='1x01 <a href="https://clicka.cc/mix/example">MixDrop</a>'
  const page=new URL('https://eurostream.buzz/serie/')
  let denied=false
  const calls=[]
  t.mock.method(globalThis,'fetch',async (u,opts)=>{
    calls.push(opts.method||'GET')
    if(u!==url)return Response.redirect(url,302)
    return new Response('<form method="post"><input type="text" name="captch"></form>',{headers:denied?{'X-Frame-Options':'SAMEORIGIN'}:{}})
  })
  const r=await discover(html,page,0)
  assert.equal(r.checks,undefined)
  assert.ok(r.blocked)
  assert.deepEqual(r.streams,[])
  assert.equal(r.players,undefined)
  assert.deepEqual(calls,['GET','GET'])
  denied=true
  assert.ok((await discover(html,page,0)).blocked)
})
test('Extract declared media, ignore scripts, credentials and promotions',async()=>{
 const {direct}=await import('./episodes.mjs')
 assert.deepEqual(direct(`<script type="application/json">{"sources":[{"file":"../a.m3u8"}]}</script>
 <meta property="og:video:url" content="/b.mp4"><video data-src="//site.org/c.webm">
 <a href="/trailer.mp4"><source src="/secret.mp4?token=hidden">
 <script>document.write('<video src="/trap.mp4">')</script>`,'https://site.org/series/file'),
 ['https://site.org/a.m3u8','https://site.org/b.mp4','https://site.org/c.webm'])
})
test('Update covers and synopsis from public pages, retain previous data and IDs on failure',async t=>{
 const db=memory()
 const {id}=await manage(db,'save',{name:'Catalogo',cards:[{page:'https://guardoseries.autos/serie/test/',title:'Test'}]})
 await manage(db,'publish',{id,publish:true})
 const jobs=[]
 const list=async()=>await (await app.fetch(new Request('https://unit.example.org/films'),{DB:db},{waitUntil(p){jobs.push(p)}})).json()
 let fail=false
 t.mock.method(globalThis,'fetch',async u=>u.endsWith('/serie/')?new Response('<a href="/serie/next/" title="Nuovo"><img data-src="/a.jpg"></a>'):
   fail?new Response('',{status:500}):new Response(`<meta property="og:image" content="/poster.jpg">
   <p class="f-desc">L&#8217;inizio</p><div class="mvic-info"><p><strong>Genere: </strong>Crime, Dramma</p>
   <p><strong>attori: </strong>Uno, Due</p><a href="/episodio/test-stagione-1-episodio-2"></a>`))
 const first=(await list()).films[0]
 assert.equal(jobs.length,0)
 await maintain(db)
 await Promise.all(jobs)
 const after=(await list()).films[0]
 assert.equal(after.description,'L’inizio')
 assert.equal(after.cast,'Uno, Due')
 assert.deepEqual(after.genres,['Crime','Drammatico'])
 assert.equal(after.poster,'https://guardoseries.autos/poster.jpg')
 assert.equal(after.latest,'S1 E2')
 assert.equal(after.playId,first.playId)
 assert.equal(after.page,undefined)
 fail=true
 await manage(db,'sync',{id})
 await list()
 await Promise.all(jobs)
 const current=(await list()).films
 assert.equal(current.length,2)
 assert.equal(current[1].playId,first.playId)
 assert.equal(current[1].description,after.description)
 assert.equal(current[0].poster,'https://guardoseries.autos/a.jpg')
})
test('A recommendation below a missing synopsis never supplies a plot',async()=>{
 const {metadata}=await import('./metadata.mjs')
 const html='<meta name="description" content="Guardare Serie streaming italiano. Serie Altadefinizione, senza limiti guarda Serie cb01 serie in streaming."><div class="mvic-desc"><h3>Serie</h3><div class="simplesocialbuttons"></div><div class="mvic-info"></div><p class="f-desc">Trama di un altro titolo</p>'
 assert.equal(metadata(html,new URL('https://guardoseries.autos/serie/serie/')).description,undefined)
})
test('S1 E1 keeps a working sibling when the first nested host denies access',async t=>{
  const {discover}=await import('./episodes.mjs')
  const seen=[]
  t.mock.method(globalThis,'fetch',async url=>{
    seen.push(url)
    if(url==='https://uprot.net/episode')return new Response('<iframe src="https://clicka.cc/no"></iframe><iframe src="https://uprot.net/episode"></iframe><iframe src="https://uqload.vc/embed-good.html"></iframe>')
    if(url==='https://uqload.vc/embed-good.html')return new Response('<video src="https://example.org/one.m3u8"></video>')
    return new Response('',{status:403})
  })
  const result=await discover('1x01 <a href="https://uprot.net/episode">Play</a><br>1x02 <a href="https://clicka.cc/wrong">Play</a>',new URL('https://eurostream.buzz/show/'),'S1 E1','auto')
  assert.deepEqual(result.streams,['https://example.org/one.m3u8'])
  assert.equal(seen.length,3)
})
test('expose only validated browser players for the selected episode',async t=>{
 const {discover}=await import('./episodes.mjs')
 const {browserPlayer}=await import('../players.mjs')
 const url='https://mload.cam/?v=ValidId12'
 for(const bad of [url+'&next=evil',url+'#x',url.replace('.cam','.cam.evil'),'https://uqload.vc/e/abcdefghijkl?other','javascript:alert(1)'])assert.equal(browserPlayer(bad),'')
 t.mock.method(globalThis,'fetch',async()=>new Response('<iframe data-src="'+url+'"></iframe><iframe src="https://invalid.example/ad"></iframe>'))
 const r=await discover('<a href="/episodio/show-stagione-1-episodio-1/">1</a>',new URL('https://guardoseries.autos/serie/show/'),'S1 E1','auto')
 assert.deepEqual(r.embeds,[url])
 assert.deepEqual(r.streams,[])
})
test('preserve the validated provider order without prioritising Uqload',async()=>{
 const {orderedEmbeds}=await import('./library.mjs')
 const uq='https://uqload.vc/e/abcdefghijkl?strm14.uqload.vc/i/01/06097/abcdefghijkl'
 const a='https://mload.cam/?v=ValidId12',b='https://vixsrc.to/tv/123/1/1/'
 assert.deepEqual(orderedEmbeds([a,b,uq,uq,uq.replace('.vc/e/','.vc.example/e/'),uq+'&next=x']),[a,b,uq])
})
test('skip only the unavailable embed and recheck it on the next request',async t=>{
 const {resolveAll}=await import('./episodes.mjs')
 const uq='https://uqload.vc/e/abcdefghijkl'
 const other='https://vixsrc.to/tv/123/1/1/'
 const notice='The system is <b>under maintenance</b>. Please try again later.'
 let response=()=>new Response(notice)
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   assert.equal(options.method||'GET','GET')
   return url===uq?response():new Response('<script>const error="'+notice+'"</script>')
 })
 const check=()=>resolveAll([uq,other])
 const r=await check()
 assert.equal(r.maintenance,true)
 assert.deepEqual(r.embeds,[other])
 assert.equal(r.offline,undefined)
 response=()=>new Response('',{status:503})
 assert.deepEqual((await check()).embeds,[other])
 response=()=>new Response('<button>Play</button>')
 assert.deepEqual((await check()).embeds,[uq,other])
})
test('the original entry is suppressed when its canonical player has a maintenance page',async t=>{
 const {resolveAll}=await import('./episodes.mjs')
 const player='https://vixsrc.to/tv/123/1/1'
 t.mock.method(globalThis,'fetch',async url=>url.endsWith('/')?Response.redirect(player,308):
   new Response('The system is under maintenance. Please try again later.'))
 const r=await resolveAll([player+'/'])
 assert.equal(r.maintenance,true)
 assert.deepEqual(r.embeds,[])
})
test('Play only returns an unmodified playlist of the matching provider file',async t=>{
 const {playlist:read}=await import('./playback.mjs')
 const id='abcdefghijkl',url='https://strm14.uqload.vc/hls2/01/12345/'+id+'_o/master.m3u8?x=sample'
 const field='<script>jwplayer("vplayer").setup({sources:[{file:"'+url+'"}]})</script>'
 assert.equal(read(field,id),url)
 assert.equal(read(field,'bbbbbbbbbbbb'),'')
 assert.equal(read(field.replace('hls2/01/12345/'+id+'_o','taunt/promo'),id),'')
 assert.equal(read(field.replace('uqload.vc','uqload.vc.invalid'),id),'')
 assert.equal(read(field.replace('master.m3u8','../master.m3u8'),id),'')
 const packed="<script>function f(){return p}('0:[{1:\""+url+"\"}]',36,2,'sources|file'.split('|'))</script>"
 assert.equal(read(packed,id),url)
 const db=memory()
 const saved=await manage(db,'save',{name:'Film',cards:[{page:'https://guardoseries.autos/serie/test/',title:'Test'}]})
 await manage(db,'publish',{id:saved.id,publish:true})
 const [movie]=(await manage(db,'review',{id:saved.id})).movies
 const endpoint='https://example.org/media?id='+movie.playId+'&key=S1%20E1&variant=auto'
 const get=(method,origin='https://www.auratv.it')=>app.fetch(new Request(endpoint,{method,headers:{Origin:origin}}),{DB:db},{})
 const calls=[]
 let post=field
 t.mock.method(globalThis,'fetch',async(u,opts)=>{
   if(u.includes('/serie/'))return new Response('<a href="/episodio/test-stagione-1-episodio-1/">1</a>')
   if(u.includes('/episodio/'))return new Response('<iframe src="https://uqload.vc/e/'+id+'"></iframe>')
   if(opts.method==='POST'){
     calls.push([u,opts.body.get('file_code'),opts.body.get('op')])
     return new Response(post)
   }
   return new Response('<form action="/dl" method="POST"><input name="op" value="embed"><input name="file_code"></form>')
 })
 assert.equal((await get('POST','https://invalid.example')).status,403)
 assert.deepEqual((await (await get('GET')).json()).streams,[])
 assert.equal(calls.length,0)
 const r=await get('POST')
 assert.equal(r.headers.get('Cache-Control'),'no-store')
 assert.deepEqual((await r.json()).streams,[url])
 assert.deepEqual(calls,[['https://uqload.vc/dl',id,'embed']])
 post='The system is under maintenance. Please try again later.'
 const m=await (await get('POST')).json()
 assert.ok(m.maintenance)
 assert.deepEqual(m.streams,[])
})
test('A provider preview or a different media identifier cannot count as an episode',async()=>{
 const {playlist}=await import('./playback.mjs')
 const id='abcdefghijkl'
 const inspect=value=>{
   const report={}
   const stream=playlist('<script>setup({"sources":[{"file":"'+value+'"}]})</script>',id,report)
   return {stream,status:report.status}
 }
 const base='https://strm14.uqload.vc/'
 assert.deepEqual(inspect(base+'taunt/promo/master.m3u8'),{stream:'',status:'preview'})
 assert.deepEqual(inspect(base+'hls2/01/12345/bbbbbbbbbbbb_o/master.m3u8'),{stream:'',status:'different-file'})
 const link=base+'hls2/01/12345/'+id+'_o/master.m3u8'
 assert.equal(inspect(link).stream,link)
})
test('A published second catalogue is searched in both directions, including nonstandard title paths',async t=>{
 const db=memory()
 const title='The One About Matthew Perry'
 const row=await manage(db,'save',{name:'Canale',cards:[{page:'https://guardoseries.autos/serie/the-one-about-matthew-perry/',title}]})
 const other=await manage(db,'save',{name:'Indice',cards:[{page:'https://eurostream.buzz/serie/',title:'Serie'}]})
 await manage(db,'publish',{id:row.id,publish:true})
 const item=(await manage(db,'review',{id:row.id})).movies[0]
 const read=async q=>(await app.fetch(new Request('https://example.org/media?id='+item.playId+q),{DB:db},{})).json()
 let heading=title
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   if(url.includes('guardoseries.autos/serie'))return new Response('<a href="/episodio/doc-stagione-1-episodio-1"></a>')
   if(url.includes('/episodio/'))return new Response('',{status:403})
   if(new URL(url).searchParams.get('s')===title)return new Response('<a href="/one-matthew-perry/" title="'+title+'">Scheda</a><a href="/altro/" title="'+title+' extra">Altro</a>')
   if(url==='https://eurostream.buzz/one-matthew-perry/')return new Response('<h1 class="entry-title"><a>'+heading+'</a></h1>\n<strong>1&#215;01</strong> Parte I – <a href="https://media.example.org/1.m3u8">Video</a><br>1x02 Parte II – <a href="https://media.example.org/2.m3u8">Video</a>')
   throw Error('unexpected URL')
 })
 assert.deepEqual((await read('&key=S1%20E1')).streams,[])
 assert.equal(calls.some(x=>x.includes('eurostream')),false)
 await manage(db,'publish',{id:other.id,publish:true})
 assert.equal((await read('')).titles['S1 E1'],'Parte I')
 assert.deepEqual((await read('&key=S1%20E1&variant=auto')).streams,['https://media.example.org/1.m3u8'])
 heading='A different title'
 assert.deepEqual((await read('&key=S1%20E1&variant=auto')).streams,[])
})
test('Scheduled sync retains progress IDs on a moved episode page and tolerates a failing catalogue',async t=>{
 const db=memory()
 const saved=await manage(db,'save',{name:'Raccolta',auto:true,cards:[
   {title:'Serie',page:'https://guardoseries.autos/serie/vecchia/'},
   {title:'Archivio',page:'https://eurostream.buzz/archivio/'}
 ]})
 const before=(await manage(db,'review',{id:saved.id})).movies
 await manage(db,'publish',{id:saved.id,publish:true})
 db.prepare('UPDATE sources SET checked=0 WHERE id=?').bind(saved.id).run()
 t.mock.method(globalThis,'fetch',async url=>{
   if(url==='https://guardoseries.autos/serie/')return new Response('<a href="/serie/nuova/" title="Serie">Serie</a><a href="/serie/oggi/" title="Oggi">Oggi</a>')
   if(url.startsWith('https://guardoseries.autos/serie/'))return new Response('<a href="/episodio/serie-stagione-1-episodio-1"></a>')
   return new Response('',{status:503})
 })
 const tasks=[]
 await app.scheduled({scheduledTime:Date.UTC(2026,0,10,2)}, {DB:db},{waitUntil:t=>tasks.push(t)})
 await Promise.all(tasks)
 const after=(await manage(db,'review',{id:saved.id})).movies
 assert.equal(after.length,3)
 assert.equal(after[0].title,'Oggi')
 assert.equal(after[1].page,'https://guardoseries.autos/serie/nuova/')
 assert.equal(after[1].playId,before[0].playId)
 assert.equal(after[2].playId,before[1].playId)
 assert.match((await manage(db,'sources',{})).sources[0].issue,/Conservati/)
})
test('Imported channel episodes keep validated player paths and do not lose the file fragment',()=>{
 const url='https://uqload.vc/e/abcdefghijkl'
 const fragment='https://loadm.cam/#episode1'
 const movie=parse(JSON.stringify([{title:'Episodio',url,streams:[fragment,'https://host.example.org/video.mp4']}])).movies[0]
 assert.deepEqual(movie.streams,[url,fragment,'https://host.example.org/video.mp4'])
 assert.throws(()=>parse(JSON.stringify([{title:'Pagina',url:'https://uqload.vc/e/abcdefghijkl?redirect=wrong'}])))
})
test('GuardaSeries uses independent indexes for movies and series across sync',async t=>{
 const db=memory()
 const root='https://guardoseries.autos/',index=root+'guarda-film-streaming-ita/'
 const call=[]
 let path='primo'
 t.mock.method(globalThis,'fetch',async url=>{
   call.push(url)
   if(url===index)return new Response('<a href="/genere/" title="Genere">Genere</a>'+
     '<a href="/wp-admin/" class="ml-mask" oldtitle="Admin"></a>'+
     '<a href="/serie/altro/" class="ml-mask" oldtitle="Serie"></a>'+
     '<a href="https://example.org/altro/" class="ml-mask" oldtitle="Altro"></a>'+
     '<a href="/'+path+'/" class="ml-mask jt" oldtitle="Primo"><img data-original="/poster.jpg"></a>')
   if(url===root+'serie/')return new Response('<a href="/serie/primo/" title="Primo"></a><a href="/azione/" title="Azione"></a>')
   if(url===root+path+'/')return new Response('<video><source src="https://media.example.org/film.mp4"></video>')
   throw Error('unexpected path')
 })
 const {channels}=await manage(db,'preview',{text:root+'\n'+index})
 assert.deepEqual(channels.map(c=>c.titles.map(m=>m.page)),[[root+'serie/primo/'],[root+'primo/']])
 assert.equal(channels[1].titles[0].poster,root+'poster.jpg')
 const {id}=await manage(db,'save',{name:'Film',cards:channels[1].titles,auto:true})
 await manage(db,'publish',{id,publish:true})
 const [movie]=(await manage(db,'review',{id})).movies
 assert.equal(movie.series,false)
 call.length=0
 path='primo-nuovo'
 await manage(db,'sync',{id})
 assert.deepEqual(call,[index])
 const [after]=(await manage(db,'review',{id})).movies
 assert.equal(after.playId,movie.playId)
 assert.equal(after.page,root+path+'/')
 const played=await app.fetch(new Request('https://example.org/media?id='+after.playId,
   {method:'POST',headers:{Origin:'https://www.auratv.it'}}),{DB:db},{})
 assert.deepEqual((await played.json()).streams,['https://media.example.org/film.mp4'])
})
test('Direct Link is opt-in, bound to a published file on Play and filters unsafe media',async t=>{
 const db=memory()
 const secret='private-test-value',code='abcdefghijkl'
 const file='https://uqload.vc/e/'+code
 const saved=await manage(db,'save',{name:'Film',movies:[{title:'Film',url:file}]})
 const [movie]=(await manage(db,'review',{id:saved.id})).movies
 const url='https://example.org/media?id='+movie.playId+'&file_code=aaaaaaaaaaaa&key_override=other'
 const request=(method='POST',origin='https://www.auratv.it')=>app.fetch(new Request(url,{method,headers:{Origin:origin}}),{DB:db,UQLOAD_API_KEY:secret},{})
 const hls='https://strm12.uqload.vc/hls/file/master.m3u8'
 const mp4='https://strm12.uqload.vc/stream/file.mp4'
 const bad=['http://strm12.uqload.vc/file.mp4','https://uqload.vc.example.org/file.mp4',
   'https://other.example.org/video.mp4',mp4+'?key=x',mp4+'?ref='+secret,mp4+'#abc',mp4.replace('/stream/','/taunt/promo/')]
 let result={hls_direct:hls,file_length:'3525',versions:[...bad,mp4].map(url=>({url}))}
 const calls=[]
 t.mock.method(globalThis,'fetch',async (u,opts)=>{
   if(u===file)return new Response('<html></html>')
   calls.push({url:new URL(u),options:opts})
   return Response.json({status:200,msg:secret,result})
 })
 assert.equal((await request()).status,404)
 await manage(db,'publish',{id:saved.id,publish:true})
 assert.equal((await request('POST','https://example.org')).status,403)
 assert.deepEqual((await (await request('GET')).json()).streams,[])
 assert.equal(calls.length,0)
 const r=await request()
 assert.equal(r.headers.get('Cache-Control'),'no-store')
 const data=await r.json()
 assert.deepEqual(data.streams,[hls,mp4])
 assert.ok(!JSON.stringify(data).includes(secret))
 assert.equal(calls.length,1)
 const {url:endpoint,options}=calls[0]
 assert.equal(endpoint.origin+endpoint.pathname,'https://uqload.vc/api/file/direct_link')
 assert.deepEqual(Object.fromEntries(endpoint.searchParams),{key:secret,file_code:code,hls:'1'})
 assert.equal(options.redirect,'error')
 assert.equal(options.cache,'no-store')
 result={file_length:30,hls_direct:hls}
 assert.equal((await (await request()).json()).playbackStatus,'preview')
 result={file_length:3525,hls_direct:bad.at(-1)}
 assert.equal((await (await request()).json()).playbackStatus,'preview')
 result={versions:[{url:mp4+'?ref='+secret}]}
 assert.deepEqual((await (await request()).json()).streams,[])
})
test('Public alternatives remain available alongside a failed host and a nested source',async t=>{
 const {discover,direct}=await import('./episodes.mjs')
 const {playback}=await import('./playback.mjs')
 const root='https://media.example.org/'
 const uq='https://uqload.vc/e/abcdefghijkl'
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   if(url==='https://mload.cam/?v=ValidId12')return new Response('<div data-file="'+root+'a.mp4"></div><button data-embed="https://vixsrc.to/movie/42/"></button>')
   if(url==='https://vixsrc.to/movie/42/')return Response.json({sources:[{url:root+'b.m3u8',type:'application/vnd.apple.mpegurl'}]})
   if(url===root+'b.m3u8')return new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000\nmain.m3u8')
   return new Response('',{status:403})
 })
 const data=await discover('<button data-player="https://mload.cam/?v=ValidId12"></button><iframe src="'+uq+'"></iframe><script>"<iframe src=\'https://vixsrc.to/movie/99/\'>"</script>',new URL('https://guardoseries.autos/titolo/'),null)
 assert.equal(data.blocked,true)
 assert.deepEqual(data.streams,[root+'a.mp4',root+'b.m3u8'])
 const r=await playback(data,'https://www.auratv.it','unused')
 assert.deepEqual(r.streams,[root+'b.m3u8',root+'a.mp4'])
 assert.deepEqual(calls,['https://mload.cam/?v=ValidId12',uq,'https://vixsrc.to/movie/42/',root+'b.m3u8'])
 assert.deepEqual(direct('<link itemprop="contentUrl" href="/film.mp4"><div data-video="/ads/skip.mp4"></div><div data-file="/locked.mp4?token=hidden"></div>',root),[root+'film.mp4'])
})
test('Search both parts of a split series and never take an episode from another year',async t=>{
 const {alternateSeries}=await import('./sites.mjs')
 const base='https://guardoseries.autos/'
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   if(url===base+'?s=Greys+Anatomy')return new Response('<a href="/serie/greys-anatomy-part2/" title="Grey’s Anatomy"></a><a href="/serie/greys-anatomy/" title="Grey’s Anatomy"></a>')
   if(url.startsWith(base+'serie/'))return new Response('<title>Grey’s Anatomy | Catalogo</title><div class="mvic-info"><p><strong>Anno:</strong>2005</p></div><a href="/episodio/greys-anatomy-stagione-'+(url.includes('part2')?21:1)+'-episodio-1/"></a>')
   if(url.includes('stagione-21-episodio-1'))return new Response('<video src="https://media.example.org/s21e1.mp4"></video>')
   throw Error('different episode')
 })
 const get=y=>alternateSeries('Grey’s Anatomy','S21 E1','',y)
 assert.deepEqual((await get('2005')).streams,['https://media.example.org/s21e1.mp4'])
 assert.equal((await get('2026')).streams,undefined)
 assert.equal(calls.filter(s=>s.includes('/episodio/')).length,1)
})
test('Public multi-format player JSON retains alternatives and ignores clips, non-video and locked media',async()=>{
 const {direct}=await import('./episodes.mjs')
 const root='https://media.example.org/'
 const config={sources:[{url:'one.m3u8'},{mp4:'two.mp4'},{url:'two.mp4'},{url:'ad.mp4',title:'Trailer'},{url:'audio.mp4',type:'audio/mp4'},{url:'hidden.mp4',drm:true}]}
 assert.deepEqual(direct(JSON.stringify(config),root),[root+'one.m3u8',root+'two.mp4'])
 assert.deepEqual(direct(`<div data-sources='${JSON.stringify(config.sources)}'></div>`,root),[root+'one.m3u8',root+'two.mp4'])
})
test('Cloud preflight reads public HLS only and keeps video and unknown fallbacks',async t=>{
 const {prepareStreams}=await import('./playback.mjs')
 const root='https://media.example.org/'
 const streams=['promo.m3u8','a.mp4','auth.m3u8?token=x','bad.m3u8','complete.m3u8'].map(x=>root+x)
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(options.credentials,'omit')
   calls.push(url)
   if(url.includes('bad'))throw Error()
   return new Response('#EXTM3U\n#EXTINF:'+(url.includes('promo')?30:3000)+',\nfile.ts\n#EXT-X-ENDLIST')
 })
 const data=await prepareStreams({streams})
 assert.deepEqual(calls,[streams[0],streams[3],streams[4]])
 assert.deepEqual(data.streams,[streams[4],streams[1],streams[2],streams[3],streams[0]])
})
test('Keep recognized HTML players and all alternatives when primary links repeat',()=>{
 const first='https://uqload.vc/embed-abcdefghijkl.html'
 const links=['https://example.org/a.mp4','https://example.org/b.mp4']
 const rows=links.map(url=>({title:'Serie · 1x01',url:first,streams:[url]}))
 const {movies}=parse(JSON.stringify([...rows,{title:'Invalid',url:'https://example.org/news.html'}]))
 assert.equal(movies.length,1)
 assert.deepEqual(movies[0].streams,[first,...links])
})
test('Matching published episode lists expose distinct lookup IDs without exposing host pages',async()=>{
 const db=memory()
 const urls=['https://uqload.vc/e/abcdefghijkl','https://vixsrc.to/tv/123/1/1/','https://example.org/full.mp4']
 for(const url of urls){
   const {id}=await manage(db,'save',{name:'List',movies:[{title:'Serie · 1x01',url}]})
   await manage(db,'publish',{id,publish:true})
 }
 const {films}=await (await app.fetch(new Request('https://unit.example.org/films'),{DB:db},{waitUntil(){}})).json()
 assert.equal(films.length,1)
 assert.equal(new Set([films[0].playId,...films[0].alternateIDs]).size,2)
 assert.deepEqual(films[0].streams,[urls[2]])
 assert.doesNotMatch(JSON.stringify(films),/uqload|vixsrc/)
})
test('Staff web lists keep per-host results and follow advertised catalogue pages only',async t=>{
 const hosts=['eurostreamings.digital','eurostream.buzz','guarda-serie.ovh','guardaseriex.fun','casa-cinema.fun','filmsenzalimit.uno','www.animeworld.ac','www.animesaturn.net']
 const roots=hosts.map(h=>'https://'+h+'/')
 t.mock.method(globalThis,'fetch',async value=>{
   const u=new URL(value)
   if(u.hostname===hosts[2])return Response.redirect(u.href,301)
   if(u.hostname===hosts[3])return new Response('',{status:403})
   if(hosts.slice(0,2).includes(u.hostname))return new Response(u.pathname==='/'?'<a href="/abc/" title="ABC"></a><a href="/page/2/">Next</a>':'<a href="/def/" title="DEF"></a>')
   const path=['/gratis/1-abc','/guarda/2-def','/play/abc.xy/ep1','/anime/test-id'][hosts.indexOf(u.hostname)-4]
   return new Response('<a href="'+path+'"><img alt="ABC" src="/image.jpg"></a>')
 })
 const {channels}=await manage(null,'preview',{text:roots.join('\n')})
 assert.deepEqual(channels.map(c=>c.host),hosts)
 assert.deepEqual(channels.map(c=>c.titles?.length||0),[2,2,0,0,1,1,1,1])
 assert.match(channels[2].issue,/circolare/)
 assert.match(channels[3].issue,/403/)
 assert.equal(channels[6].titles[0].page,roots[6]+'play/abc.xy')
})
test('Anime and series indexes bind episodes to the same title and origin',async()=>{
 const {episodes}=await import('./episodes.mjs')
 for(const [host,path,ep,tag] of [
  ['www.animeworld.ac','play/demo.id','play/demo.id/ep1','data-episode-num="1"'],
  ['www.animesaturn.net','anime/demo','episode/demo/ep-1',''],
  ['guardaseriex.fun','serie-tv/123-demo','guarda/123-demo/1-1','']
 ]){
   const root='https://'+host+'/'
   const html=['/'+ep,'/'+ep.replace('demo','other'),'https://wrong.example.org/'+ep].map(url=>'<a href="'+url+'" '+tag+'>1</a>').join('')
   assert.deepEqual(episodes(html,new URL(root+path)),[['S1 E1',{url:root+ep}]])
 }
})
test('AnimeWorld requests every distinct episode host and accepts only matching direct media',async t=>{
 const {discover}=await import('./episodes.mjs')
 const html=['first','second','wrong'].map(id=>'<a href="/play/demo.id/'+id+'" data-episode-num="1"></a>').join('')
 const calls=[]
 t.mock.method(globalThis,'fetch',async link=>{
   const id=new URL(link).searchParams.get('id')
   calls.push(id)
   if(id==='first')return new Response('',{status:403})
   return Response.json({name:id==='wrong'?'another':id,grabber:'https://media.example.org/'+id+'.mp4'})
 })
 const r=await discover(html,new URL('https://www.animeworld.ac/play/demo.id'),'S1 E1','auto')
 assert.deepEqual(calls,['first','second','wrong'])
 assert.deepEqual(r.streams,['https://media.example.org/second.mp4'])
 assert.ok(r.blocked)
})
test('AnimeSaturn follows only the matching play action and never returns embed credentials',async t=>{
 const {discover}=await import('./episodes.mjs')
 const root='https://www.animesaturn.net'
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   if(url===root+'/episode/series/ep-1')return new Response('<a class="ept-btn--play" href="/anime/series/ep-2"></a><a href="/anime/series/ep-1" class="ept-btn ept-btn--play"></a>')
   if(url===root+'/anime/series/ep-1')return new Response('<iframe src="https://play.saturncdn.net/embed/123?token=sample"></iframe><iframe src="https://bad.example.org/embed/123"></iframe>')
   return new Response('<video src="https://media.example.org/episode.mp4"></video>')
 })
 const r=await discover('<a href="/episode/series/ep-1"></a>',new URL(root+'/anime/series'),'S1 E1','auto')
 assert.deepEqual(calls,[root+'/episode/series/ep-1',root+'/anime/series/ep-1','https://play.saturncdn.net/embed/123?token=sample'])
 assert.deepEqual(r.streams,['https://media.example.org/episode.mp4'])
 assert.doesNotMatch(JSON.stringify(r),/sample|saturncdn/)
})
test('Channel import handles article and carousel markup and keeps a forbidden channel separate',async t=>{
 const row={name:'Title',type:'tv',id:123,slug:'title',images:[{type:'poster',filename:'a.webp'}]}
 const data=JSON.stringify({props:{sliders:[{titles:[row,row]}]}}).replaceAll('"','&quot;')
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('cb01one.world'))return new Response('',{status:403})
  if(url.includes('guardaplay'))return new Response('<article><h2 class="entry-title">Title</h2><img src="//image.tmdb.org/t/p/w500/a.jpg"><a href="/movies/title/"></a></article>')
  return new Response('<div data-page="'+data+'"></div>')
 })
 const {channels}=await manage(null,'preview',{text:'https://cb01one.life/\nhttps://guardaplay.autos/\nhttps://streamingcommunityz.gratis/'})
 assert.match(channels[0].issue,/403/)
 assert.equal(channels[1].titles[0].title,'Title')
 assert.equal(channels[2].titles.length,1)
 assert.equal(channels[2].titles[0].series,true)
 assert.match(channels[2].titles[0].poster,/a.webp$/)
})
test('Rome time and D1 claim allow one scan per day in both seasons',async()=>{
 const DB=memory()
 const run=scheduledTime=>app.scheduled({scheduledTime},{DB},{})
 const claim=()=>DB.prepare('SELECT claimed FROM daily_jobs').first()?.claimed
 const winter=Date.UTC(2026,0,10,2),summer=Date.UTC(2026,6,10,1)
 await run(winter-3600000)
 assert.equal(claim(),undefined)
 await Promise.all([run(winter),run(winter+1)])
 assert.equal(claim(),winter)
 await run(summer)
 assert.equal(claim(),summer)
})
test('A verified archived link survives an offline index and old timestamp',async()=>{
 const db=memory()
 const {archive}=await import('./archive.mjs')
 db.prepare("INSERT INTO sources(id,name,url,movies,published,updated,checked) VALUES('a','a','sites:https://guardaplay.autos/','[]',1,1,1)").run()
 db.prepare("INSERT INTO gp_movies VALUES(1,'slug','[1]',1)").run()
 const url='https://uqload.vc/e/abcdefghijkl'
 db.prepare('INSERT INTO gp_players(post,url,verified,checked) VALUES(1,?,1,1)').bind(url).run()
 const result=await archive(db,new URLSearchParams('post=1'),{request:()=>assert.fail('unexpected request')})
 assert.equal(result.inline,url)
})
