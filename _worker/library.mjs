import {classify,visible,describe,pool} from '../stream-engine.mjs'
import {context} from './extractors.mjs'
import {web} from './catalog.mjs'
import {expandPlayback} from './alternatives.mjs'
import {source,readChannel,alternateSeries,euroSeries,channelRoot} from './sites.mjs'
import {combine,plain} from './metadata.mjs'
import {resolveAll} from './episodes.mjs'
import {browserPlayer,videoURL} from '../players.mjs'

const guard='https://guardoseries.autos/serie/'
const euro='https://eurostream.buzz/'
const safe=promise=>promise.catch(()=>({unavailable:true}))
const exact=(film,alternate)=>alternate&&film.page.startsWith(euro)
function joined(a,b){
  const genres=combine(a,b).genres
  return {...a,...b,...(genres?{genres}:{})}
}
// Update only metadata on published cards. A concurrent staff change wins.
export async function refreshDetails(db,rows){
  const now=Date.now(),queue=[]
  let alternate=false
  for(const row of rows){
    row.items=JSON.parse(row.movies)
    for(const film of row.items){
      if(film.page?.startsWith(guard))alternate=true
      if(film.pending&&film.page&&(film.metaVersion!==2||!film.checkAfter||film.checkAfter<now))queue.push([row,film])
    }
  }
  // Oldest first also lets new titles run before a repeatedly failing source.
  queue.sort(([,a],[,b])=>(a.checkAfter||0)-(b.checkAfter||0))
  const touched=new Set()
  await Promise.all(queue.slice(0,5).map(async ([row,film])=>{
    const [main,other]=await Promise.all([
      safe(readChannel(film.page,null,0,'','catalog')),
      exact(film,alternate)?safe(alternateSeries(plain(film.title),null,'catalog',film.year)):{}
    ])
    const meta=joined(main.info||{},other.info||{})
    if(film.poster)delete meta.poster
    if(film.checkAfter&&(!film.metaVersion||/altadefinizione|cb01/i.test(film.description)))delete film.description
    Object.assign(film,meta,{metaVersion:2})
    const labels=main.episodes?.length?main.episodes:other.episodes
    if(labels?.length){
      film.seasons=new Set(labels.map(x=>x.split(' ')[0])).size
      film.episodeCount=labels.length
      film.firstEpisode=labels[0]
      film.latest=labels.at(-1)
      film.series=true
    }
    film.checkAfter=now+(Object.keys(meta).length||labels?.length?21600000:3600000)
    touched.add(row)
  }))
  for(const row of touched){
    const value=JSON.stringify(row.items)
    if(new TextEncoder().encode(value).length>1800000)continue
    await db.prepare('UPDATE sources SET movies=? WHERE id=? AND published=1 AND movies=?').bind(value,row.id,row.movies).run()
  }
}
// Keep channel order. A host name is not evidence that a full video is available.
export function orderedEmbeds(links){
  return [...new Set(links.map(browserPlayer).filter(Boolean))].slice(0,12)
}
export async function media(db,params,reply,ctx=context()){
  const id=params.get('id'),index=params.get('episode'),label=params.get('key')
  const variant=params.get('variant')||'0',info=params.get('info')==='1'
  if(!/^(?:[0-2]|auto)$/.test(variant)||!/^[a-f0-9-]{36}$/.test(id)||index!==null&&!/^\d{1,3}$/.test(index)||
     label!==null&&!/^S\d{1,3} E\d{1,4}$/.test(label)||label!==null&&index!==null)return reply({},400)
  const row=await db.prepare(`SELECT s.id AS source_id,m.value AS movie,
    EXISTS (SELECT 1 FROM sources c,json_each(c.movies) n WHERE c.published=1
      AND json_extract(n.value,'$.page') LIKE 'https://guardoseries.autos/serie/%') AS alternate,
    EXISTS (SELECT 1 FROM sources c,json_each(c.movies) n WHERE c.published=1
      AND json_extract(n.value,'$.page') LIKE 'https://eurostream.buzz/%') AS euro
    FROM sources s,json_each(s.movies) m WHERE s.published=1 AND json_extract(m.value,'$.kind')='film'
    AND json_extract(m.value,'$.playId')=? LIMIT 1`).bind(id).first()
  if(!row)return reply({},404)
  const film=JSON.parse(row.movie)
  if(!visible(film))return reply({},404)
  ctx.filter=film.languageFilter||'all'
  ctx.source={id:row.source_id,playId:film.playId}
  const catalog=params.get('details')==='1'&&!info&&index===null&&label===null
  const result=await resolveFilm(film,{variant,info,index,label,row,catalog},ctx)
  if(ctx.fallback&&!info&&!catalog&&index===null)return reply(await expandPlayback(film,result,label,ctx))
  return reply(result)
}

export async function resolveFilm(film,{variant='auto',info=false,index=null,label=null,row={},catalog=false},ctx){
  const metadata={language:classify(film),provider:film.page?new URL(film.page).hostname:'CMS'}

  if(!film.page){
    if(catalog)return metadata
    const links=film.streams||[film.url]
    const result=await resolveAll(links,ctx)
    return {...metadata,...result,embeds:orderedEmbeds(result.embeds)}
  }
  const title=plain(film.title)
  const mode=info?'info':catalog?'catalog':''
  const reverse=row.euro&&film.page.startsWith(guard)&&!info
  const other=key=>safe(reverse?euroSeries(title,key,variant==='auto'?variant:Number(variant),film.year,ctx):alternateSeries(title,key,mode,film.year,ctx))
  const useOther=!info&&(reverse||exact(film,row.alternate)&&variant!=='1')
  const selector=label??(index===null?null:Number(index))
  const [result,parallel]=await Promise.all([
    safe(readChannel(film.page,selector,variant==='auto'?variant:Number(variant),'',mode,film.year,ctx)),
    useOther&&index===null?other(selector):null
  ])
  const second=parallel||(useOther&&result.episode&&result.languages?.[Number(variant)]!=='SUB ITA'?await other(result.episode):{})
  const labels=result.episodes||second.episodes?
    [...new Set([...(result.episodes||[]),...(second.episodes||[])])].sort((a,b)=>a.localeCompare(b,'it',{numeric:true})):undefined
  return {
    ...metadata,anime:result.anime||undefined,episode:result.episode||second.episode,extractor:result.extractor||second.extractor,
    matchStatus:useOther?(second.matchStatus||((second.episode||second.episodes)?'matched':second.issue||second.unavailable?'unavailable':'no-match')):undefined,
    episodes:labels,titles:{...second.titles,...result.titles},info:joined(result.info||{},second.info||{}),
    embeds:orderedEmbeds([...(result.embeds||[]),...(second.embeds||[])]),
    streams:[...new Set([...(result.streams||[]),...(second.streams||[])])].filter(videoURL).slice(0,12),
    languages:result.languages?.length?result.languages:second.languages||[],blocked:!!(result.blocked||second.blocked),missing:!!(result.missing||second.missing),
    externalPlayer:!!(result.externalPlayer||second.externalPlayer),
    maintenance:!!(result.maintenance||second.maintenance),
    unavailable:!!(result.issue||result.unavailable||second.unavailable)
  }
}
export function candidates(data){
  return {...data,candidates:(data.streams||[]).filter(videoURL).map(url=>describe(url,data.provider,data.language))}
}
export function webCards(cards){
  const used=new Set(),movies=[]
  for(const entry of cards){
    const page=source(entry?.page),title=plain(entry?.title)
    if(!page||page.pathname==='/'||page.pathname==='/guarda-film-streaming-ita/'||!title||used.has(page.href))continue
    used.add(page.href)
    const poster=web(entry.poster)
    movies.push({kind:'film',pending:true,title,page:page.href,poster,language:classify({...entry,title}),year:plain(entry.year,4),genre:'Videoteca',
      series:entry.series===true||page.pathname.startsWith('/play/')||page.pathname.startsWith('/anime/')||page.pathname.startsWith('/serie/')||page.pathname.startsWith('/serie-tv/')})
  }
  return movies
}
export async function renewWeb(roots,old){
  const updates=await pool(roots,4,async url=>{
    const result=await readChannel(url)
    if(!result.titles?.length)throw Error('Canale non disponibile.')
    return webCards(result.titles)
  })
  const fresh=new Map(updates.flatMap(r=>r.status==='fulfilled'?r.value:[]).map(m=>[m.page,m]))
  if(!fresh.size)throw Error('Canali non disponibili.')
  const failed=updates.filter(r=>r.status==='rejected').length
  const prior=new Map(old.filter(m=>m.page).map(m=>[m.page,m]))
  const key=m=>channelRoot(m.page)+'|'+plain(m.title).normalize('NFKC').toLowerCase().replace(/’/g,"'")
  const byName=new Map()
  for(const entry of prior.values()){
    const k=key(entry)
    byName.set(k,byName.has(k)?null:entry)
  }
  const moved=new Map(),added=[]
  for(const entry of fresh.values()){
    if(prior.has(entry.page))continue
    const saved=byName.get(key(entry))
    if(saved&&!fresh.has(saved.page)&&!moved.has(saved.page))moved.set(saved.page,entry)
    else added.push(entry)
  }
  // Retain older seasons and other published entries when a title leaves the front page.
  const movies=[...added,...old.map(m=>{
    const next=fresh.get(m.page)||moved.get(m.page)
    return next?{...m,page:next.page,poster:next.poster||m.poster,title:next.title,checkAfter:next.page===m.page?m.checkAfter:0}:m
  })]
  if(movies.length>1000||new TextEncoder().encode(JSON.stringify(movies)).length>1700000)throw Error('Raccolta troppo grande.')
  return {movies,skipped:0,issue:failed?'Canali non aggiornati · '+failed+'. Conservati i titoli precedenti.':''}
}

// No arbitrary URL proxy. Only use the artwork stored on a published source.
export async function cover(id,db,cors){
  const missing=()=>new Response(null,{status:404,headers:cors})
  if(!/^[a-f0-9-]{36}$/.test(id))return missing()
  const row=await db.prepare(`SELECT json_extract(m.value,'$.poster') AS image
    FROM sources s,json_each(s.movies) m WHERE s.published=1
    AND json_extract(m.value,'$.playId')=? LIMIT 1`).bind(id).first()
  const url=web(row?.image)
  if(!/^https:\/\/(?:(?:eurostream\.buzz|eurostreamings\.digital)\/wp-content\/uploads|img\.animeworld\.ac\/locandine|img\.saturncdn\.net\/static\/images\/locandine|cdn\.streamingcommunityz\.prof\/images|img\.(?:cine-blog01\.info|il-geniodellostreaming\.guru|guardaseriex\.fun|casa-cinema\.fun|filmsenzalimit\.uno)\/t\/p|image\.tmdb\.org\/t\/p|guardoseries\.autos\/wp-content\/uploads)\/[\w./-]+\.(?:png|jpe?g|webp|avif)$/i.test(url))return missing()
  const res=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000),cf:{cacheTtlByStatus:{'200-299':86400}}})
  const type=res.headers.get('content-type')?.split(';')[0]
  if(!res.ok||!/^image\/(?:jpeg|png|webp|avif)$/i.test(type)||Number(res.headers.get('content-length'))>6000000)return missing()
  return new Response(res.body,{headers:{...cors,'Content-Type':type,'Cache-Control':'public,max-age=21600'}})
}
