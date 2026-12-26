import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {lookup,describe,backoff,visible,classify,titleKey} from '../stream-engine.mjs'
import {extractors,direct} from '../_worker/episodes.mjs'
import {context,registry} from '../_worker/extractors.mjs'
import {manage,parse,catalogueService as app} from '../_worker/cms.mjs'
import {safeAttempt} from '../_worker/diagnostics.mjs'
import {prepareStreams} from '../_worker/playback.mjs'
const root='https://media.example.org/'
const local=()=>{
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec(readFileSync(new URL('../_worker/schema.sql',import.meta.url),'utf8'))
 return {prepare(sql){
   const stmt=sqlite.prepare(sql)
   let args=[]
   return {bind(...values){args=values;return this},run:()=>stmt.run(...args),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}
 }}
}
const films=async DB=>(await (await app.fetch(new Request(root+'films'),{DB},{waitUntil(){}})).json()).films

test('Language filters separate subs, dub and multi with explicit audio',()=>{
 assert.equal(classify({title:'Serie (SUB-ITA)'}),'SUB ITA')
 assert.equal(classify({title:'Serie (ITA)'}),'ITA')
 assert.equal(classify({title:'Serie'}),'UNKNOWN')
 assert.equal(classify({title:'Serie',audioLanguage:'ja'}),'JAP')
 assert.equal(visible({title:'Show [SUB ITA]'},'dub'),false)
 assert.equal(visible({language:'MULTI'},'dub'),false)
 assert.equal(visible({language:'MULTI',audioLanguage:'ja,it'},'dub'),true)
 assert.equal(visible({title:'Anime',subtitleLanguage:'it'},'sub'),true)
 assert.equal(visible({title:'Anime',subtitleLanguage:'it'},'italian'),true)
 assert.equal(visible({title:'Anime',subtitleLanguage:'it'},'dub'),false)
})
test('Playlist filter survives publication and synchronization, hidden ID is not playable',async t=>{
 const db=local()
 const movies=[{title:'La serie (ITA)',url:root+'it.mp4'},{title:'La serie (SUB ITA)',url:root+'sub.mp4'}]
 const {id}=await manage(db,'save',{name:'Catalogo',url:root+'a.json',movies,languageFilter:'dub'})
 await manage(db,'publish',{id,publish:true})
 assert.deepEqual((await films(db)).map(f=>f.language),['ITA'])
 const review=await manage(db,'review',{id})
 assert.equal(review.movies.length,2)
 const req=new Request(root+'media?id='+review.movies[1].playId)
 assert.equal((await app.fetch(req,{DB:db},{})).status,404)
 t.mock.method(globalThis,'fetch',async()=>Response.json(movies))
 await manage(db,'sync',{id})
 assert.equal((await films(db)).length,1)
 await manage(db,'language',{id,filter:'sub'})
 assert.deepEqual((await films(db)).map(f=>f.language),['SUB ITA'])
 await manage(db,'language',{id,filter:'all'})
 assert.equal((await films(db)).length,2)
 await assert.rejects(manage(db,'language',{id,filter:'bad'}))
})
test('Canonical episode labels, same-year aliases, ambiguous remakes and languages',async()=>{
 assert.equal(titleKey('Grey’s Anatomy'),titleKey('Greys Anatomy'))
 const rows=['Serie S01E01','Serie · 1x01','Serie · 2x01'].map((title,i)=>({title,url:root+i+'.mp4'}))
 const {movies}=parse(JSON.stringify(rows))
 assert.equal(movies.length,2)
 assert.equal(movies[0].streams.length,2)
 const db=local()
 for(const [i,year] of ['2005','','2019'].entries()){
   const {id}=await manage(db,'save',{name:'Lista',movies:[{year,title:i?'Greys Anatomy':'Grey’s Anatomy',url:root+i+'.mp4'}]})
   await manage(db,'publish',{id,publish:true})
   if(i===1)assert.equal((await films(db))[0].streams.length,2)
 }
 assert.equal((await films(db)).length,3)
})
test('DASH, WebM, HLS and MP4 candidates never mark playback on URL alone',()=>{
 for(const [ext,fmt] of Object.entries({mpd:'DASH',m3u8:'HLS',mp4:'MP4',webm:'WebM'})){
   const url=root+'title.'+ext
   assert.equal(parse(url).movies[0].url,url)
   const result=describe(url)
   assert.equal(result.format,fmt)
   assert.equal(result.state,'candidate')
   assert.equal(result.compatible,null)
 }
 assert.deepEqual(direct(JSON.stringify({dash:{url:'show.mpd'}}),root),[root+'show.mpd'])
 for(const link of ['blob:https://example.org/a','https://example.org/player.html','data:video/mp4,'])assert.throws(()=>describe(link))
 assert.equal(describe(root+'a.mp4?exp=1700000000').expires,1700000000000)
})
test('Lookup does not repeat 403/404 or long Retry-After, retries 503 once, aborts backoff',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   return new Response(null,{status:Number(new URL(url).pathname.slice(1)),headers:{'Retry-After':url.endsWith('429')?'60':'0'}})
 })
 for(const status of [403,404,429,503])assert.equal((await lookup(root+status)).status,status)
 assert.deepEqual(calls.map(x=>+x.slice(root.length)),[403,404,429,503,503])
 assert.equal(backoff(429,'2'),2000)
 assert.equal(backoff(429,new Date(10000).toUTCString(),0),null)
 const c=new AbortController()
 const pending=lookup(root+'500',{signal:c.signal})
 setTimeout(()=>c.abort(),20)
 await assert.rejects(pending,{name:'AbortError'})
 assert.equal(calls.length,6)
})
test('Shared extractor concurrency, cancellation and duplicate registry IDs',async t=>{
 for(const id of ['GuardaPlay','Eurostream','AnimeWorld','AnimeSaturn','Uqload','VixSrc','direct','public-player'])assert.ok(extractors.ids.includes(id))
 const a={id:'a',supports:()=>true,resolve:()=>({})}
 assert.throws(()=>registry([a,a]))
 let active=0,peak=0
 const c=new AbortController()
 t.mock.method(globalThis,'fetch',async()=>{
   peak=Math.max(peak,++active)
   await new Promise(resolve=>setTimeout(resolve,10))
   active--
   return new Response(null)
 })
 const ctx=context({signal:c.signal})
 await Promise.all(Array.from({length:12},(_,i)=>ctx.request(root+i)))
 assert.equal(peak,4)
 c.abort()
 await assert.rejects(ctx.request(root+'cancel'),{name:'AbortError'})
})
test('D1 records staff checks only, no raw links, no publication of private drafts',async()=>{
 const db=local()
 const {id}=await manage(db,'save',{name:'Draft',movies:[{title:'Film',url:root+'f.mpd'}]})
 const {playId}=(await manage(db,'review',{id})).movies[0]
 const data={id,playId}
 for(const action of ['history','diagnose','record','language']){
   const response=await app.fetch(new Request(root+'admin/'+action,{method:'POST'}),{DB:db},{})
   assert.equal(response.status,403)
 }
 const diagnosis=await manage(db,'diagnose',data)
 assert.equal(diagnosis.streams[0].format,'DASH')
 assert.equal(diagnosis.state,'candidate')
 const attempt={url:root+'f.mpd?token=redacted',host:'media.example.org',extractor:'direct',ms:32,http:403,state:'denied'}
 assert.equal(safeAttempt({...attempt,host:attempt.url}).host,'')
 await manage(db,'record',{...data,attempts:[attempt]})
 const {history}=await manage(db,'history',data)
 assert.equal(history[0].attempts[0].state,'denied')
 assert.doesNotMatch(JSON.stringify(history),/token|https|redacted/)
 assert.deepEqual(await films(db),[])
 await assert.rejects(manage(db,'diagnose',{...data,key:'bad'}))
})
test('A denied playlist is dropped before initiating a second browser request',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403}))
 const r=await prepareStreams({streams:[root+'denied.m3u8',root+'backup.mp4']})
 assert.deepEqual(r.streams,[root+'backup.mp4'])
})
test('Public Play only logs resolver evidence under a server-selected episode',async()=>{
 const db=local(),tasks=[]
 const {id}=await manage(db,'save',{name:'Film',movies:[{title:'Demo',url:root+'f.mp4'}]})
 await manage(db,'publish',{id,publish:true})
 const {playId}=(await films(db))[0]
 const response=await app.fetch(new Request(root+'media?id='+playId+'&key=S6%20E8',{method:'POST',headers:{Origin:'https://www.auratv.it'}}),{DB:db},{waitUntil:t=>tasks.push(t)})
 await Promise.all(tasks)
 assert.equal(response.status,200)
 const {history}=await manage(db,'history',{id,playId})
 assert.equal(history[0].scope,'resolver')
 assert.equal(history[0].episode,'')
 assert.equal(history[0].attempts.at(-1).state,'candidate')
 assert.doesNotMatch(JSON.stringify(history),/f\.mp4|https|playing/)
})
test('GuardaPlay follows only numbered options carrying the exact body post ID and film type',async t=>{
 const db=local(), calls=[]
 const page='https://guardaplay.autos/movies/movie/'
 const frame=(n,id=42,type=1,extra='')=>'<iframe data-src="/?trembed='+n+'&#038;trid='+id+'&#038;trtype='+type+extra+'"></iframe>'
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   if(url===page)return new Response('<body class="single postid-42">'+frame(0)+frame(0)+frame(1)+frame(2,43)+frame(3,42,2)+frame(4,42,1,'&next=bad')+'</body>')
   if(url.endsWith('trembed=0&trid=42&trtype=1'))return new Response('<iframe src="https://uqload.vc/e/abcdefghijkl"></iframe>')
   if(url.endsWith('trembed=1&trid=42&trtype=1'))return new Response('<iframe src="https://vixsrc.to/movie/42/"></iframe>')
   if(url.includes('uqload.vc'))return new Response('<form><input name="captcha"></form>')
   if(url.includes('vixsrc.to'))return Response.json({sources:[{url:root+'movie.mpd'}]})
   throw Error('unexpected target')
 })
 const {id}=await manage(db,'save',{name:'Film',cards:[{page,title:'Film'}]})
 await manage(db,'publish',{id,publish:true})
 const playId=(await manage(db,'review',{id})).movies[0].playId
 const get=path=>app.fetch(new Request(root+'media?id='+playId+path,{method:path.includes('details')?'GET':'POST',headers:{Origin:'https://www.auratv.it'}}),{DB:db},{})
 const listing=await (await get('&details=1')).json()
 assert.deepEqual(listing.streams,[])
 assert.deepEqual(calls,[page])
 const resolved=await (await get('&expand=1')).json()
 assert.equal(resolved.extractor,'GuardaPlay')
 assert.equal(resolved.blocked,true)
 assert.equal(resolved.candidates[0].format,'DASH')
 assert.deepEqual(resolved.streams,[root+'movie.mpd'])
 assert.equal(calls.filter(s=>s.includes('trembed')).length,2)
 assert.equal(calls.filter(s=>s.includes('uqload.vc')).length,1)
 assert.equal(calls.length,6)
})
test('Rendering a Eurostream episode card must not request playback hosts',async t=>{
 const {discover}=await import('../_worker/episodes.mjs')
 const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403}))
 const r=await discover('1x01 Pilot <a href="https://clicka.cc/path">film</a>',new URL('https://eurostream.buzz/serie/'),'S1 E1','auto','info')
 assert.equal(r.info.episodeTitle,'Pilot')
 assert.equal(fetch.mock.callCount(),0)
})
test('The official player is limited to a published movie, not arbitrary embeds or a challenge',async t=>{
 const {playback}=await import('../_worker/playback.mjs')
 const {resolveAll}=await import('../_worker/episodes.mjs')
 const {embeddedFilm}=await import('../players.mjs')
 const page='https://uqload.vc/e/abcdefghijkl'
 for(const invalid of [page+'?next=1',page+'#ad',page.replace('.vc','.vc.example.org'),'https://vixsrc.to/movie/42/'])assert.equal(embeddedFilm(invalid),'')
 let challenge=false
 t.mock.method(globalThis,'fetch',async()=>new Response('<style>.grecaptcha-badge{display:none}</style><form><input name="'+(challenge?'captcha':'file_code')+'"></form>'))
 for(challenge of [false,true]){
   const ctx=context()
   ctx.inlinePlayer=true
   const data=await resolveAll([page],ctx)
   const result=await playback({...data,provider:'guardaplay.autos'},root,'',ctx)
   assert.equal(result.inline,challenge?undefined:page)
   assert.deepEqual(result.streams,[])
 }
})
test('Additional channel roots allow title pages only',async()=>{
 const {source}=await import('../_worker/sites.mjs')
 for(const url of ['https://ad.altadefinizionex.bid/film/123-test.html','https://sc.streaming-community.report/titles/123-test']){
   assert.equal(source(url)?.href,url)
   assert.equal(source(url+'?url=other'),undefined)
   assert.equal(source(new URL('/login',url).href),undefined)
 }
})
test('Series alternatives require a listed season and episode and a matching player ID',async()=>{
 const {listedPlayer}=await import('../_worker/alternatives.mjs')
 const {matchedVix}=await import('../players.mjs')
 const page='https://guardaseriex.fun/serie-tv/123-a-show-streaming'
 const base='https://vixsrc.to/tv/123'
 const props=episode=>JSON.stringify({alt:{base,stagioni:[[2,[1,4]]],s:2,e:episode}})
 assert.equal(listedPlayer(JSON.stringify(props(4)),page,'S2 E4'),base+'/2/4')
 assert.equal(listedPlayer(props(3),page,'S2 E3'),'')
 assert.equal(listedPlayer(props(4),page,'S1 E4'),'')
 assert.equal(listedPlayer(props(4),page.replace('123','124'),'S2 E4'),'')
 for(const invalid of [base+'/1/4',base+'/2/4?redirect=1',base+'/2/4#x','https://vixsrc.to/movie/123','https://vixsrc.to.evil.org/tv/123/2/4'])assert.equal(matchedVix(invalid,'S2 E4'),'')
 assert.equal(matchedVix(base+'/2/4',''),'')
})
test('Auto playback keeps Uqload inside Aura, with one matching same-tab backup',async()=>{
 const {playback}=await import('../_worker/playback.mjs')
 const ctx=Object.assign(context(),{player40:true,inlinePlayer:true})
 const inline='https://uqload.vc/e/abcdefghijkl'
 const sameTab='https://vixsrc.to/tv/42/2/4'
 const data={provider:'eurostreamings.digital',episode:'S2 E4',embeds:[sameTab+'0',inline,sameTab],streams:[]}
 const result=await playback(data,root,'',ctx)
 assert.equal(result.inline,inline)
 assert.equal(result.sameTab,sameTab)
 ctx.denied.add(inline)
 ctx.denied.add(sameTab)
 const denied=await playback(data,root,'',ctx)
 assert.equal(denied.inline,undefined)
 assert.equal(denied.sameTab,undefined)
})
test('Eurostream fallback runs only for a published matching episode at Play',async t=>{
 const db=local()
 const {id}=await manage(db,'save',{name:'TV',cards:[{page:'https://eurostreamings.digital/my-show/',title:'My Show',year:'2025'}]})
 await manage(db,'publish',{id,publish:true})
 const [{playId}]=await films(db)
 let year='2025'
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   const host=new URL(url).hostname
   if(host==='eurostreamings.digital')return new Response('1x01 Pilot <a href="https://clicka.cc/path">Video</a>')
   if(host!=='guardaseriex.fun')return new Response('',{status:403})
   if(url.includes('/cerca?'))return new Response('<a href="/serie-tv/42-my-show" title="My Show"></a>')
   if(url.includes('/serie-tv/'))return new Response('<title>My Show streaming ITA ('+year+') - Guardaserie</title><h1>My Show</h1><a href="/guarda/42-my-show/1-1"></a>')
   return new Response('{"alt":{"base":"https://vixsrc.to/tv/42","stagioni":[[1,[1]]],"s":1,"e":1}}')
 })
 const get=async(key,method='POST')=>(await app.fetch(new Request(root+'media?id='+playId+'&key='+key+'&player=40&variant=auto&fallback=1',{method,headers:{Origin:'https://www.auratv.it'}}),{DB:db},{})).json()
 assert.equal((await get('S1 E2')).sameTab,undefined)
 assert.equal((await get('S1 E1','GET')).sameTab,undefined)
 assert.equal(calls.some(url=>url.includes('guardaseriex')),false)
 assert.equal((await get('S1 E1')).sameTab,'https://vixsrc.to/tv/42/1/1')
 year='2021'
 assert.equal((await get('S1 E1')).sameTab,undefined)
})
test('A matching AnimeWorld edition can recover an AnimeSaturn episode, preserving its language',async t=>{
 const {expandPlayback}=await import('../_worker/alternatives.mjs')
 const film={page:'https://www.animesaturn.net/anime/a-show',title:'A Show (ITA)'}
 const row={provider:'www.animesaturn.net',streams:[],episode:'S1 E1'}
 let label='A Show'
 t.mock.method(globalThis,'fetch',async url=>{
   if(url.includes('/search?'))return new Response('<a href="/play/a-show.abc" class="name">'+label+'</a>')
   if(url.endsWith('/play/a-show.abc'))return new Response('<a href="/play/a-show.abc/xyz" data-episode-num="1"></a>')
   return Response.json({name:'xyz',grabber:root+'ok.mp4'})
 })
 const read=()=>expandPlayback(film,row,'S1 E1',context())
 assert.deepEqual((await read()).streams,[])
 label=film.title
 assert.deepEqual((await read()).streams,[root+'ok.mp4'])
 assert.deepEqual((await expandPlayback(film,row,'S1 E2',context())).streams,[])
})
test('Absolute numbering in saga listings ignores repeated numbers from spin-offs',async()=>{
 const {episodes}=await import('../_worker/episodes.mjs')
 const url=new URL('https://eurostreamings.digital/anime/')
 const html='<article class="category-anime-cartoni-animati">\n<div class="su-spoiler-title">Saga Uno (ep. 1 - 53)</div>\n001 Pilot <a href="https://example.org/a.mp4">Video</a><br>002 Next <a href="https://example.org/b.mp4">Video</a><br>001 Another <a href="https://example.org/c.mp4">Video</a>'
 const rows=episodes(html,url)
 assert.deepEqual(rows.map(([key])=>key),['S1 E1','S1 E2'])
 assert.deepEqual(rows[0][1].variants.get('ITA'),['https://example.org/a.mp4'])
})
test('The catalogue index is pinned to the same published title, year and listed episode',async()=>{
 const {indexedPlayer}=await import('../_worker/alternatives.mjs')
 const index=JSON.parse(readFileSync(new URL('../_worker/player-index.json',import.meta.url)))
 for(const [title,record] of Object.entries(index)){
   const film={title,playId:record.playId,year:record.year}
   const [s,keys]=record.seasons?.[0]||[]
   const key=keys?'S'+s+' E'+keys[0]:''
   assert.equal(indexedPlayer(film,key),'https://vixsrc.to/'+(keys?'tv/'+record.id+'/'+s+'/'+keys[0]:'movie/'+record.id))
   assert.equal(indexedPlayer({...film,playId:'different'},key),'')
   assert.equal(indexedPlayer({...film,title:'Different title'},key),'')
   if(record.year)assert.equal(indexedPlayer({...film,year:1750},key),'')
   assert.equal(indexedPlayer(film,'S999 E9999'),'')
   if(keys)assert.equal(indexedPlayer(film,''),'')
 }
})
