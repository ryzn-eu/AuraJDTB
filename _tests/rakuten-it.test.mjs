import test from 'node:test'
import assert from 'node:assert/strict'
import {collectOffers,publicCard,offerOK,rakutenResponse} from '../_worker/rakuten-it.mjs'
import worker from '../_worker/cms.mjs'

const avod={kind:'avod',is_recurring:false}
const movie=n=>({type:'movies',id:'film-'+n,numerical_id:n,title:'Film '+n,year:2025,duration:82,genres:[{name:'Azione'}],
 labels:{purchase_types:[avod]},images:{standard_artwork:'https://images-1.rakuten.tv/storage/a.jpg'}})
const details=n=>({type:'movies',id:'film-'+n,order_options:[{purchase_type:avod,price_without_currency:0}]})
test('Rakuten IT requires an advertised non-recurring zero-price movie and a matching detail',()=>{
 assert(offerOK(movie(1),details(1)))
 assert(!offerOK(movie(1),details(2)))
 assert(!offerOK({...movie(1),trailer:true},details(1)))
 assert(!offerOK(movie(1),{...details(1),order_options:[{purchase_type:avod,price_without_currency:0.99}]}))
 assert(!offerOK(movie(1),{...details(1),order_options:[{purchase_type:{...avod,is_recurring:true},price_without_currency:0}]}))
 assert(!publicCard({...movie(1),id:'../test'}))
 assert(!publicCard({...movie(1),images:{standard_artwork:'https://fake.rakuten.tv/a.jpg'}}))
})
test('Rakuten checks all pages, refuses reordered or incomplete results and rechecks new offers',async()=>{
 const rows=Array.from({length:101},(_,i)=>movie(i+1))
 const page=n=>({meta:{pagination:{page:n,count:101,per_page:100,total_pages:2,offset:100*(n-1)}},data:rows.slice((n-1)*100,n*100)})
 const prev=rows.slice(0,100).map(publicCard)
 const first={data:{id:'free-all-movies',type:'lists',category:'avod',content_type:'Movie',is_recommendation:false,contents:page(1)}}
 const read=async path=>path==='lists/free-film-gratis'?first:path==='lists/free-all-movies/contents'?page(2):{data:details(101)}
 assert.equal((await collectOffers(prev,read)).length,101)
 rows[100]=movie(45)
 await assert.rejects(collectOffers(prev,read),/duplicate/)
 rows.pop()
 await assert.rejects(collectOffers(prev,read),/partial/)
})
test('Rakuten feed is authenticated and returns only a committed unexpired snapshot',async()=>{
 const req=new Request('https://localhost/films?rakuten=it')
 assert.equal((await worker.fetch(req,{},{})).status,401)
 let stamp=Date.now()
 const db={prepare(){return {first:()=>({stamp,total:2}),bind(){return this},all:()=>({results:[1,2].map(n=>({cards:JSON.stringify([publicCard(movie(n))])}))})}}}
 const json=async()=>await (await rakutenResponse(db,{})).json()
 assert.deepEqual((await json()).cards.map(c=>c[0]),[1,2])
 stamp-=4*86400000
 assert.deepEqual((await json()).cards,[])
})
