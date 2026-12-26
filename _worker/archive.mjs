import {attr,plain} from './metadata.mjs'
import {bodyText,fail} from './catalog.mjs'
import {options} from './guardaplay.mjs'
import {frames} from './episodes.mjs'
import {context} from './extractors.mjs'
import {embeddedFilm} from '../players.mjs'

const root='https://guardaplay.autos/'
const validSlug=/^(?:[\w-]|%[89A-Fa-f][\da-fA-F]){1,320}$/
const genre=value=>value==='dramma'?'Drammatico':value[0].toUpperCase()+value.slice(1).replaceAll('-',' ')

// The public card is compact. Permalinks never leave the Worker.
export function parseArchive(html,num){
 const current=html.match(/<a\b[^>]*class="page-link current"[^>]*>\s*(\d+)/i)?.[1]
 if(Number(current)!==num)throw Error('wrong archive page')
 let total=num
 for(const [,n] of html.matchAll(/href=["'](?:https:\/\/guardaplay\.autos)?\/page\/(\d{1,6})\/["']/gi))total=Math.max(total,Number(n))
 let empty=0
 const movies=[]
 for(const [block,id] of html.matchAll(/<li\b[^>]*\bid=["']post-(\d{1,12})["'][^>]*>[\s\S]*?<\/article>/gi)){
   const title=plain(block.match(/<h2\b[^>]*class=["']entry-title["'][^>]*>([\s\S]{1,512}?)<\/h2>/i)?.[1],160)
   const slug=block.match(/href=["'](?:https:\/\/guardaplay\.autos)?\/movies\/([^/?#"']+)\/?["']/i)?.[1]
   if(!title&&!slug&&/href="https:\/\/guardaplay\.autos\/movies\/"/.test(block)){empty++;continue}
   if(!title||!slug||!validSlug.test(slug))continue
   const genres=[...new Set([...attr(block.split('>')[0],'class').matchAll(/\bcategory-([a-z0-9-]+)/g)].map(m=>genre(m[1])))]
   const year=block.match(/class="year">\s*((?:18|19|20)\d\d)\s*</)?.[1]||''
   const poster=block.match(/\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/([\w-]+\.(?:jpg|jpeg|png|webp))["']/i)?.[1]||''
   const score=Number(block.match(/TMDB<\/span>\s*([\d.]+)/i)?.[1])
   const post=Number(id)
   movies.push({post,slug,card:[post,title,year,poster,genres,score>0&&score<=10?Math.round(score*10)/10:null]})
 }
 if(!movies.length||movies.length+empty!==(html.match(/<article\b/gi)||[]).length)throw Error('incomplete archive page '+num)
 return {num,total,movies}
}

export const saveMovies=`INSERT INTO gp_movies(post,slug,card,changed)
 SELECT json_extract(value,'$.post'),json_extract(value,'$.slug'),json_extract(value,'$.card'),?
 FROM json_each(?) WHERE 1 ON CONFLICT(post) DO UPDATE SET
 slug=excluded.slug,card=excluded.card,changed=excluded.changed
 WHERE gp_movies.card<>excluded.card OR gp_movies.slug<>excluded.slug`
const gate=`SELECT 1 FROM sources WHERE published=1 AND url LIKE 'sites:%'
 AND instr(','||substr(url,7)||',',',https://guardaplay.autos/,')>0
 AND coalesce(json_extract(movies,'$[0].languageFilter'),'all')='all' LIMIT 1`
export async function activeArchive(db){
 return !!await db.prepare(gate).first()
}
export async function archiveInfo(db){
 if(!await activeArchive(db))return null
 return db.prepare('SELECT count(*) AS count,max(changed) AS version FROM gp_movies').first()
}

// Fill gaps first. Refresh the front page hourly, then rotate through older
// pages. Never replace a complete index with the contents of a partial scan.
export async function refreshArchive(db,now=Date.now(),ctx=context()){
 if(!await activeArchive(db))return
 const front=await db.prepare('SELECT total,checked FROM gp_scan WHERE num=1').first()
 let num=1
 if(front&&front.checked>now-3600000){
   const gap=await db.prepare(`SELECT min(a.num+1) num FROM gp_scan a LEFT JOIN gp_scan b ON b.num=a.num+1
     WHERE a.num<? AND b.num IS NULL`).bind(front.total).first()
   num=gap?.num||(await db.prepare('SELECT num FROM gp_scan WHERE num>1 AND num<=? AND checked<? ORDER BY checked,num LIMIT 1').bind(front.total,now-7*86400000).first())?.num
   if(!num)return
 }
 const res=await ctx.request(num===1?root:root+'page/'+num+'/',{credentials:'omit',redirect:'error'},'GuardaPlay')
 if(!res.ok){await res.body?.cancel();return}
 const {movies,total}=parseArchive(await bodyText(res,500000),num)
 await db.batch([db.prepare(saveMovies).bind(now,JSON.stringify(movies)),
   db.prepare('INSERT OR REPLACE INTO gp_scan(num,total,checked) VALUES(?,?,?)').bind(num,total,now)])
}

async function markup(url,ctx){
 const response=await ctx.request(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},'GuardaPlay')
 if(!response.ok){await response.body?.cancel();throw Error('source unavailable')}
 return bodyText(response,500000)
}
export async function archiveDetail(post,slug,ctx){
 if(!validSlug.test(slug))fail('Film non valido.')
 const page=root+'movies/'+slug+'/'
 const html=await markup(page,ctx)
 const body=attr(html.match(/<body\b[^>]{0,4096}>/i)?.[0],'class').split(/\s+/)
 if(!body.includes('postid-'+post))throw Error('different movie')
 const info={
   description:plain(html.match(/class="description">[^<]*<p>([\s\S]*?)<\/p>/i)?.[1],1400),
   duration:plain(html.match(/class="duration [^"]*">([^<]+)/)?.[1]),
   director:plain(html.match(/>Regista<\/span>\s*<p>([\s\S]*?)<\/p>/i)?.[1],240),
   cast:plain(html.match(/>Cast<\/span>\s*<p>([\s\S]*?)<\/p>/i)?.[1],500)
 }
 const allowed=new Set()
 for(const [,index,option] of html.matchAll(/href="#options-(\d+)">([\s\S]*?)<\/a>/gi)){
   if(/class="server">\s*uqload\b/i.test(option))allowed.add(index)
 }
 const targets=options(html,page,frames).filter(url=>allowed.has(new URL(url).searchParams.get('trembed')))
 for(const url of targets.slice(0,3)){
   const player=await markup(url,ctx)
   const inline=frames(player,url).map(link=>{
     // Legacy Uqload embeds share the same 12-character movie ID.
     const legacy=link.match(/^https:\/\/uqload\.(?:com|vc)\/embed-([a-z0-9]{12})\.html$/)
     return embeddedFilm(legacy?'https://uqload.vc/e/'+legacy[1]:link)
   }).find(Boolean)
   if(inline)return {info,inline}
 }
 return {info,unavailable:true}
}
export async function archive(db,params,ctx){
 if(!await activeArchive(db))return {cards:[]}
 if(params.has('post')){
   const post=Number(params.get('post'))
   if(!Number.isSafeInteger(post)||post<=0)fail('Film non valido.')
   const row=await db.prepare('SELECT slug FROM gp_movies WHERE post=?').bind(post).first()
   if(!row)fail('Film assente dal catalogo.')
   const saved=await db.prepare('SELECT url FROM gp_players WHERE post=? AND verified>0 AND failures<3').bind(post).first()
   const cached=await db.prepare('SELECT detail FROM gp_details WHERE post=? AND slug=?').bind(post,row.slug).first()
   const detail=cached&&JSON.parse(cached.detail)
   const inline=embeddedFilm(saved?.url||'')
   if(inline)return {inline,info:detail?.info||{}}
   if(detail&&embeddedFilm(detail.inline))return detail
   const result=await archiveDetail(post,row.slug,ctx)
   if(result.inline)await db.prepare('INSERT OR REPLACE INTO gp_details(post,slug,detail) VALUES(?,?,?)').bind(post,row.slug,JSON.stringify(result)).run()
   return result
 }
 const before=Number(params.get('before')||Number.MAX_SAFE_INTEGER)
 if(!Number.isSafeInteger(before)||before<=0)fail('Pagina non valida.')
 const {results}=await db.prepare('SELECT post,card FROM gp_movies WHERE post<? ORDER BY post DESC LIMIT 801').bind(before).all()
 const cards=results.slice(0,800).map(row=>JSON.parse(row.card))
 return {cards,next:results.length>800?cards.at(-1)[0]:null}
}
