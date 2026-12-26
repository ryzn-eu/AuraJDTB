import {classify,titleKey} from '../stream-engine.mjs'
import {browserPlayer} from '../players.mjs'
class Invalid extends Error{}
const fail=message=>{throw new Invalid(message)}
const label=(s,n=140)=>String(s??'').replace(/[\x00-\x1f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)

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
        tags={title:title||prop('tvg-name'),poster:prop('tvg-logo'),genre:prop('group-title'),year:prop('tvg-year'),language:prop('tvg-language')}
      }else if(line[0]!=='#'){
        rows.push({...tags,url:line});tags={}
      }
    }
  }
  return clean(rows,kind)
}
export function clean(rows,kind='film'){
  const found=new Set(),movies=[],byTitle=new Map()
  if(!Array.isArray(rows))fail('Anteprima non valida.')
  for(const entry of rows){
    if(!entry||typeof entry!=='object')continue
    const links=media([entry.url||entry.stream||entry.link||entry.contentUrl,entry.links,...(Array.isArray(entry.streams)?entry.streams:[])].filter(Boolean))
    const url=kind==='film'?links[0]:web(entry.url||entry.stream||entry.link||entry.contentUrl)
    if(!url)continue
    if(kind==='film'&&(entry.directory||!playable.test(new URL(url).pathname)&&!browserPlayer(url)))continue
    const path=new URL(url).pathname
    if(kind!=='radio'&&/\.(?:mp3|wav|flac|aac|ogg)$/i.test(path))continue
    if(/\.(?:jpg|gif|png|html?|exe|js|m3u|css)$/i.test(path)&&!(kind==='film'&&browserPlayer(url)))continue
    let basename=path.split('/').pop()||'Film'
    try{basename=decodeURIComponent(basename)}catch{}
    let title=label(entry.title||entry.name||basename.replace(/\.[^.]+$/,'').replace(/_/g,' '))
    if(kind==='film')title=title.replace(/\s+(?:·\s*)?(?:S(\d{1,3})[ ._-]*E(\d{1,4})|(\d{1,3})[×x](\d{1,4}))$/i,
      (_,a,b,c,d)=>' · '+Number(a||c)+'x'+String(Number(b||d)).padStart(2,'0'))
    if(!title)continue
    const year=String(entry.year||title.match(/\b(?:19|20)\d\d\b/)?.[0]||'')
    const language=classify({...entry,title})
    const key=[titleKey(title)||title,year,language].join('|')
    if(kind==='film'){
      const prior=byTitle.get(key)
      if(prior){
        prior.streams=[...new Set([...prior.streams,...links])].slice(0,12)
        if(!prior.poster)prior.poster=web(entry.poster||entry.cover)
        continue
      }
    }
    if(found.has(url))continue
    movies.push({kind:['tv','radio'].includes(kind)?kind:'film',title,url,poster:web(entry.poster||entry.cover||entry.image||entry.logo||entry.thumbnailUrl),year:/^(19|20)\d\d$/.test(year)?year:'',
      genre:label(entry.genre||entry.group||(kind==='radio'?'Radio':kind==='tv'?'TV':'Film'),56),director:label(entry.director,96)})
    if(kind==='film'){
      const movie=movies.at(-1)
      movie.streams=links
      movie.description=label(entry.description||entry.plot||entry.overview,1200)
      movie.duration=label(entry.duration||entry.runtime,40)
      movie.cast=label(entry.cast||entry.actors,240)
      movie.language=language
      for(const field of ['audioLanguage','subtitleLanguage']){
        if(entry[field])movie[field]=label(entry[field],60)
      }
      byTitle.set(key,movie)
    }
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

const playable=/\.(mp4|mkv|webm|m3u8|mpd|ogv|mov|m4v)(?:[?#]|$)/i

// A Veezie-style channel list can contain a catalogue URL per line.
// Only consume openly supplied metadata and direct media links, never page scripts.
export function publicPage(text,url){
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

// https://veezie.st/creare-canali-per-veezie-st-per-gli-sviluppatori/
function media(links){
  const list=(Array.isArray(links)?links.flat():[links]).flatMap(x=>String(x||'').split(/,\s*(?=https?:)/))
  return [...new Set(list.map(x=>browserPlayer(x.trim())||web(x.trim())).filter(x=>x&&(playable.test(new URL(x).pathname)||browserPlayer(x))))].slice(0,12)
}
async function channel(data,seen){
  const rows=[],queue=[]
  let skipped=0
  for(const key of ['movies','series','other']){
    if(typeof data[key]==='string')queue.push([data[key]])
  }
  for(const item of data.items||[]){
    if(item?.isSerieTv)queue.push([item.url,item.title||'Serie'])
    else if(item?.links)rows.push({...item,url:media(item.links)[0],streams:media(item.links)})
    else rows.push(typeof item==='string'?{url:item}:item)
  }
  if(data.next)queue.push([data.next])
  for(const [url,title] of queue){
    if(seen.size>=40){skipped++;continue}
    try{
      if(title){
        const body=await download(url,seen)
        for(const line of body.split(/\r?\n/)){
          const match=line.match(/^\s*(\d+x\d+)\s*-\s*(.+)$/i)
          if(match)rows.push({title:title+' · '+match[1],url:media(match[2])[0],streams:media(match[2]),genre:'Serie'})
          else if(line.trim())skipped++
        }
      }else{
        const result=await load(url,'film',true,seen)
        rows.push(...result.movies)
        skipped+=result.skipped
      }
    }catch{skipped++}
    if(rows.length>20000)fail('Lista troppo grande.')
  }
  if(!rows.some(row=>row?.url||row?.stream||row?.link||row?.contentUrl))
    fail('Canale senza video diretti o player esterni compatibili.')
  const result=clean(rows)
  result.skipped+=skipped
  return result
}
export async function collect(text,kind='film',nested=false,seen=new Set()){
  if(typeof text!=='string')fail('Lista mancante.')
  text=text.trim()
  if(kind==='radio'||kind==='tv'||/^#EXT(M3U|INF)/im.test(text))return parse(text,kind)
  let candidates
  if(/^[\[{]/.test(text)){
    let data
    try{data=JSON.parse(text)}catch{fail('Lista non valida.')}
    if(data && (Array.isArray(data.items)||['movies','series','other'].some(k=>typeof data[k]==='string')))
      return channel(data,seen)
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
    if(media(link).length)direct.push({url:media(link)[0],streams:media(link)})
    else if(!nested)feeds.add(link)
    else skipped++
  }
  if(feeds.size>24)fail('Dividi la lista in gruppi di massimo 24 fonti per importazione.')
  const links=[...feeds]
  for(let i=0;i<links.length;i+=4){
    const batch=await Promise.allSettled(links.slice(i,i+4).map(link=>load(link,'film',true,seen)))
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
async function load(url,kind='film',nested=false,seen=new Set()){
  if(kind==='film'&&web(url)&&playable.test(new URL(url).pathname))return clean([{url}])
  const body=await download(url,seen)
  if(/^\s*</.test(body)){
    if(kind==='radio'||kind==='tv')fail('Serve una playlist M3U, non una pagina HTML.')
    return publicPage(body,url)
  }
  return collect(body,kind,nested,seen)
}
async function download(url,seen){
  url=web(url,true)
  if(seen.has(url)||seen.size>=40)fail('Fonte ripetuta o limite raggiunto.')
  seen.add(url)
  if(!url)fail('Inserisci un URL HTTPS pubblico.')
  let r
  try{
    r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",headers:{Accept:'application/json, audio/x-mpegurl, application/vnd.apple.mpegurl, text/plain, text/html'},redirect:'error',signal:AbortSignal.timeout(9000)})
  }catch{fail('Fonte irraggiungibile. Verifica che il link sia diretto.')}
  if(!r.ok||/^(?:video\/|image\/|audio\/(?!x-mpegurl|mpegurl))/i.test(r.headers.get('content-type')||'')){
    await r.body?.cancel()
    fail('La fonte non ha restituito una lista M3U o JSON.')
  }
  return bodyText(r,1500000)
}
export {Invalid,fail,label,web,bodyText,load}
