import test from 'node:test'
import assert from 'node:assert/strict'
import {links,normalizeMovie,offer} from '../_worker/rakuten.mjs'
import {movieIndex} from '../_worker/movie-match.mjs'
import {syncProvider} from '../_worker/providers.mjs'

const cold={playId:'gp-5718',title:'Cold blood - Senza pace',year:'2019',imdbId:'tt9082020',tmdbId:595985}
const earth={playId:'gp-39943',title:"The Wandering Earth - L'inizio",year:'2023'}
test('Direct player links are built from the content ID only',()=>{
 assert.equal(links('cold-blood-senza-pace').official_playback_url,
   'https://www.rakuten.tv/it/player/movies/stream/cold-blood-senza-pace')
 for(const v of ['','../movies','//localhost','blob:','http://127.0.0.1','x?next=','%2e','a#','a/b','a.b',null])
   assert.throws(()=>links(v))
})
test('Italian catalogue matches only a single compatible movie and prefers stable IDs',()=>{
 const index=movieIndex([cold,earth])
 assert.equal(index.match({...cold,title:'Cold Blood'}).reason,'tmdb')
 assert.equal(index.match({...cold,tmdbId:null}).reason,'imdb')
 assert.equal(index.match({title:'COLD BLOOD – senza pace',year:2019}).id,'gp-5718')
 assert.equal(index.match({title:'The Wandering Earth: L’inizio',year:2023}).id,earth.playId)
 assert.equal(index.match({...earth,year:2022}).id,null)
 assert.equal(index.match({title:cold.title,year:2019,imdbId:'tt0137523'}).id,null)
 assert.equal(index.match({title:cold.title,year:2021}).reason,'new')
 assert.equal(index.match({title:'La storia infinita',year:1984}).reason,'new')
})
test('No reassignment of another edition, ambiguous names or series',()=>{
 const index=movieIndex([cold,{...cold,playId:'other'}, {...earth,series:true}])
 assert.equal(index.match(cold).id,null)
 assert.equal(index.match(earth).reason,'new')
 const editions=movieIndex([{...cold,duration:'91 min',director:'Frédéric Petitjean'}])
 assert.equal(editions.match({title:cold.title,year:2019,duration:'112 min'}).id,null)
})
test('Artwork, metadata and market checks are independent of page visibility',()=>{
 const m=normalizeMovie({...cold,poster:'https://images-0.rakuten.tv.attacker.invalid/a',backdrop:'javascript:alert(1)',
    description:'<script>test</script>',audio:['Italiano','Italiano']})
 assert.equal(m.poster,undefined)
 assert.equal(m.backdrop,undefined)
 assert.deepEqual(m.audio,['Italiano'])
 assert(!m.description.includes('<'))
 assert.throws(()=>offer({type:'movies',id:'cold-blood-senza-pace'},Date.now()))
})
test('Scheduling is inert without an authorized binding',async()=>{
 await syncProvider({RAKUTEN_CATALOG:'enabled'},Date.now())
 await syncProvider({},Date.now())
})
