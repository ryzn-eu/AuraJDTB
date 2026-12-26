import {context} from './extractors.mjs'
import {fail} from './catalog.mjs'
import {resolveFilm,candidates} from './library.mjs'
import {playback} from './playback.mjs'

const states=new Set(['response','candidate','playing','timeout','network','missing','denied','limited','server','http',
  'manifest','segment','expired','short','decode','duration','incompatible','type','container','audio','gesture','external','empty'])
const number=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max?n:null
export function safeAttempt(row){
 return {host:/^[a-z0-9.-]{1,253}$/i.test(row.host||'')?row.host:'',
   extractor:/^[a-z0-9-]{1,32}$/i.test(row.extractor||'')?row.extractor:'player',
   http:number(row.http,599),ms:number(row.ms,120000),duration:number(row.duration,86400),
   format:['HLS','DASH','MP4','WebM','MKV','OGV','MOV'].includes(row.format)?row.format:null,
   compatible:row.state==='playing'?true:row.state==='incompatible'?false:null,
   state:states.has(row.state)?row.state:'network'}
}
function outcome(data){
 return data.streams?.length?'candidate':data.inline||data.sameTab?'external':data.blocked?'denied':data.missing?'missing':
   data.playbackStatus==='preview'?'short':data.externalPlayer||data.embeds?.length?'external':data.unavailable?'network':'empty'
}
async function record(db,id,playId,key,scope,attempts){
 const checked=Date.now()
 await db.prepare(`INSERT INTO stream_checks(source_id,play_id,episode,scope,checked,attempts)
   VALUES(?,?,?,?,?,?) ON CONFLICT(source_id,play_id,episode,scope)
   DO UPDATE SET checked=excluded.checked,attempts=excluded.attempts
   WHERE excluded.scope='staff' OR excluded.checked-stream_checks.checked>=60000`)
   .bind(id,playId,key,scope,checked,JSON.stringify(attempts)).run()
 return {checked,attempts}
}
// A public Play request can record only the Worker's observations, never
// browser assertions or unverified episode keys sent by a visitor.
export function recordResolution(db,source,data,attempts){
 const result=outcome(data)
 if(result==='candidate'){
   for(const c of data.candidates)attempts.push(safeAttempt({...c,extractor:data.extractor||'direct'}))
 }else attempts.push(safeAttempt({host:data.provider,extractor:data.extractor||'catalog',state:result}))
 return record(db,source.id,source.playId,data.episode||'','resolver',attempts)
}
// Staff-only results keyed by an existing list and film. No provider URLs or response bodies.
export async function diagnostics(db,route,data,film,{signal,origin,apiKey}){
 const key=data.key||''
 if(key&&!/^S\d{1,3} E\d{1,4}$/.test(key))fail('Episodio non valido.')
 if(route==='history'){
   const rows=await db.prepare('SELECT episode,scope,checked,attempts FROM stream_checks WHERE source_id=? AND play_id=? ORDER BY checked DESC LIMIT 20')
     .bind(data.id,film.playId).all()
   return {history:rows.results.map(r=>({...r,attempts:JSON.parse(r.attempts)}))}
 }
 if(route==='record'){
   if(!Array.isArray(data.attempts)||!data.attempts.length||data.attempts.length>128)fail('Risultati non validi.')
   const attempts=data.attempts.map(safeAttempt)
   return record(db,data.id,film.playId,key,'staff',attempts)
 }
 const attempts=[]
 const ctx=context({signal,filter:film.languageFilter,report:row=>attempts.push(safeAttempt(row))})
 ctx.expand=data.all===true
 const result=await resolveFilm(film,{label:key||null},ctx)
 const resolved=await playback(result,origin,apiKey,ctx)
 const {candidates:streams}=candidates(resolved)
 return {episodes:result.episodes,provider:result.provider,extractor:result.extractor,
   attempts,streams,hosts:[...new Set([...attempts.map(a=>a.host),...streams.map(c=>c.host),
     ...(result.embeds||[]).map(x=>new URL(x).hostname)])],
   state:outcome(resolved)}
}
