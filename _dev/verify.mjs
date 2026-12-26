// Run against a private read-only source copy. No network or provider requests.
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {localDB} from './sqlite.mjs'
import {providerCards,saveSelection} from '../_worker/providers.mjs'
import {catalogueService} from '../_worker/cms.mjs'
const [original,candidate]=process.argv.slice(2)
const baseline=new DatabaseSync(original,{readOnly:true})
const {sql,db}=localDB(':memory:')
sql.exec(readFileSync(new URL('../_worker/schema.sql',import.meta.url),'utf8'))
sql.exec(readFileSync(new URL('../_worker/migrations/001_provider_sources.sql',import.meta.url),'utf8'))
sql.prepare('ATTACH DATABASE ? AS snapshot').run('file:'+candidate+'?mode=ro')
const tables=['sources','gp_movies','gp_players','gp_details','video_ready','gp_opens','film_plays']
for(const name of [...tables,'movie_sources','provider_sync_history']){
 sql.exec('INSERT INTO main.'+name+' SELECT * FROM snapshot.'+name)
 if(tables.includes(name)){
   const query='SELECT * FROM '+name+' ORDER BY rowid'
   assert.deepEqual(sql.prepare(query).all(),baseline.prepare(query).all())
 }
}
sql.exec('DETACH DATABASE snapshot')
console.log('Identical original tables:',tables)
const rows=sql.prepare('SELECT * FROM movie_sources').all()
assert(rows.length>0)
assert.equal(rows.length,new Set(rows.map(r=>r.aura_movie_id)).size)
const stamp=Math.max(...rows.map(r=>r.last_synced_at))
const input=rows.map(r=>({id:r.provider_content_id,movie:JSON.parse(r.metadata)}))
const run=await saveSelection(db,input,stamp+100)
assert.equal(run.changed,0)
assert.deepEqual(rows,sql.prepare('SELECT * FROM movie_sources').all())
await assert.rejects(saveSelection(db,[],stamp+200))
await assert.rejects(saveSelection(db,[input[0],input[0]],stamp+300))
assert.deepEqual(rows,sql.prepare('SELECT * FROM movie_sources').all())
const films=async flag=>{
 const response=await catalogueService.fetch(new Request('https://localhost/films'),
   {DB:db,viewer:{external:false},RAKUTEN_CATALOG:flag},{})
 assert(response.ok)
 return response.json()
}
const before=await films('disabled'),after=await films('enabled')
assert.deepEqual(before.films,after.films)
assert.deepEqual(before.trending,after.trending)
assert.deepEqual(before.archive,after.archive)
assert.equal(after.sources.length,rows.length)
assert.equal(after.comingSoon.length,0)
const expired=await providerCards(db,{},[],[],true,stamp+86400001)
assert(expired.every(c=>c.created&&!c.source))
console.log('Native catalogue, existing IDs, player routes and trends unchanged. Sources:',rows.length)
console.log('No rows changed on repeat, empty or duplicate import. Stale links suppressed.')
sql.exec(readFileSync(new URL('../_worker/migrations/001_provider_sources.down.sql',import.meta.url),'utf8'))
assert.equal(sql.prepare('SELECT COUNT(*) n FROM movie_sources_001_saved').get().n,rows.length)
for(const name of tables){
 const query='SELECT * FROM '+name+' ORDER BY rowid'
 assert.deepEqual(sql.prepare(query).all(),baseline.prepare(query).all())
}
console.log('Rollback on an isolated copy preserved associations and baseline.')
