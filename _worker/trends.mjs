import {embeddedFilm} from '../players.mjs'
import {activeArchive,archiveDetail} from './archive.mjs'
import {context} from './extractors.mjs'
import {bodyText} from './catalog.mjs'

const hour=3600000
const day=now=>Math.floor(now/86400000)
const identity=(title,year)=>title.trim().toLowerCase()+'|'+(year||'')
const current='p.checked>=? AND p.failures<3 AND p.verified>0'

// Match the existing catalogue ID when a published list contains the same film.
// gp_players is populated only after video progress is observed in a browser.
// Neither a catalogue entry nor an open event can promote a movie to this table.
export async function filmTrends(db,listing,scores,archive,now=Date.now()){
 const films=new Map(listing.filter(m=>m.kind==='film'&&!m.series&&m.ready?.[''])
   .map(m=>[identity(m.title,m.year),m]))
 if(archive){
   const {results}=await db.prepare(`SELECT g.card,p.url,coalesce(o.total,0) opens
     FROM gp_players p JOIN gp_movies g ON g.post=p.post
     LEFT JOIN (SELECT post,sum(opens) total FROM gp_opens WHERE day>=? GROUP BY post) o ON o.post=p.post
     WHERE ${current} ORDER BY opens DESC,p.post DESC`).bind(day(now)-6,now-48*hour).all()
   for(const row of results){
     const url=embeddedFilm(row.url)
     if(!url)continue
     const [post,title,year,file,genres,score]=JSON.parse(row.card)
     const key=identity(title,year)
     let film=films.get(key)
     if(film?.archivePost)continue
     if(!film){
       film={kind:'film',pending:true,playId:'gp-'+post,title,year,genres,score,
         poster:file?'https://image.tmdb.org/t/p/w500/'+file:''}
       films.set(key,film)
       listing.push(film)
     }
     film.archivePost=post
     film.verifiedInline=true
     film.ready={'':{mode:'inline',url}}
     scores.set(film.playId,(scores.get(film.playId)||0)+row.opens)
   }
 }
 // Fill sparse weeks with recent, playable films. Do not mix in episode counts.
 return [...films.values()].filter(m=>m.verifiedInline||m.ready[''].mode==='direct')
   .sort((a,b)=>(scores.get(b.playId)||0)-(scores.get(a.playId)||0)||(b.archivePost||0)-(a.archivePost||0))
   .map(m=>m.playId)
}

export async function recordOpen(db,post,now=Date.now()){
 if(!Number.isSafeInteger(post)||post<=0||!await activeArchive(db))return
 await db.prepare(`INSERT INTO gp_opens(day,post,opens) SELECT ?,p.post,1 FROM gp_players p
   WHERE p.post=? AND ${current}
   ON CONFLICT(day,post) DO UPDATE SET opens=opens+1`).bind(day(now),post,now-48*hour).run()
}

// Recheck only previously proven files. A different file must pass a new browser test.
// A transient network failure does not refresh the 48-hour availability window.
export async function refreshPlayers(db,now=Date.now(),ctx=context()){
 if(!await activeArchive(db))return
 const row=await db.prepare(`SELECT p.post,g.slug,p.url,p.verified FROM gp_players p JOIN gp_movies g ON g.post=p.post
   WHERE p.attempted<? ORDER BY p.attempted LIMIT 1`).bind(now-6*hour).first()
 if(!row)return
 const args=[row.post,row.verified]
 await db.prepare('UPDATE gp_players SET attempted=? WHERE post=? AND verified=?').bind(now,...args).run()
 const detail=await archiveDetail(row.post,row.slug,ctx)
 const url=embeddedFilm(detail.inline)
 let available=false
 if(url&&embeddedFilm(row.url)&&new URL(url).pathname===new URL(row.url).pathname){
   const response=await ctx.request(url,{credentials:'omit',redirect:'manual',referrerPolicy:'no-referrer'},'Uqload')
   if(!response.ok){
     await response.body?.cancel()
     if(![404,410].includes(response.status))return
   }else{
     const html=await bodyText(response,300000)
     available=/<(?:html|body)\b/i.test(html)&&!/file is no longer available|expired or has been deleted|file not found|under maintenance|challenge-form/i.test(html)
   }
 }
 if(available){
   await db.prepare('UPDATE gp_players SET url=?,checked=?,failures=0 WHERE post=? AND verified=?').bind(url,now,...args).run()
 }else{
   await db.prepare('UPDATE gp_players SET failures=3 WHERE post=? AND verified=?').bind(...args).run()
 }
}
