import {providerCards,syncProvider} from './providers.mjs'
import {filmTrends,recordOpen,refreshPlayers} from './trends.mjs'
import {archive,archiveInfo,refreshArchive} from './archive.mjs'
import {protect} from './access.mjs'
import {catalogueReady,refreshReady} from './availability.mjs'
import {groupKey,filters,visible,classify} from '../stream-engine.mjs'
import {context} from './extractors.mjs'
import {diagnostics,recordResolution,safeAttempt} from './diagnostics.mjs'
import {staffPreview,readChannel,channelRoot} from './sites.mjs'
import {cover,media,candidates,webCards,renewWeb,refreshDetails} from './library.mjs'
import {playback} from './playback.mjs'
import {plain} from './metadata.mjs'
import {browserPlayer,videoURL} from '../players.mjs'
import {lookup} from './posters.mjs'
import {guide} from './guide.mjs'
import {stations} from './stations.mjs'
import {createRemoteJWKSet,jwtVerify} from 'jose'

const admin='dev@infohorizon.it'
const project='orion-d2c23'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const origin='https://www.auratv.it'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers:cors})
import {Invalid,fail,label,web,clean,bodyText,load,collect} from './catalog.mjs'
export {parse,clean,collect} from './catalog.mjs'
export async function allowed(header,key=keys){
  if(!header?.startsWith('Bearer ')||header.length>12000)return false
  try{
    const {payload:p}=await jwtVerify(header.slice(7),key,{
      algorithms:['RS256'],issuer:'https://securetoken.google.com/'+project,audience:project,
      requiredClaims:['sub','auth_time','iat','exp'],maxTokenAge:'1h',clockTolerance:5
    })
    return !!p.sub&&p.sub.length<=128&&p.email?.toLowerCase()===admin&&
      p.auth_time<=Date.now()/1000+5&&p.firebase?.sign_in_provider==='password'
  }catch{return false}
}

function assignIds(movies,previous=[]){
  const prior=new Map(previous.map(m=>[m.page||m.url,m]))
  const identity=m=>groupKey(m)+'|'+(m.year||'')
  const unique=new Map()
  for(const old of previous)if(old.kind==='film'&&!old.page){
    const key=identity(old)
    unique.set(key,unique.has(key)?null:old)
  }
  for(const film of movies)if(film.kind==='film'){
    const old=prior.get(film.page||film.url)||(!film.page&&unique.get(identity(film)))
    film.playId=old?.playId||film.playId||crypto.randomUUID()
    for(const key of ['poster','description','duration','cast','director','year'])if(!film[key]&&old?.[key])film[key]=old[key]
  }
}
const day=()=>Math.floor(Date.now()/86400000)
async function recordPlay(req,db){
  if(req.headers.get('Origin')!==origin)return reply({error:'Origine non valida.'},403)
  const params=new URL(req.url).searchParams
  if(params.has('open')){
    await recordOpen(db,Number(params.get('open')))
    return new Response(null,{status:204,headers:cors})
  }
  const id=params.get('id')
  if(!/^[a-f0-9-]{36}$/.test(id||''))return reply({error:'Film non valido.'},400)
  await db.prepare(`INSERT INTO film_plays(day,film_id,plays)
    SELECT ?,?,1 WHERE EXISTS (
      SELECT 1 FROM sources s,json_each(s.movies) m
      WHERE s.published=1 AND json_extract(m.value,'$.kind')='film'
        AND json_extract(m.value,'$.playId')=?)
    ON CONFLICT(day,film_id) DO UPDATE SET plays=plays+1`).bind(day(),id,id).run()
  return new Response(null,{status:204,headers:cors})
}
async function sync(db,row){
  const time=Date.now()
  try{
    const prior=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    const old=JSON.parse(prior.movies)
    const roots=row.url.startsWith('sites:')?row.url.slice(6).split(','):null
    const {movies,skipped,issue}=roots?await renewWeb(roots,old):await load(row.url,row.kind)
    assignIds(movies,old)
    if(old[0]?.languageFilter)for(const m of movies)m.languageFilter=old[0].languageFilter
    await db.prepare('UPDATE sources SET movies=?,updated=?,checked=?,issue=? WHERE id=? AND updated=?')
      .bind(JSON.stringify(movies),time,time,issue||(skipped?skipped+' voci escluse':''),row.id,row.updated).run()
    return movies.length
  }catch(error){
    await db.prepare('UPDATE sources SET checked=?,issue=? WHERE id=? AND updated=?')
      .bind(time,'Ultimo aggiornamento non riuscito. Conservato il catalogo precedente.',row.id,row.updated).run()
    throw error
  }
}
// Only scheduled maintenance claims automatic updates.
async function runDue(db){
  const now=Date.now()
  const due=await db.prepare("UPDATE sources SET checked=? WHERE id=(SELECT id FROM sources WHERE published=1 AND auto=1 AND checked<? ORDER BY checked LIMIT 1) RETURNING id,url,updated,json_extract(movies,'$[0].kind') AS kind")
    .bind(now,now-21600000).first()
  if(due)await sync(db,due)
}
export async function maintain(db){
  await db.prepare('DELETE FROM gp_opens WHERE day<?').bind(day()-6).run()
  await runDue(db).catch(()=>console.warn({event:'sync_failed'}))
  const {results}=await db.prepare('SELECT id,movies FROM sources WHERE published=1 ORDER BY updated ASC').all()
  await refreshDetails(db,results)
}
async function catalog(db,ctx,viewer,providers){
  const {results}=await db.prepare('SELECT id,movies FROM sources WHERE published=1 ORDER BY updated DESC').all()
  const seen=new Set(),films=[],byTitle=new Map()
  const entries=results.flatMap(row=>JSON.parse(row.movies)).filter(m=>visible(m))
  // While metadata trickles in, mirrors of the same permalink must not split
  // into a film and a series. Never conflate remakes with conflicting years.
  const groups=new Map()
  for(const movie of entries){
    const page=movie.page
    if(!page||movie.kind!=='film')continue
    const u=new URL(page)
    const group=/^eurostream(?:ings\.digital|\.buzz)$/.test(u.hostname)?'euro'+u.pathname:
      ['www.animesaturn.net','www.animeworld.ac'].includes(u.hostname)?'anime':''
    if(!group)continue
    const key=group+'|'+plain(movie.title,160).toLowerCase()
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(movie)
  }
  for(const group of groups.values()){
    const years=new Set(group.map(x=>x.year).filter(Boolean))
    if(years.size>1||group.length<2)continue
    const series=group.some(x=>x.series)
    const first=group.find(x=>x.firstEpisode)
    for(const movie of group){
      movie.year||=years.values().next().value||''
      if(series)movie.series=true
      if(first&&!movie.firstEpisode)movie.firstEpisode=first.firstEpisode
    }
  }
  const years=new Map()
  for(const movie of entries){
    if(movie.kind!=='film')continue
    if(movie.page?.startsWith('https://guardoseries.autos/serie/'))movie.series=true
    movie.title=plain(movie.title,160)
    movie.language=classify(movie)
    movie.year||=movie.title.match(/\(((?:19|20)\d\d)\)$/)?.[1]||''
    const key=groupKey(movie)
    if(!years.has(key))years.set(key,new Set())
    if(movie.year)years.get(key).add(String(movie.year))
  }
  // The same published page may occur on more than one staff list.
  // Keep different pages and editions, but resolve each identical page only once.
  const resolvedPages=new Set()
  for(const movie of entries){
      if(movie.directory)continue
      if(movie.page&&movie.pending){
        const id=JSON.stringify([movie.page,groupKey(movie),movie.year,movie.languageFilter||'all'])
        if(!viewer&&resolvedPages.has(id))continue
        resolvedPages.add(id)
      }
      delete movie.languageFilter
      delete movie.page
      if(movie.checkAfter&&(!movie.metaVersion||/altadefinizione|cb01/i.test(movie.description)))delete movie.description
      delete movie.metaVersion
      delete movie.checkAfter
      if(movie.kind!=='film')movie.title=plain(movie.title,160)
      if(!movie.pending&&movie.kind==='film'&&movie.streams?.some(browserPlayer)){
        movie.streams=movie.streams.filter(videoURL)
        movie.url=movie.streams[0]
        movie.pending=true
      }
      if(movie.kind==='film'){
        const group=groupKey(movie),known=years.get(group)
        if(!movie.year&&known.size===1)movie.year=[...known][0]
        const key=group+'|'+movie.year
        const first=byTitle.get(key)
        if(first){
          if(!first.poster)first.poster=movie.poster
          // Keep the published IDs of distinct resolvers, without exposing their page URLs.
          const links=[...new Set([...(first.streams||[]),...(movie.streams||[])].filter(videoURL))].slice(0,12)
          if(movie.pending){
            if(!first.pending)Object.assign(first,{playId:movie.playId,pending:true})
            else if(first.playId!==movie.playId){
              first.alternateIDs=[...new Set([...(first.alternateIDs||[]),movie.playId])]
            }
          }
          if(links.length){first.url=links[0];first.streams=links}
          continue
        }
        byTitle.set(key,movie)
      }
      if(movie.pending){films.push(movie);continue}
      if(!seen.has(movie.url)){films.push(movie);seen.add(movie.url)}
  }
  const totals=await db.prepare('SELECT film_id,SUM(plays) AS plays FROM film_plays WHERE day>=? GROUP BY film_id ORDER BY plays DESC').bind(day()-6).all()
  const listing=viewer?await catalogueReady(db,films,viewer.external):films
  const published=new Set(listing.map(m=>m.playId).filter(Boolean))
  const ids=new Map()
  for(const film of films)if(published.has(film.playId)){
    for(const id of [film.playId,...film.alternateIDs||[]])ids.set(id,film.playId)
  }
  const scores=new Map()
  for(const row of totals.results){
    const id=ids.get(row.film_id)
    if(id)scores.set(id,(scores.get(id)||0)+row.plays)
  }
  const index=viewer?await archiveInfo(db):null
  const trending=viewer?await filmTrends(db,listing,scores,index):
    [...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a))
  let sources
  if(viewer&&providers==='enabled'){
    try{
      sources=await providerCards(db,ctx,listing,films,index)
      const listed=new Set(listing.map(m=>m.playId))
      const linked=new Set(sources.filter(x=>x.source).map(x=>x.playId))
      for(const m of films){
        if(!linked.has(m.playId)||listed.has(m.playId)||m.series||m.comingSoon)continue
        const {alternateIDs,url,streams,...card}=m
        listing.push({...card,pending:true,linked:true})
        listed.add(m.playId)
      }
    }catch{console.warn({event:'provider_catalog_unavailable'})}
  }
  const available=new Set(listing.map(m=>m.playId))
  const comingSoon=viewer?films.filter(m=>m.kind==='film'&&m.comingSoon===true&&m.playId&&!available.has(m.playId)).slice(0,10)
    .map(({playId,title,year,poster,series,description,director,cast,duration,score,genres,backdrop})=>({playId,title,year,poster,series,description,director,cast,duration,score,genres,backdrop})):undefined
  return Response.json({films:listing,trending,comingSoon,sources,...(index?{archive:index}:{})},{headers:cors})
}
export async function manage(db,route,data,options={}){
  if(route==='poster')return lookup(data.title,data.year).catch(()=>({}))
  if(route==='sources'){
    const {results}=await db.prepare("SELECT id,name,json_array_length(movies) AS count,coalesce(json_extract(movies,'$[0].languageFilter'),'all') AS languageFilter,json_extract(movies,'$[0].kind') AS kind,published,auto,updated,issue,(url<>'' OR json_extract(movies,'$[0].page') IS NOT NULL) AS linked FROM sources ORDER BY updated DESC").all()
    return {sources:results,archive:await archiveInfo(db)}
  }
  const kind=['tv','radio'].includes(data.kind)?data.kind:'film'
  if(route==='resolve'){
    try{
      const info=await readChannel(data.page,null,'auto')
      if(info.issue)return info
      const episode=info.episodes?.[0]
      const media=episode?await readChannel(data.page,episode,'auto'):info
      if(media.issue)return {episode,issue:media.issue}
      const streams=(media.streams||[]).filter(videoURL)
      // Never replace a series with its first episode or a transient provider link.
      if(episode)return {episode,found:streams.length,blocked:media.blocked}
      if(!streams.length)return {issue:media.blocked?'Accesso negato dalla fonte.':'Nessun video diretto trovato.'}
      return {movies:[{url:streams[0],streams}]}
    }catch{return {issue:'Pagina non raggiungibile.'}}
  }
  if(route==='preview'&&kind==='film'){const result=await staffPreview(data);if(result)return result}
  if(route==='preview')return data.url?load(data.url,kind):collect(data.text,kind)
  if(route==='save'){
    const name=label(data.name,80),url=data.url?web(data.url,true):''
    if(!name||data.url&&!url)fail('Verifica il nome e il link della fonte.')
    const cards=kind==='film'&&Array.isArray(data.cards)?data.cards:[]
    const movies=cards.length&&!data.movies?.length?[]:clean(data.movies,kind).movies
    const incoming=webCards(cards)
    movies.push(...incoming)
    const roots=[...new Set(incoming.map(m=>channelRoot(m.page)).filter(Boolean))]
    const link=roots.length&&roots.length<=24?'sites:'+roots.join(','):url
    if(!movies.length||movies.length>1000)fail('Salva da 1 a 1.000 titoli.')
    assignIds(movies)
    if(kind==='film'&&data.languageFilter&&data.languageFilter!=='all'){
      if(!filters.includes(data.languageFilter))fail('Filtro lingua non valido.')
      for(const m of movies)m.languageFilter=data.languageFilter
    }
    if(new TextEncoder().encode(JSON.stringify(movies)).length>1500000)fail('Dividi la lista in raccolte più piccole.')
    const time=Date.now(),id=crypto.randomUUID()
    await db.prepare('INSERT INTO sources (id,name,url,movies,published,auto,updated,checked) VALUES(?,?,?,?,0,?,?,?)')
      .bind(id,name,link,JSON.stringify(movies),data.auto===true&&link?1:0,time,time).run()
    return {id,count:movies.length}
  }
  if(typeof data.id!=='string'||data.id.length!==36)fail('Seleziona una fonte valida.')
  const row=await db.prepare("SELECT id,url,updated,json_extract(movies,'$[0].kind') AS kind FROM sources WHERE id=?").bind(data.id).first()
  if(!row)fail('Fonte non trovata.')
  if(route==='language'||route==='diagnose'||route==='history'||route==='record'){
    const {movies}=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    const items=JSON.parse(movies)
    if(row.kind!=='film')fail('Seleziona una lista Cinema.')
    if(route==='language'){
      if(!filters.includes(data.filter))fail('Filtro lingua non valido.')
      for(const movie of items)movie.languageFilter=data.filter
      const result=await db.prepare('UPDATE sources SET movies=?,updated=? WHERE id=? AND movies=?')
        .bind(JSON.stringify(items),Date.now(),row.id,movies).run()
      if((result.meta?.changes??result.changes)===0)fail('Lista cambiata. Ricarica e riprova.')
      return {visible:items.filter(m=>visible(m)).length}
    }
    const film=items.find(m=>m.playId===data.playId)
    if(!film)fail('Titolo non presente nella lista.')
    return diagnostics(db,route,data,film,{...options,origin})
  }
  if(route==='review'){
    const source=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    return {movies:JSON.parse(source.movies)}
  }
  if(!row.url&&['sync','auto'].includes(route)){
    const {movies}=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    const roots=[...new Set(JSON.parse(movies).map(m=>channelRoot(m.page)).filter(Boolean))]
    if(roots.length&&roots.length<=24){
      row.url='sites:'+roots.join(',')
      await db.prepare("UPDATE sources SET url=? WHERE id=? AND url=''").bind(row.url,row.id).run()
    }
  }
  if(route==='sync'&&row.url)return {count:await sync(db,row)}
  if(route==='publish')await db.prepare('UPDATE sources SET published=?,updated=? WHERE id=?').bind(data.publish===true?1:0,Date.now(),row.id).run()
  else if(route==='remove')await db.prepare('DELETE FROM sources WHERE id=?').bind(row.id).run()
  else if(route==='auto'&&row.url)await db.prepare('UPDATE sources SET auto=? WHERE id=?').bind(data.auto===true?1:0,row.id).run()
  else fail('Operazione non valida.')
  return {ok:true}
}
export const catalogueService={
  async scheduled(event,env,ctx){
    const now=event.scheduledTime
    const time=new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit'}).format(now)
    if(time!=='03:00')return
    const claim=await env.DB.prepare("INSERT INTO daily_jobs(job,claimed) VALUES('scan',?) ON CONFLICT(job) DO UPDATE SET claimed=excluded.claimed WHERE claimed<? RETURNING claimed")
      .bind(now,now-22*3600000).first()
    if(!claim)return
    for(const task of [()=>maintain(env.DB),()=>refreshReady(env),()=>refreshPlayers(env.DB),()=>refreshArchive(env.DB),()=>syncProvider(env,now)]){
      try{await task()}catch{console.warn({event:'maintenance_failed'})}
    }
  },
  async fetch(req,env,ctx){
    const route=new URL(req.url).pathname
    if(route==='/version'&&req.method==='GET')return reply({engine:'AuraTV Stream Engine',version:46})
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
    try{
      if(route==='/guide'&&req.method==='GET')return await guide(req,ctx,cors)
      if(route==='/stations'&&req.method==='GET')return await stations(req,ctx,cors)
      if(route==='/play'&&req.method==='POST')return await recordPlay(req,env.DB)
      if(route==='/cover'&&req.method==='GET')return await cover(new URL(req.url).searchParams.get('id'),env.DB,cors)
      if(route==='/media'&&req.method==='POST'){
        if(req.headers.get('Origin')!==origin)return reply({error:'Origine non valida.'},403)
        const params=new URL(req.url).searchParams
        if(params.has('info'))return reply({},400)
        const attempts=[]
        const session=context({signal:req.signal,report:row=>attempts.push(safeAttempt(row))})
        session.expand=params.get('expand')==='1'
        session.player40=params.get('player')==='40'
        session.inlinePlayer=session.player40||params.get('player')==='39'
        session.fallback=session.player40&&params.get('fallback')==='1'&&params.get('variant')==='auto'
        return await media(env.DB,params,async(data,status)=>{
          if(status)return reply(data,status)
          const result=candidates(await playback(data,origin,env.UQLOAD_API_KEY,session))
          if(!session.signal.aborted)ctx.waitUntil?.(recordResolution(env.DB,session.source,result,attempts)
            .catch(()=>console.warn({event:'stream_check_failed'})))
          if(env.viewer)delete result.sameTab
          return reply(result)
        },session)
      }
      if(route==='/media'&&req.method==='GET')return await media(env.DB,new URL(req.url).searchParams,reply,context({signal:req.signal}))
      if(route==='/archive'&&req.method==='GET')return reply(await archive(env.DB,new URL(req.url).searchParams,context({signal:req.signal})))
      if(route==='/films'&&req.method==='GET')return await catalog(env.DB,ctx,env.viewer,env.RAKUTEN_CATALOG)
      if(!route.startsWith('/admin/'))return reply({error:'Percorso non valido.'},404)
      if(!await allowed(req.headers.get('Authorization')))return reply({error:'Accesso riservato all’account staff.'},403)
      if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Richiesta non valida.'},400)
      let data
      try{data=JSON.parse(await bodyText(req,2000000))}catch{fail('Richiesta non valida o troppo grande.')}
      return reply(await manage(env.DB,route.slice(7),data,{signal:req.signal,apiKey:env.UQLOAD_API_KEY}))
    }catch(error){
      if(error instanceof Invalid)return reply({error:error.message},400)
      console.error({event:'catalog_error',type:error.name})
      return reply({error:'Operazione non riuscita. Riprova tra poco.'},503)
    }
  }
}

export default protect(catalogueService,reply)
