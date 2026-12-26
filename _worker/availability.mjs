import {videoURL,embeddedFilm,matchedVix} from '../players.mjs'
import {context} from './extractors.mjs'
import {visible} from '../stream-engine.mjs'
import {expandPlayback} from './alternatives.mjs'
import {resolveFilm} from './library.mjs'
import {playback} from './playback.mjs'
import {web} from './catalog.mjs'

const hour=3600000
const order={direct:0,inline:1,sameTab:2}
function plan(row,external){
 if(!row)return
 const {mode,url,episode}=row
 if(episode&&!/^S\d{1,3} E\d{1,4}$/.test(episode))return
 if(mode==='direct'&&videoURL(url)&&web(url)===url&&!new URL(url).search)return {mode,url}
 if(mode==='inline'&&embeddedFilm(url))return {mode,url}
 if(external&&mode==='sameTab'&&matchedVix(url,episode))return {mode,url}
}

// Only one winner for each episode leaves the Worker. A disabled
// entry never makes its way into search, recommendations or recent items.
export async function catalogueReady(db,films,external){
 const {results}=await db.prepare('SELECT play_id,episode,mode,url FROM video_ready WHERE failures<3').all()
 const byId=new Map()
 for(const row of results){
   const item=plan(row,external)
   if(!item)continue
   if(!byId.has(row.play_id))byId.set(row.play_id,[])
   byId.get(row.play_id).push([row.episode,item])
 }
 const output=[]
 for(const film of films){
   if(film.kind!=='film'){output.push(film);continue}
   const ready={}
   for(const id of [film.playId,...film.alternateIDs||[]]){
     for(const [key,item] of byId.get(id)||[]){
       if(!key&&film.series)continue
       if(!ready[key]||order[item.mode]<order[ready[key].mode])ready[key]=item
     }
   }
   const labels=Object.keys(ready).filter(Boolean).sort((a,b)=>a.localeCompare(b,'it',{numeric:true}))
   if(!labels.length&&!ready[''])continue
   if(labels.length)delete ready['']
   const {alternateIDs,url,streams,...card}=film
   const listing=labels.length?{series:true,firstEpisode:labels.find(k=>!k.endsWith(' E0'))||labels[0],
     latest:labels.at(-1),seasons:new Set(labels.map(x=>x.split(' ')[0])).size,episodeCount:labels.length}:{}
   output.push({...card,...listing,ready})
 }
 return output
}

// These checks are scheduled, never initiated by opening the catalogue.
// Never store a cookie, a bearer token, a signed URL or a redirected response.
export async function probeMedia(url,ctx){
 if(!videoURL(url)||web(url)!==url||new URL(url).search)return false
 const response=await ctx.request(url,{headers:{Range:'bytes=0-2047'},redirect:'error',
   credentials:'omit',signal:AbortSignal.timeout(4500)},'media')
 let reader
 try{
   if(!response.ok||!response.body)return false
   const size=Number(response.headers.get('content-range')?.split('/')[1]||response.headers.get('content-length'))
   reader=response.body.getReader()
   const {value}=await reader.read()
   if(!value?.length)return false
   const header=new TextDecoder().decode(value.subarray(0,2048))
   if(/\.m3u8$/i.test(url))return /^#EXTM3U\s/.test(header)&&/^#EXT(?:-X-STREAM-INF|INF):/m.test(header)
   if(/\.mpd$/i.test(url))return /<MPD[\s>]/.test(header)
   if(!(size>1000000))return false
   if(/\.(?:webm|mkv)$/i.test(url))return value.length>=4&&new DataView(value.buffer,value.byteOffset,4).getUint32(0)===0x1a45dfa3
   return /^(ftyp|moov|mdat|free)/.test(header.slice(4))
 }finally{if(reader)await reader.cancel();else await response.body?.cancel()}
}

async function check(db,film,cursor,now,apiKey){
 const ctx=context({filter:film.languageFilter||'all'})
 Object.assign(ctx,{player40:true,inlinePlayer:true,expand:true})
 if(!film.series){
   const saved=await db.prepare("SELECT mode,url FROM video_ready WHERE play_id=? AND episode='' AND failures<3").bind(film.playId).first()
   if(plan(saved,false))return
 }
 const info=await resolveFilm(film,{catalog:true},ctx)
 const labels=info.episodes||[]
 if(!labels.length&&film.series)return
 const first=labels.find(k=>!k.endsWith(' E0'))||labels[0]||''
 // Recheck the launch episode every third pass, and sweep the rest in order.
 const others=labels.filter(k=>k!==first)
 const slot=cursor%3===0?first:others[(cursor-Math.floor(cursor/3)-1)%others.length]||first
 const key=slot||''
 const existing=await db.prepare('SELECT * FROM video_ready WHERE play_id=? AND episode=?').bind(film.playId,key).first()
 if(existing&&existing.failures<3&&plan(existing,false))return
 const data=await resolveFilm(film,{label:key||null},ctx)
 if(key&&data.episode!==key)return
 const found=await expandPlayback(film,data,key,ctx)
 const resolved=await playback(found,'https://www.auratv.it',apiKey,ctx)
 let winner
 for(const url of (resolved.streams||[]).slice(0,3)){
   if(await probeMedia(url,ctx).catch(()=>false)){winner={mode:'direct',url};break}
 }
 // Provider-controlled players are never admitted by the presence of a URL
 // alone. Require a browser-confirmed entry for this title and host first.
 for(const mode of ['inline','sameTab']){
   if(winner||!resolved[mode])continue
   const item=plan({mode,url:resolved[mode],episode:key},true)
   if(!item)continue
   const proof=await db.prepare('SELECT 1 FROM video_ready WHERE play_id=? AND mode=? AND failures<3 AND checked>=? LIMIT 1')
     .bind(film.playId,mode,now-48*hour).first()
   if(proof)winner=item
 }
 if(winner){
   await db.prepare('INSERT OR REPLACE INTO video_ready(play_id,episode,mode,url,checked,failures) VALUES (?,?,?,?,?,0)')
     .bind(film.playId,key,winner.mode,winner.url,now).run()
 }else if(existing&&!data.unavailable){
   await db.prepare('UPDATE video_ready SET failures=failures+1 WHERE play_id=? AND episode=?').bind(film.playId,key).run()
 }
}
export async function refreshReady(env,now=Date.now()){
 const db=env.DB
 const {results}=await db.prepare(`SELECT m.value film,coalesce(q.cursor,0) cursor FROM sources s,json_each(s.movies) m
   LEFT JOIN video_queue q ON q.play_id=json_extract(m.value,'$.playId')
   WHERE s.published=1 AND json_extract(m.value,'$.kind')='film' AND coalesce(q.touched,0)<?
   GROUP BY coalesce(json_extract(m.value,'$.page'),json_extract(m.value,'$.playId')),json_extract(m.value,'$.languageFilter')
   ORDER BY coalesce(q.touched,0),json_extract(m.value,'$.playId') LIMIT 2`).bind(now-23*hour).all()
 await Promise.all(results.map(async row=>{
   const film=JSON.parse(row.film)
   if(!film.playId)return
   await db.prepare('INSERT OR REPLACE INTO video_queue(play_id,touched,cursor) VALUES(?,?,?)').bind(film.playId,now,row.cursor+1).run()
   if(visible(film))await check(db,film,row.cursor,now,env.UQLOAD_API_KEY).catch(()=>{})
 }))
}
