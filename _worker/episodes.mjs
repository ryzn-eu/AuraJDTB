import {web,bodyText} from './catalog.mjs'
import {plain,attr,metadata} from './metadata.mjs'
import {browserPlayer,embedURL,videoURL} from '../players.mjs'

const frameHosts=new Set(['mloadm.cam','uqload.vc','vixsrc.to','uprot.net','clicka.cc','safego.cc'])
const unique=items=>[...new Set(items)]
function absolute(raw,base){
  try{return new URL(raw.replace(/&(?:amp|#0*38);/gi,'&'),base).href}catch{return ''}
}
function frames(html,base){
  const links=[]
  const markup=html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
  for(const [tag] of markup.matchAll(/<(?:iframe|a|div|button|li)\b[^>]{1,4096}>/gi)){
    if(/trailer|preview|teaser|preroll/i.test(tag))continue
    const frame=/^<iframe\b/i.test(tag)
    if(frame){
      const src=attr(tag,'data-src')||attr(tag,'src')
      if(src)links.push(absolute(src,base))
      continue
    }
    if(/^<a\b/i.test(tag)&&attr(tag,'href')){
      const link=browserPlayer(absolute(attr(tag,'href'),base))
      if(link)links.push(link)
    }
    for(const [,value] of tag.matchAll(/\sdata-(?:player|embed|video|src|url)\s*=\s*["']([^"']+)/gi)){
      const link=browserPlayer(absolute(value,base))
      if(link)links.push(link)
    }
  }
  return unique(links)
}
export function episodes(html,u){
  const list=new Map()
  if(u.hostname==='guardoseries.autos'){
    for(const [,path,s,e] of html.matchAll(/href=["'](?:https:\/\/guardoseries\.autos)?(\/episodio\/[\w-]+-stagione-(\d+)-episodio-(\d+))\/?["']/gi)){
      list.set('S'+Number(s)+' E'+Number(e),{url:u.origin+path+'/'})
    }
  }
  if(['www.animeworld.ac','www.animesaturn.net','guardaseriex.fun'].includes(u.hostname)){
    const slug=u.pathname.split('/')[2]
    for(const [tag] of html.matchAll(/<a\s[^>]{1,2048}>/gi)){
      const href=attr(tag,'href')
      const url=href&&web(absolute(href,u))
      if(!url)continue
      const page=new URL(url)
      if(page.origin!==u.origin||page.search||page.pathname.split('/')[2]!==slug)continue
      let season=1,number
      if(u.hostname==='www.animeworld.ac'&&/^\/play\/[\w.-]+\/[\w-]+\/?$/.test(page.pathname))number=attr(tag,'data-episode-num')
      if(u.hostname==='www.animesaturn.net')number=page.pathname.match(/^\/episode\/[\w-]+\/ep-(\d+)\/?$/)?.[1]
      if(u.hostname==='guardaseriex.fun'){
        const m=page.pathname.match(/^\/guarda\/[\w-]+\/(\d{1,3})-(\d+)\/?$/)
        if(m){season=Number(m[1]);number=m[2]}
      }
      if(/^\d{1,4}$/.test(number)){
        const key='S'+season+' E'+Number(number)
        const prior=list.get(key)
        if(prior&&u.hostname==='www.animeworld.ac'&&prior.url!==url){
          prior.others=unique([...(prior.others||[]),url]).slice(0,11)
        }else if(!prior)list.set(key,{url})
      }
    }
  }
  if(u.hostname==='eurostream.buzz'||u.hostname==='eurostreamings.digital'){
    let language=''
    for(const line of html.split(/<br\s*\/?>|\n/i)){
      const heading=line.replace(/<[^>]*>/g,' ')
      if(/\bstagione\b/i.test(heading)&&/\bita\b/i.test(heading))language=/\bsub\s*ita\b/i.test(heading)?'SUB ITA':'ITA'
      const match=line.match(/(?:^|>)\s*(\d{1,3})(?:&#215;|×|x)(\d{1,4})\b/i)
      if(!match)continue
      const media=Array.from(line.matchAll(/href\s*=\s*["'](https:\/\/[^"']+)/gi),m=>absolute(m[1],u))
      if(!media.length)continue
      const name='S'+Number(match[1])+' E'+Number(match[2])
      if(!list.has(name))list.set(name,{variants:new Map()})
      const entry=list.get(name),{variants}=entry
      const title=plain(line.slice(match.index+match[0].length).split(/<a\b/i)[0]).replace(/\s*[-–—:|]+$/,'').trim()
      if(title&&(!entry.title||language==='ITA'))entry.title=title
      variants.set(language,unique([...(variants.get(language)||[]),...media]).slice(0,16))
    }
  }
  return [...list].sort(([a],[b])=>a.localeCompare(b,'it',{numeric:true})).slice(0,1000)
}
const headers={redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'}
export function direct(html,url){
  const links=[]
  const add=raw=>{
    if(typeof raw!=='string')return
    if(!/\.(?:mp4|mkv|webm|m3u8|ogv|mov|m4v)(?:[?#]|$)/i.test(raw))return
    const value=web(absolute(raw,url))
    if(value&&videoURL(value)&&!/trailer|teaser|preview|preroll|\/(?:ads?|taunt|promo)\//i.test(value))links.push(value)
  }
  const visit=(data,depth=0,media=false)=>{
    if(!data||depth>5||links.length>24)return
    if(typeof data==='string')return add(data)
    if(Array.isArray(data))return data.slice(0,24).forEach(item=>visit(item,depth+1,media))
    if(/trailer|teaser|preview|advert/i.test(data.name||data.title||''))return
    if(data.drm||data.licenseUrl||/^(audio|image|text)\//i.test(data.type||''))return
    if(media&&typeof data.url==='string')add(data.url)
    if(typeof data.url==='string'&&/^(?:VideoObject|video\/|application\/(?:x-mpegurl|vnd\.apple\.mpegurl))/i.test(data['@type']||data.type||''))add(data.url)
    for(const key of ['file','src','source','sources','contentUrl','video','@graph','playlist','hls','mp4','streams','renditions'])if(Object.hasOwn(data,key))visit(data[key],depth+1,['sources','source','hls','mp4','streams','renditions'].includes(key))
  }
  if(/^\s*[\[{]/.test(html)){
    try{visit(JSON.parse(html))}catch{}
  }
  for(const [,json] of html.matchAll(/<script\b[^>]*\stype\s*=\s*["']application\/(?:ld\+)?json(?:;[^"']*)?["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{visit(JSON.parse(json))}catch{}
  }
  const markup=html.replace(/<(script|noscript|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<audio\b[^>]*>[\s\S]*?<\/audio>/gi,'')
  // Accept declarative JSON in player configuration, never execute page scripts.
  for(const [tag] of markup.matchAll(/<(?:video|div|source)\b[^>]{1,4096}>/gi)){
    if(/(?:class|id)=["'][^"']*(?:trailer|preview|teaser|preroll)/i.test(tag))continue
    for(const [,,value] of tag.matchAll(/\sdata-(?:sources|playlist)\s*=\s*(["'])(.*?)\1/gi)){
      if(!value)continue
      try{visit({sources:JSON.parse(value.replaceAll('&quot;','"'))})}catch{}
    }
  }

  for(const [tag] of markup.matchAll(/<(?:meta|video|source|a|link|div|button|li)\b[^>]{1,4096}>/gi)){
    if(!/\.(?:mp4|mkv|webm|m3u8|ogv|mov|m4v)\b/i.test(tag))continue
    if(/trailer|preview|teaser|preroll|type=["'](?:image|audio)/i.test(tag))continue
    if(/^<(?:meta|link)\b/i.test(tag)){
      if(/^og:video(?::url|:secure_url)?$/i.test(attr(tag,'property'))||/^contentUrl$/i.test(attr(tag,'itemprop')))add(attr(tag,'content')||attr(tag,'href'))
    }else{
      if(/^<(?:video|source|a)\b/i.test(tag))add(attr(tag,'src')||attr(tag,'href'))
      if(/\sdata-(?:video|file|src|url)\s*=/i.test(tag))for(const key of ['data-video','data-file','data-src','data-url'])add(attr(tag,key))
    }
  }
  return unique(links).slice(0,12)
}
async function resolve(raw,signal,budget,depth=0){
  const url=web(raw)
  if(!url||depth>3||signal.aborted)return {}
  const host=new URL(url).hostname
  const player=browserPlayer(raw)
  if(videoURL(url))return {streams:[url]}
  const id=player||url
  if(budget.has(id)||budget.size>=32)return {}
  budget.add(id)
  if(player&&host==='loadm.cam'){
    // This embed identifies its file in the fragment. Its HTML is identical even for missing files.
    const lookup=new URL('https://loadm.cam/api/public/resolve')
    lookup.searchParams.set('file1',new URL(player).hash.slice(1))
    lookup.searchParams.set('host',lookup.hostname)
    const result=await fetch(lookup.href,{...headers,signal})
    if(!result.ok){
      await result.body?.cancel()
      return {blocked:[401,403,451].includes(result.status),missing:result.status===404}
    }
    const target=JSON.parse(await bodyText(result,16000)).url
    if(!web(target))return {missing:true}
    return resolve(target,signal,budget,depth+1)
  }
  if(!frameHosts.has(host)&&(!player||/youtube|vimeo/.test(host)))return {}
  const response=await fetch(url,{...headers,signal})
  if(response.status===503){
    await response.body?.cancel()
    return {unavailable:true,offline:browserPlayer(raw)}
  }
  if(!response.ok){
    await response.body?.cancel()
    if([301,302,303,307,308].includes(response.status)&&depth<2){
      const next=absolute(response.headers.get('Location')||'',url)
      if(next&&next!==url){
        const result=await resolve(next,signal,budget,depth+1)
        if(result.offline===browserPlayer(next)&&result.offline)return {...result,offline:browserPlayer(raw)||result.offline}
        return result
      }
    }
    return {blocked:[401,403,451].includes(response.status)}
  }
  const html=await bodyText(response,1500000)
  // Some providers serve a maintenance notice with HTTP 200. Check visible
  // text only. Player scripts often include strings for inactive error states.
  const body=/maintenance/i.test(html)?html.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi,''):''
  if(body&&/\bthe system is under maintenance\b/i.test(plain(body,500)))
    return {maintenance:true,unavailable:true,offline:browserPlayer(raw)}
  if(/<form\b[\s\S]{0,8000}?<input\b/i.test(html)&&(/captcha|challenge-form/i.test(html)||host==='safego.cc'))return {blocked:true}
  const streams=direct(html,url)
  const nested=frames(html,url)
  if(host==='safego.cc'||host==='uprot.net'||host==='clicka.cc'){
    for(const [,href] of html.matchAll(/<a\b[^>]{0,1024}?\shref=["']([^"']+)["']/gi)){
      const target=absolute(href,url)
      if(embedURL(target)||videoURL(target))nested.push(target)
    }
  }
  if(depth>=3)return {streams}
  const candidates=unique(nested).filter(x=>{
    const checked=web(x)
    return checked&&(browserPlayer(x)||videoURL(checked)||frameHosts.has(new URL(checked).hostname))
  })
  if(!candidates.length)return {streams}
  const other=await resolveBatch(candidates,signal,budget,depth+1)
  return {...other,streams:unique([...streams,...other.streams]).slice(0,12)}
}
export async function resolveAll(links){
  const {offline,...result}=await resolveBatch(links,AbortSignal.timeout(6000),new Set(),0)
  const embeds=unique([...links.map(browserPlayer),...result.embeds].filter(url=>url&&!offline.includes(url))).slice(0,12)
  return {...result,embeds}
}
async function resolveBatch(links,signal,budget,depth){
  // Direct media need no network lookup. Bound fan-out across the entire tree.
  const inputs=unique(links).filter(webLink=>web(webLink)).sort((a,b)=>Number(!!videoURL(b))-Number(!!videoURL(a)))
  const batch=inputs.slice(0,depth?12:32)
  const results=await Promise.allSettled(batch.map(raw=>resolve(raw,signal,budget,depth)))
  const resolved=results.map(r=>r.value||{})
  return {
    streams:unique(resolved.flatMap(r=>r.streams||[])).slice(0,12),
    embeds:unique([...batch.map(browserPlayer).filter(Boolean),...resolved.flatMap(r=>r.embeds||[])]).slice(0,12),
    offline:resolved.flatMap(r=>r.offline||[]),
    maintenance:resolved.some(r=>r.maintenance),
    blocked:resolved.some(r=>r.blocked),missing:resolved.some(r=>r.missing),
    unavailable:results.some(r=>r.status==='rejected'||r.value?.unavailable)
  }
}
// The episode landing page links to a separate watch page. Only follow the
// exact same show and episode, and only from the public play action.
async function saturn(html,page,signal){
  const u=new URL(page)
  const target=u.origin+u.pathname.replace(/^\/episode\//,'/anime/')
  if(![...html.matchAll(/<a\b[^>]{1,2048}>/gi)].some(([a])=>
    attr(a,'class').split(/\s+/).includes('ept-btn--play')&&absolute(attr(a,'href'),u)===target))return {}
  const response=await fetch(target,{...headers,signal})
  if(!response.ok){
    await response.body?.cancel()
    return {blocked:[401,403,451].includes(response.status),unavailable:true}
  }
  const watch=await bodyText(response,4000000)
  const links=frames(watch,target)
  const config=watch.match(/\sx-data="watchPage\(([^"]+)\)"/)?.[1]
  if(config)try{
    const data=JSON.parse(config.replaceAll('&quot;','"').replaceAll('&#039;',"'").replaceAll('&amp;','&'))
    if(data.currentUrl&&absolute(data.currentUrl,u)!==target)return {unavailable:true}
    for(const server of (data.servers||[]).slice(0,16)){
      if(typeof server.link==='string')links.push(absolute(server.link,target))
    }
  }catch{}
  const streams=direct(watch,target)
  // Forward the provider's own short-lived embed URL unchanged only to its
  // issuing origin. Neither persist it nor expose it to clients or other sites.
  const players=unique(links).filter(x=>/^https:\/\/play\.saturncdn\.net\/embed\/\d+(?:\?[^#\s]{1,1024})?$/.test(x))
  const results=await Promise.allSettled(players.slice(0,4).map(async url=>{
    const r=await fetch(url,{...headers,signal})
    if(!r.ok){await r.body?.cancel();return {blocked:[401,403,451].includes(r.status)}}
    const body=await bodyText(r,500000)
    return {streams:direct(body,url),links:frames(body,url)}
  }))
  const values=results.map(r=>r.value||{})
  return {streams:[...streams,...links.filter(x=>web(x)&&videoURL(x)),...values.flatMap(x=>x.streams||[])],
    links:[...links,...values.flatMap(x=>x.links||[])].filter(x=>browserPlayer(x)),
    blocked:values.some(x=>x.blocked),unavailable:results.some(x=>x.status==='rejected'),
    externalPlayer:players.length>0}
}
// The public episode API used by AnimeWorld-API identifies the episode
// by the last part of the selected link. Ignore unrelated player URLs.
async function animeWorld(choice){
  const responses=await Promise.allSettled([choice.url,...choice.others||[]].map(async link=>{
    const id=new URL(link).pathname.split('/')[3]
    if(!/^[a-zA-Z0-9_-]{1,64}$/.test(id))return {}
    const endpoint='https://www.animeworld.ac/api/episode/info?id='+id+'&alt=0'
    const res=await fetch(endpoint,{...headers,signal:AbortSignal.timeout(6000)})
    if(!res.ok){
      await res.body?.cancel()
      return {blocked:[401,403,451].includes(res.status),unavailable:res.status>=500}
    }
    const data=JSON.parse(await bodyText(res,64000))
    if(data.name!==id)return {}
    const url=web(data.grabber)
    return url&&videoURL(url)&&!/(trailer|preview|teaser|preroll)/i.test(url)?{url}:{}
  }))
  return {streams:unique(responses.flatMap(x=>x.value?.url||[])),blocked:responses.some(x=>x.value?.blocked),
    unavailable:responses.some(x=>x.status==='rejected'||x.value?.unavailable)}
}
export async function discover(html,u,index,variant=0,mode=''){
  const rows=episodes(html,u)
  const info=index===null?metadata(html,u):undefined
  if(index===null&&(rows.length||mode==='catalog'))return {
    info,episodes:rows.map(([name])=>name),
    titles:Object.fromEntries(rows.filter(([,x])=>x.title).map(([name,x])=>[name,x.title]))
  }
  const row=typeof index==='string'?rows.find(([key])=>key===index):rows[index]
  const choice=row?.[1]
  if(index!==null&&!choice)return {streams:[]}
  const page=choice?.url||u.href
  const languages=choice?.variants?[...choice.variants.keys()].sort((a,b)=>a.localeCompare(b)):[]
  const media=variant==='auto'&&choice?.variants?languages.flatMap(k=>choice.variants.get(k)):choice?.variants?.get(languages[variant])
  if(choice?.variants&&!media)return {streams:[],languages}
  if(choice?.url&&u.hostname==='www.animeworld.ac'&&mode!=='info'){
    const result=await animeWorld(choice)
    if(result.streams.length||result.blocked)return {...result,episode:row[0],languages}
  }
  if(choice?.url){
    const res=await fetch(page,{...headers,signal:AbortSignal.timeout(6000),cf:{cacheTtlByStatus:{'200-299':600}}})
    if(!res.ok)return {streams:[],blocked:res.status===403}
    html=await bodyText(res,u.hostname==='www.animesaturn.net'?4000000:1500000)
  }
  if(mode==='info')return {info:choice?.url?metadata(html,new URL(page)):{}}
  const links=media||frames(html,page)
  const streams=media?[]:direct(html,page)
  const extra=choice?.url&&u.hostname==='www.animesaturn.net'?
    await saturn(html,page,AbortSignal.timeout(8000)).catch(()=>({unavailable:true})):{}
  const result=await resolveAll([...links,...extra.links||[]])
  streams.push(...extra.streams||[])
  return {...result,blocked:!!(result.blocked||extra.blocked),unavailable:!!(result.unavailable||extra.unavailable),externalPlayer:extra.externalPlayer,info,streams:unique([...streams,...result.streams]).slice(0,12),episode:row?.[0],languages}
}
