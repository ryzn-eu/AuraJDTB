import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import service from '../_worker/cms.mjs'
import {archive,archiveDetail,parseArchive,saveMovies} from '../_worker/archive.mjs'

const root='https://guardaplay.autos/'
const page=`<a class="page-link current">2</a><a href="/page/1413/">1413</a>
<li id="post-88" class="movies category-horror category-dramma"><article>
<h2 class="entry-title">L&#8217;isola</h2><img src="//image.tmdb.org/t/p/w500/test.jpg">
<span class="year">1999</span><span>TMDB</span> 7.59<a href="/movies/isola/"></a></article></li>`
test('Index checks page identity, metadata and real permalinks',()=>{
 const {movies,total}=parseArchive(page,2)
 assert.equal(total,1413)
 assert.deepEqual(movies[0].card,[88,'L’isola','1999','test.jpg',['Horror','Drammatico'],7.6])
 assert.throws(()=>parseArchive(page,1))
 assert.throws(()=>parseArchive(page.replace('/movies/','https://invalid.example/movies/'),2))
})
test('Archive is private, pages by post without overlap and stops when the list is withdrawn',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../_worker/schema.sql',import.meta.url),'utf8'))
 const db={prepare(query){
   const stmt=sql.prepare(query)
   let params=[]
   return {bind(...args){params=args;return this},first:()=>stmt.get(...params),all:()=>({results:stmt.all(...params)})}
 }}
 const req=new Request('https://example.org/archive')
 assert.equal((await service.fetch(req,{DB:db},{})).status,401)
 const data=Array.from({length:810},(_,n)=>({post:n+1,slug:'title-'+n,card:[n+1,'Title '+n]}))
 sql.prepare(saveMovies).run(1,JSON.stringify(data))
 assert.equal(sql.prepare(saveMovies).run(2,JSON.stringify(data)).changes,0)
 sql.prepare("INSERT INTO sources(id,name,url,movies,published,updated,checked) VALUES('a','a',?,'[]',1,1,1)").run('sites:'+root)
 const first=await archive(db,new URLSearchParams())
 const last=await archive(db,new URLSearchParams({before:first.next}))
 assert.equal(first.cards.length,800)
 assert.equal(last.cards.length,10)
 assert.equal(new Set([...first.cards,...last.cards].map(c=>c[0])).size,810)
 assert.equal(last.next,null)
 sql.exec('UPDATE sources SET published=0')
 assert.deepEqual(await archive(db,new URLSearchParams()),{cards:[]})
})
test('Detail selects the exact movie and only the inline Uqload option',async()=>{
 const html=`<body class="postid-88"><div class="description">Guarda: <p>Trama</p></div>
 <a href="#options-0"><span class="server">VixSrc</span></a>
 <a href="#options-1"><span class="server">Uqload -ITA</span></a>
 <iframe src="/?trembed=0&amp;trid=88&trtype=1"></iframe>
 <iframe src="/?trembed=1&amp;trid=88&trtype=1"></iframe>`
 const ctx={request:async url=>{
   if(url===root+'movies/isola/')return new Response(html)
   assert.equal(url,root+'?trembed=1&trid=88&trtype=1')
   return new Response('<iframe src="https://uqload.vc/e/abcdefghijkl"></iframe>')
 }}
 const movie=await archiveDetail(88,'isola',ctx)
 assert.equal(movie.info.description,'Trama')
 assert.equal(movie.inline,'https://uqload.vc/e/abcdefghijkl')
 await assert.rejects(archiveDetail(89,'isola',ctx))
 await assert.rejects(archiveDetail(88,'../other',ctx))
})
test('The first successful lookup persists in D1 and survives the index going offline',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../_worker/schema.sql',import.meta.url),'utf8'))
 const db={prepare(q){
   const stmt=sql.prepare(q)
   let params=[]
   return {bind(...args){params=args;return this},first:()=>stmt.get(...params),run:()=>stmt.run(...params)}
 }}
 sql.prepare("INSERT INTO sources(id,name,url,movies,published,updated,checked) VALUES('a','a',?,'[]',1,1,1)").run('sites:'+root)
 sql.prepare(saveMovies).run(1,JSON.stringify([{post:88,slug:'isola',card:[88,'Isola']}]))
 const params=new URLSearchParams('post=88')
 const url='https://uqload.vc/e/abcdefghijkl'
 const first=await archive(db,params,{request:async target=>new Response(target===root+'movies/isola/'?
   '<body class="postid-88"><a href="#options-1"><span class="server">Uqload</span></a><iframe src="/?trembed=1&amp;trid=88&trtype=1"></iframe>':
   '<iframe src="'+url+'"></iframe>')})
 assert.equal(first.inline,url)
 assert.equal(sql.prepare('SELECT count(*) n FROM gp_details').get().n,1)
 const second=await archive(db,params,{request:()=>assert.fail('unexpected index lookup')})
 assert.equal(second.inline,url)
})
