import {titleKey,visible} from '../stream-engine.mjs'
import {activeArchive} from './archive.mjs'

const key=s=>titleKey(String(s||'').replace(/\s*[(\[]\d{4}[)\]]$/,'')).replaceAll(' ','')
const short=s=>key(String(s||'').split(/\s+[-–—]\s+|:\s+/)[0])
const titles=m=>[m.title,m.originalTitle,...(m.aliases||[])].filter(Boolean)
const conflicts=(a,b)=>['tmdbId','imdbId'].some(k=>a[k]&&b[k]&&String(a[k])!==String(b[k]))
const mins=m=>Number(String(m.duration||'').match(/^(\d+)\s*(?:min)?$/i)?.[1])
function evidence(a,b){
 if(a.director&&b.director&&key(a.director)!==key(b.director))return false
 return !mins(a)||!mins(b)||Math.abs(mins(a)-mins(b))<=5
}

// Build the complete index once per import, never per /films or Play.
export function movieIndex(rows){
 const fields=new Map()
 const add=(field,value,m)=>{
   if(!value)return
   const k=field+'|'+value
   if(!fields.has(k))fields.set(k,new Map())
   fields.get(k).set(m.playId,m)
 }
 const lookup=(field,value)=>[...fields.get(field+'|'+value)?.values()||[]]
 function include(m){
   if(m.series||!m.playId||!m.title)return
   for(const f of ['tmdbId','imdbId'])add(f,m[f],m)
   for(const name of titles(m)){
     add('title',key(name),m)
     add('short',short(name),m)
   }
 }
 rows.forEach(include)
 function match(m){
   const review=reason=>({reason:'review-'+reason,id:null})
   const choose=(matches,reason)=>{
     if(matches.length!==1)return review('ambiguous')
     const target=matches[0]
     if(conflicts(m,target)||target.hidden)return review('conflict')
     return {reason,id:target.playId}
   }
   const tmdb=lookup('tmdbId',m.tmdbId),imdb=lookup('imdbId',m.imdbId)
   if(tmdb.length&&imdb.length&&!imdb.some(x=>x.playId===tmdb[0].playId))return review('ids')
   if(tmdb.length)return choose(tmdb,'tmdb')
   if(imdb.length)return choose(imdb,'imdb')
   if(!m.year)return review('year')
   const year=x=>String(x.year)===String(m.year)
   const exact=(name,field)=>lookup('title',key(name)).filter(x=>year(x)&&key(x[field])===key(name))
   for(const field of ['originalTitle','title']){
     if(!m[field])continue
     const hits=exact(m[field],field)
     if(hits.length){
       const compatible=hits.filter(x=>evidence(m,x))
       if(!compatible.length)return review('edition')
       return choose(compatible,field)
     }
   }
   const near=[...new Set(titles(m).flatMap(n=>lookup('short',short(n))))].filter(x=>!x.year||Math.abs(+m.year-Number(x.year))<=1)
   const proof=near.filter(x=>x.year&&m.director&&x.director&&mins(m)&&mins(x)&&evidence(m,x))
   if(proof.length)return choose(proof,'director-duration')
   const alias=near.filter(x=>year(x)&&evidence(m,x)&&titles(x).some(n=>titles(m).map(key).includes(key(n))))
   if(alias.length)return choose(alias,'alias')
   return near.length?review('year-or-title'):{reason:'new',id:crypto.randomUUID()}
 }
 return {include,match}
}

export async function buildIndex(db,previous){
 const {results}=await db.prepare('SELECT movies,published FROM sources ORDER BY updated DESC').all()
 const cards=[]
 for(const row of results)for(const m of JSON.parse(row.movies)){
   if(m.kind!=='film'||m.directory||m.series)continue
   cards.push({...m,hidden:!row.published||!visible(m)})
 }
 const active=await activeArchive(db)
 const archive=await db.prepare('SELECT card FROM gp_movies').all()
 for(const {card} of archive.results){
   const [post,title,year]=JSON.parse(card)
   cards.push({playId:'gp-'+post,title,year,hidden:!active})
 }
 for(const r of previous)if(r.aura_movie_id)cards.push({...JSON.parse(r.metadata),playId:r.aura_movie_id})
 return movieIndex(cards)
}
