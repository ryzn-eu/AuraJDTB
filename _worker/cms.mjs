import {createRemoteJWKSet,jwtVerify} from 'jose'

const admin='dev@infohorizon.it'
const project='orion-d2c23'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const origin='https://www.auratv.it'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers:cors})
class Invalid extends Error{}
const fail=message=>{throw new Invalid(message)}
const label=(s,n=140)=>String(s??'').replace(/[\x00-\x1f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)

export async function allowed(header,key=keys){
  if(!header?.startsWith('Bearer ')||header.length>12000)return false
  try{
    const {payload:p}=await jwtVerify(header.slice(7),key,{
      algorithms:['RS256'],issuer:'https://securetoken.google.com/'+project,audience:project,
      requiredClaims:['sub','auth_time','iat','exp'],maxTokenAge:'1h',clockTolerance:5
    })
    return !!p.sub&&p.sub.length<=128&&p.email_verified===true&&p.email?.toLowerCase()===admin&&
      p.auth_time<=Date.now()/1000+5&&['google.com','password'].includes(p.firebase?.sign_in_provider)
  }catch{return false}
}

function web(value,source=false){
  if(!value||typeof value!=='string'||value.length>2048)return ''
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password||!/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(u.hostname)||
        /\.(localhost|internal|local|home|lan|test|invalid)$/.test(u.hostname))return ''
    if(!source&&(/\/(live|movie|series)\/[^/]+\/[^/]+\//i.test(u.pathname)||
        [...u.searchParams.keys()].some(k=>/^(username|password|token|key|auth|access_token|api_key|signature|x-amz-signature)$/i.test(k))))return ''
    u.hash=''
    return u.href
  }catch{return ''}
}

export function parse(text,kind='film'){
  if(typeof text!=='string'||text.length>1500000)fail('Lista troppo grande. Il limite è 1,5 MB.')
  text=text.trim()
  const rows=[]
  if(/^[\[{]/.test(text)){
    let data
    try{data=JSON.parse(text)}catch{fail('JSON non valido.')}
    const arr=Array.isArray(data)?data:data.films||data.movies||data.items||data.channels
    if(!Array.isArray(arr))fail('Catalogo non riconosciuto.')
    rows.push(...arr.slice(0,20001).map(e=>typeof e==='string'?{url:e}:e))
  }else{
    if(/^#EXT-X-(?:STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE)/mi.test(text))fail('Questo è un flusso HLS. Inserisci il suo URL in una lista M3U come singolo film.')
    let tags={}
    for(const row of text.split(/\r?\n/)){
      const line=row.trim()
      if(!line)continue
      if(/^#EXTINF:/i.test(line)){
        const prop=name=>line.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*"([^"]*)"','i'))?.[1]
        const title=line.match(/^(?:[^",]|"[^"]*")*,\s*(.+)$/)?.[1]
        tags={title:title||prop('tvg-name'),poster:prop('tvg-logo'),genre:prop('group-title'),year:prop('tvg-year')}
      }else if(line[0]!=='#'){
        rows.push({...tags,url:line});tags={}
      }
    }
  }
  return clean(rows,kind)
}
export function clean(rows,kind='film'){
  const found=new Set(),movies=[]
  if(!Array.isArray(rows))fail('Anteprima non valida.')
  for(const entry of rows){
    if(!entry||typeof entry!=='object')continue
    const url=web(entry.url||entry.stream||entry.link||entry.contentUrl)
    if(!url||found.has(url))continue
    const path=new URL(url).pathname
    if(/\.(?:mp3|wav|flac|aac|ogg|jpg|gif|png|html?|exe|js|m3u|css)$/i.test(path))continue
    let basename=path.split('/').pop()||'Film'
    try{basename=decodeURIComponent(basename)}catch{}
    const title=label(entry.title||entry.name||basename.replace(/\.[^.]+$/,'').replace(/_/g,' '))
    if(!title)continue
    const year=String(entry.year||title.match(/\b(?:19|20)\d\d\b/)?.[0]||'')
    movies.push({kind:kind==='tv'?'tv':'film',title,url,poster:web(entry.poster||entry.logo||entry.thumbnailUrl),year:/^(19|20)\d\d$/.test(year)?year:'',
      genre:label(entry.genre||entry.group||(kind==='tv'?'TV':'Film'),56),director:label(entry.director,96)})
    found.add(url)
    if(movies.length>1000)fail('Dividi il catalogo in liste da massimo 1.000 voci.')
  }
  if(!movies.length)fail('Nessun video HTTPS pubblico valido. Controlla il formato e rimuovi eventuali credenziali dai link dei video.')
  if(new TextEncoder().encode(JSON.stringify(movies)).length>1250000)fail('Riduci la dimensione della lista.')
  return {movies,skipped:rows.length-movies.length}
}

async function bodyText(response,limit){
  if(!response.body||Number(response.headers.get('content-length'))>limit)fail('Testo assente o troppo grande.')
  const reader=response.body.getReader(),chunks=[]
  let size=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>limit){await reader.cancel();fail('Lista troppo grande.')}
    chunks.push(value)
  }
  return new Blob(chunks).text()
}

const playable=/\.(mp4|webm|m3u8|ogv|mov|m4v)(?:[?#]|$)/i

// A Veezie-style channel list can contain a catalogue URL per line.
// Only consume openly supplied metadata and direct media links, never page scripts.
function publicPage(text,url){
  const rows=[]
  const add=entry=>{
    if(!entry||typeof entry!=='object')return
    if(Array.isArray(entry)){entry.forEach(add);return}
    if(entry.contentUrl)rows.push({...entry,url:entry.contentUrl,title:entry.name,year:entry.datePublished?.slice?.(0,4)})
    for(const k of ['@graph','itemListElement','item','video'])if(k in entry)add(entry[k])
  }
  for(const block of text.matchAll(/<script\b[^>]*type=['"]application\/ld\+json['"][^>]*>([\s\S]*?)<\/script>/gi)){
    try{add(JSON.parse(block[1]))}catch{}
  }
  for(const block of text.matchAll(/<(?:video|source|a)\b[^>]{0,4096}>/gi)){
    const attr=name=>block[0].match(new RegExp('\\s'+name+'\\s*=\\s*["\\x27]([^"\\x27]+)["\\x27]','i'))?.[1]
    const src=attr('href')||attr('src')
    if(!src||!playable.test(src))continue
    try{rows.push({url:new URL(src.replaceAll('&amp;','&'),url).href,title:attr('title')||attr('data-title'),poster:attr('poster')})}catch{}
  }
  if(!rows.length)fail('Il sito non espone un catalogo video pubblico compatibile.')
  return clean(rows)
}
export async function collect(text,kind='film',nested=false){
  if(typeof text!=='string')fail('Lista mancante.')
  text=text.trim()
  if(kind==='tv'||/^#EXT(M3U|INF)/im.test(text))return parse(text,kind)
  let candidates
  if(/^[\[{]/.test(text)){
    let data
    try{data=JSON.parse(text)}catch{fail('Lista non valida.')}
    candidates=data.channels||data.sources||(Array.isArray(data)&&data.every(e=>typeof e==='string')?data:null)
    if(!Array.isArray(candidates))return parse(text)
    candidates=candidates.map(e=>typeof e==='string'?e:e?.url||e?.link)
  }else{
    candidates=text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('#')).map(x=>x.match(/https:\/\/[^\s|,;]+/i)?.[0])
  }
  const direct=[],feeds=new Set()
  let skipped=0
  for(const entry of candidates){
    const link=web(entry,true)
    if(!link){skipped++;continue}
    if(playable.test(link))direct.push({url:link})
    else if(!nested)feeds.add(link)
    else skipped++
  }
  if(feeds.size>24)fail('Dividi la lista in gruppi di massimo 24 fonti per importazione.')
  const links=[...feeds]
  for(let i=0;i<links.length;i+=4){
    const batch=await Promise.allSettled(links.slice(i,i+4).map(link=>load(link,'film',true)))
    for(const result of batch){
      if(result.status==='fulfilled'){direct.push(...result.value.movies);skipped+=result.value.skipped}
      else skipped++
    }
    if(direct.length>1000)fail('Dividi il catalogo in più liste da massimo 1.000 voci.')
  }
  if(!direct.length)fail('Nessuna fonte compatibile. Usa cataloghi pubblici, dati video strutturati o link diretti HTTPS.')
  const result=clean(direct)
  result.skipped+=skipped
  return result
}
async function load(url,kind='film',nested=false){
  if(!web(url,true))fail('Inserisci un URL HTTPS pubblico.')
  let r
  try{
    r=await fetch(url,{headers:{Accept:'application/json, audio/x-mpegurl, application/vnd.apple.mpegurl, text/plain, text/html'},redirect:'error',signal:AbortSignal.timeout(9000)})
  }catch{fail('Fonte irraggiungibile. Verifica che il link sia diretto.')}
  if(!r.ok||/^(?:video\/|image\/|audio\/(?!x-mpegurl|mpegurl))/i.test(r.headers.get('content-type')||'')){
    await r.body?.cancel()
    fail('La fonte non ha restituito una lista M3U o JSON.')
  }
  const body=await bodyText(r,1500000)
  if(/^\s*</.test(body)){
    if(kind==='tv')fail('Serve una playlist M3U, non una pagina HTML.')
    return publicPage(body,url)
  }
  return collect(body,kind,nested)
}
async function sync(db,row){
  const time=Date.now()
  try{
    const {movies,skipped}=await load(row.url,row.kind)
    await db.prepare('UPDATE sources SET movies=?,updated=?,checked=?,issue=? WHERE id=? AND updated=?')
      .bind(JSON.stringify(movies),time,time,skipped?skipped+' voci escluse':'',row.id,row.updated).run()
    return movies.length
  }catch(error){
    await db.prepare('UPDATE sources SET checked=?,issue=? WHERE id=? AND updated=?')
      .bind(time,'Ultimo aggiornamento non riuscito. Conservato il catalogo precedente.',row.id,row.updated).run()
    throw error
  }
}
async function catalog(db,ctx){
  const {results}=await db.prepare('SELECT movies FROM sources WHERE published=1 ORDER BY updated DESC').all()
  const seen=new Set(),films=[]
  for(const row of results){
    for(const movie of JSON.parse(row.movies)){
      if(!seen.has(movie.url)){films.push(movie);seen.add(movie.url)}
    }
  }
  // Update at most one opted-in source per request, keeping the previous snapshot on failure.
  ctx.waitUntil((async()=>{
    const now=Date.now()
    const due=await db.prepare("UPDATE sources SET checked=? WHERE id=(SELECT id FROM sources WHERE published=1 AND auto=1 AND checked<? ORDER BY checked LIMIT 1) RETURNING id,url,updated,json_extract(movies,'$[0].kind') AS kind")
      .bind(now,now-21600000).first()
    if(due)await sync(db,due)
  })().catch(()=>console.warn({event:'sync_failed'})))
  return Response.json({films},{headers:{...cors,'Cache-Control':'public, max-age=60'}})
}
export async function manage(db,route,data){
  if(route==='sources'){
    const {results}=await db.prepare("SELECT id,name,json_array_length(movies) AS count,json_extract(movies,'$[0].kind') AS kind,published,auto,updated,issue,url<>'' AS linked FROM sources ORDER BY updated DESC").all()
    return {sources:results}
  }
  const kind=data.kind==='tv'?'tv':'film'
  if(route==='preview')return data.url?load(data.url,kind):collect(data.text,kind)
  if(route==='save'){
    const name=label(data.name,80),url=data.url?web(data.url,true):''
    if(!name||data.url&&!url)fail('Verifica il nome e il link della fonte.')
    const {movies}=clean(data.movies,kind)
    const time=Date.now(),id=crypto.randomUUID()
    await db.prepare('INSERT INTO sources (id,name,url,movies,published,auto,updated,checked) VALUES(?,?,?,?,0,?,?,?)')
      .bind(id,name,url,JSON.stringify(movies),data.auto===true&&url?1:0,time,time).run()
    return {id,count:movies.length}
  }
  if(typeof data.id!=='string'||data.id.length!==36)fail('Seleziona una fonte valida.')
  const row=await db.prepare("SELECT id,url,updated,json_extract(movies,'$[0].kind') AS kind FROM sources WHERE id=?").bind(data.id).first()
  if(!row)fail('Fonte non trovata.')
  if(route==='review'){
    const source=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    return {movies:JSON.parse(source.movies)}
  }
  if(route==='sync'&&row.url)return {count:await sync(db,row)}
  if(route==='publish')await db.prepare('UPDATE sources SET published=?,updated=? WHERE id=?').bind(data.publish===true?1:0,Date.now(),row.id).run()
  else if(route==='remove')await db.prepare('DELETE FROM sources WHERE id=?').bind(row.id).run()
  else if(route==='auto'&&row.url)await db.prepare('UPDATE sources SET auto=? WHERE id=?').bind(data.auto===true?1:0,row.id).run()
  else fail('Operazione non valida.')
  return {ok:true}
}
export default {
  async fetch(req,env,ctx){
    const route=new URL(req.url).pathname
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
    try{
      if(route==='/films'&&req.method==='GET')return await catalog(env.DB,ctx)
      if(!route.startsWith('/admin/'))return reply({error:'Percorso non valido.'},404)
      if(!await allowed(req.headers.get('Authorization')))return reply({error:'Accesso riservato all’amministratore verificato.'},403)
      if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Richiesta non valida.'},400)
      let data
      try{data=JSON.parse(await bodyText(req,2000000))}catch{fail('Richiesta non valida o troppo grande.')}
      return reply(await manage(env.DB,route.slice(7),data))
    }catch(error){
      if(error instanceof Invalid)return reply({error:error.message},400)
      console.error({event:'catalog_error',type:error.name})
      return reply({error:'Operazione non riuscita. Riprova tra poco.'},503)
    }
  }
}
