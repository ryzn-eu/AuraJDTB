import {buildIndex} from './movie-match.mjs'
import {links,normalizeMovie,readList,scope} from './rakuten.mjs'
import {titleKey} from '../stream-engine.mjs'

const hour=3600000
const where='provider=? AND catalog_identifier=? AND country=?'
const statement=(db,sql,...args)=>db.prepare(sql).bind(...scope,...args)
const fields=['provider','catalog_identifier','country','provider_content_id','aura_movie_id','match_reason',
 'tmdb_id','imdb_id','official_url','official_playback_url','playback_type','availability_status',
 'playback_status','is_free','metadata','metadata_hash','first_seen_at','last_synced_at','expires_at',
 'missing_since','last_seen_at']
const upsert='INSERT INTO movie_sources ('+fields.join(',')+') SELECT '+
 fields.map((_,i)=>"json_extract(value,'$["+i+"]')").join(',')+
 ' FROM json_each(?) WHERE 1 ON CONFLICT(provider,catalog_identifier,country,provider_content_id) DO UPDATE SET '+
 fields.slice(4).filter(k=>k!=='first_seen_at').map(k=>k+'=excluded.'+k).join(',')

async function hash(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function different(a,b){
 return ['imdbId','tmdbId'].some(k=>a[k]&&b[k]&&a[k]!==b[k])||
   (titleKey(a.title)!==titleKey(b.title)&&!(a.imdbId&&a.imdbId===b.imdbId||a.tmdbId&&a.tmdbId===b.tmdbId))
}

async function commit(db,entries,now,snapshot){
 const complete=!!snapshot
 if(!entries.length||new Set(entries.map(m=>m.id)).size!==entries.length)throw Error('invalid-selection')
 const {results}=await statement(db,'SELECT * FROM provider_availability WHERE '+where).all()
 const prior=new Map(results.map(r=>[r.provider_content_id,r]))
 const previous=results.filter(r=>r.is_free)
 if(complete&&entries.length<previous.length*.8)throw Error('large-change')
 const owners=new Map(results.filter(r=>r.aura_movie_id).map(r=>[r.aura_movie_id,r.provider_content_id]))
 let index
 const writes=[],rows=[]
 const report={total:entries.length,changed:0,missing:0,disabled:0,review:0,created:0,matched:0}
 for(const {id,movie,expires=null} of entries){
   const {official_url,official_playback_url}=links(id)
   const old=prior.get(id)
   prior.delete(id)
   const stored=old?JSON.parse(old.metadata):{}
   const clean=normalizeMovie(movie)
   if(old?.aura_movie_id&&different(stored,clean))throw Error('identity-change')
   const info={...stored,...clean}
   const metadata=JSON.stringify(info)
   const checksum=await hash(metadata)
   let match={reason:old?.match_reason,id:old?.aura_movie_id}
   if(!match.id){
     index??=await buildIndex(db,results)
     match=index.match(info)
     if(match.id&&owners.has(match.id))match={id:null,reason:'review-duplicate'}
     if(match.id){
       owners.set(match.id,id)
       index.include({...info,playId:match.id})
       if(match.reason==='new')report.created++
       else report.matched++
     }
   }
   if(!match.id)report.review++
   if(old&&old.metadata_hash===checksum&&old.is_free&&old.missing_since==null&&old.expires_at===expires&&
      old.match_reason===match.reason&&old.aura_movie_id===match.id)continue
   rows.push([...scope,id,match.id,match.reason,info.tmdbId||null,info.imdbId||null,official_url,official_playback_url,
     'external',match.id?'AVAILABLE_EXTERNAL':'PENDING_VERIFICATION','PENDING_VERIFICATION',1,
     metadata,checksum,now,now,expires,null,now])
   report.changed++
 }
 // A curated QA selection has no authority to remove any source.
 if(complete){
   const missing=[...prior.values()].filter(r=>r.is_free)
   if(missing.length>Math.max(3,previous.length*.2))throw Error('large-change')
   const first=[],confirmed=[]
   for(const r of missing){
     if(!r.missing_since)first.push([r.provider_content_id,r.last_verified_at])
     else if(now-r.missing_since>=22*hour)confirmed.push(r.provider_content_id)
   }
   report.missing=first.length
   report.disabled=confirmed.length
   if(first.length)writes.push(db.prepare(`UPDATE movie_sources SET missing_since=?,last_synced_at=?,
     last_seen_at=json_extract(j.value,'$[1]'),availability_status='PENDING_VERIFICATION'
     FROM json_each(?) j WHERE ${where} AND provider_content_id=json_extract(j.value,'$[0]')`)
     .bind(now,now,JSON.stringify(first),...scope))
   if(confirmed.length)writes.push(db.prepare(`UPDATE movie_sources SET is_free=0,last_synced_at=?,
     availability_status='UNAVAILABLE' WHERE ${where} AND provider_content_id IN (SELECT value FROM json_each(?))`)
     .bind(now,...scope,JSON.stringify(confirmed)))
 }
 // One D1 batch transaction, bounded JSON parameters, no writes for unchanged cards.
 for(let i=0;i<rows.length;i+=40)writes.push(db.prepare(upsert).bind(JSON.stringify(rows.slice(i,i+40))))
 writes.push(statement(db,`INSERT INTO provider_sync_history
   (provider,catalog_identifier,country,started,snapshot,status,total,changed,missing,disabled,review)
   VALUES (?,?,?,?,?,?,?,?,?,?,?)`,now,snapshot,complete?'complete':'selection',
   report.total,report.changed,report.missing,report.disabled,report.review))
 await db.batch(writes)
 return report
}

// Internal maintenance function. No public import or user-supplied URLs.
export const saveSelection=(db,entries,now)=>commit(db,entries,now,null)
export async function syncProvider(env,now){
 const db=env.DB
 if(env.RAKUTEN_CATALOG!=='enabled'||!env.RAKUTEN_FEED?.fetch)return
 const last=await statement(db,'SELECT started,status FROM provider_sync_history WHERE '+where+' ORDER BY started DESC LIMIT 3').all()
 const failures=last.results.filter(r=>r.status==='failed').length
 if(last.results[0]?.status==='failed'&&failures===3&&last.results[0].started>now-47*hour)return
 const claim=await db.prepare(`INSERT INTO daily_jobs(job,claimed) VALUES('rakuten-it',?)
   ON CONFLICT(job) DO UPDATE SET claimed=excluded.claimed WHERE claimed<? RETURNING claimed`).bind(now,now-22*hour).first()
 if(!claim)return
 try{
   const {entries,snapshot}=await readList(env.RAKUTEN_FEED,now)
   return await commit(db,entries,now,snapshot)
 }catch(e){
   const code=/^[a-z-]{2,36}$/.test(e.message)?e.message:'sync-failed'
   await statement(db,`INSERT INTO provider_sync_history(provider,catalog_identifier,country,started,status,error)
     VALUES(?,?,?,?,'failed',?)`,now,code).run()
   console.warn({event:'provider_sync_failed',code})
 }
}

// Cache only non-personal, sanitized provider records. Authentication runs before this code.
async function records(db,ctx){
 const cache=globalThis.caches?.default
 let request
 if(cache){
   const latest=await statement(db,'SELECT max(started) version FROM provider_sync_history WHERE '+where).first()
   request=new Request('https://www.auratv.it/__private/it/providers/v1/'+latest.version)
   const hit=await cache.match(request).catch(()=>null)
   if(hit)return hit.json()
 }
 const {results}=await statement(db,`SELECT aura_movie_id,provider_content_id,match_reason,metadata,
   availability_status,first_seen_at,expires_at,last_verified_at,is_free,official_playback_url
   FROM provider_availability WHERE ${where} AND aura_movie_id IS NOT NULL`).all()
 if(cache&&results.length)ctx.waitUntil(cache.put(request,Response.json(results,{headers:{'Cache-Control':'max-age=21600'}})).catch(()=>{}))
 return results
}

export async function providerCards(db,ctx,listing,films,archive,now=Date.now()){
 const rows=await records(db,ctx)
 const catalog=new Map()
 for(const film of [...films,...listing]){
   if(film.kind!=='film'||film.series)continue
   for(const id of [film.playId,...film.alternateIDs||[]])catalog.set(id,film)
 }
 const cards=[]
 for(const row of rows){
   const id=row.aura_movie_id,slug=row.provider_content_id
   const target=catalog.get(id)
   const gp=/^gp-\d+$/.test(id)
   const created=row.match_reason==='new'
   if((gp&&!archive)||(!created&&!gp&&!target))continue
   const expires=Math.min(row.expires_at??Infinity,row.last_verified_at+24*hour)
   const active=row.is_free&&row.availability_status==='AVAILABLE_EXTERNAL'&&expires>now&&
     row.official_playback_url===links(slug).official_playback_url
   if(!active&&!created)continue
   const source=active?{provider:scope[0],id:slug,expires,priority:2,type:'external',playbackStatus:'PENDING_VERIFICATION'}:null
   cards.push({playId:target?.playId||id,created,source,added:row.first_seen_at,metadata:JSON.parse(row.metadata),
     status:active?'AVAILABLE_EXTERNAL':row.is_free?'SOURCE_EXPIRED':'UNAVAILABLE'})
 }
 return cards
}
