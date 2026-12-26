import {guardaPlay} from './guardaplay.mjs'
import {registry,context} from './extractors.mjs'
import {animeWorld} from './animeworld.mjs'
import {saturn} from './animesaturn.mjs'
import {combineSignals,visible} from '../stream-engine.mjs'
import {web,bodyText} from './catalog.mjs'
import {plain,attr,metadata} from './metadata.mjs'
import {browserPlayer,embedURL,videoURL} from '../players.mjs'

const frameHosts=new Set(['mloadm.cam','uqload.vc','vixsrc.to','uprot.net','clicka.cc','safego.cc'])
const unique=items=>[...new Set(items)]
function absolute(raw,base){
  try{return new URL(raw.replace(/&(?:amp|#0*38);/gi,'&'),base).href}catch{return ''}
}
export function frames(html,base){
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
    let language='',saga=false
    const absoluteNumbering=/category-anime-cartoni-animati/i.test(html)&&/Saga [^<]{1,120}\(ep\. 1 - /i.test(html)
    for(const line of html.split(/<br\s*\/?>|\n/i)){
      const heading=line.replace(/<[^>]*>/g,' ')
      if(/\bstagione\b/i.test(heading)&&/\bita\b/i.test(heading))language=/\bsub\s*ita\b/i.test(heading)?'SUB ITA':'ITA'
      if(absoluteNumbering&&/su-spoiler-title/i.test(line)){
        saga=/\bSaga\b/.test(heading)
        language=/\bsub\s*ita\b/i.test(heading)?'SUB ITA':'ITA'
      }
      const numeric=saga&&line.match(/^\s*(\d{3,4})\s+[^<]{0,250}<a\s/i)
      if(numeric&&list.has('S1 E'+Number(numeric[1])))continue
      const match=numeric?Object.assign([numeric[1],'1',numeric[1]],{index:line.indexOf(numeric[1])}):line.match(/(?:^|>)\s*(\d{1,3})(?:&#215;|×|x)(\d{1,4})\b/i)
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
    if(!/\.(?:mp4|mkv|webm|m3u8|mpd|ogv|mov|m4v)(?:[?#]|$)/i.test(raw))return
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
    for(const key of ['file','src','source','sources','contentUrl','video','@graph','playlist','hls','dash','mpd','mp4','streams','renditions'])if(Object.hasOwn(data,key))visit(data[key],depth+1,['sources','source','hls','dash','mpd','mp4','streams','renditions'].includes(key))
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
    if(!/\.(?:mp4|mkv|webm|m3u8|mpd|ogv|mov|m4v)\b/i.test(tag))continue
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
async function resolve(raw,signal,budget,depth,ctx,extractor){
  const url=web(raw)
  if(!url||depth>3||signal.aborted)return {}
  const host=new URL(url).hostname
  const player=browserPlayer(raw)
  // A published VixSrc URL is a browser destination, never a media file.
  // Leave navigation to the browser on clients that support same-tab playback.
  if(ctx.player40&&player&&host==='vixsrc.to')return {}
  const id=player||url
  if(budget.has(id)||budget.size>=32)return {}
  budget.add(id)
  if(player&&host==='loadm.cam'){
    // This embed identifies its file in the fragment. Its HTML is identical even for missing files.
    const lookup=new URL('https://loadm.cam/api/public/resolve')
    lookup.searchParams.set('file1',new URL(player).hash.slice(1))
    lookup.searchParams.set('host',lookup.hostname)
    const result=await ctx.request(lookup.href,{...headers,signal},'LoadM')
    if(!result.ok){
      await result.body?.cancel()
      return {blocked:[401,403,451].includes(result.status),missing:result.status===404}
    }
    const target=JSON.parse(await bodyText(result,16000)).url
    if(!web(target))return {missing:true}
    return extractors.run({url:web(target),raw:target,signal,budget,depth:depth+1},ctx)
  }
  if(!frameHosts.has(host)&&(!player||/youtube|vimeo/.test(host)))return {}
  const response=await ctx.request(url,{...headers,signal},extractor)
  if(response.status===503){
    await response.body?.cancel()
    return {unavailable:true,offline:browserPlayer(raw)}
  }
  if(!response.ok){
    await response.body?.cancel()
    if([301,302,303,307,308].includes(response.status)&&depth<2){
      const next=absolute(response.headers.get('Location')||'',url)
      if(next&&next!==url){
        const result=await extractors.run({url:web(next),raw:next,signal,budget,depth:depth+1},ctx)
        if(result.offline===browserPlayer(next)&&result.offline)return {...result,offline:browserPlayer(raw)||result.offline}
        return result
      }
    }
    return {blocked:[401,403,451].includes(response.status),missing:[404,410].includes(response.status),unavailable:response.status>=500||response.status===429}
  }
  const html=await bodyText(response,1500000)
  // Some providers serve a maintenance notice with HTTP 200. Check visible
  // text only. Player scripts often include strings for inactive error states.
  const body=/maintenance/i.test(html)?html.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi,''):''
  if(body&&/\bthe system is under maintenance\b/i.test(plain(body,500)))
    return {maintenance:true,unavailable:true,offline:browserPlayer(raw)}
  // Stylesheets may contain an unused badge selector. Keep challenge checks
  // on the form, scripts and every other part of the actual page.
  const markup=html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
  if(/<form\b[\s\S]{0,8000}?<input\b/i.test(markup)&&(/captcha|challenge-form|turnstile/i.test(markup)||host==='safego.cc')){
    ctx.denied.add(raw)
    ctx.report?.({host,extractor,http:response.status,state:'denied'})
    return {blocked:true}
  }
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
  const other=await resolveBatch(candidates,signal,budget,depth+1,ctx)
  return {...other,streams:unique([...streams,...other.streams]).slice(0,12)}
}
export async function resolveAll(links,ctx=context()){
  const {offline,...result}=await resolveBatch(links,combineSignals(ctx.signal,AbortSignal.timeout(9000)),new Set(),0,ctx)
  const embeds=unique([...links.map(browserPlayer),...result.embeds].filter(url=>url&&!offline.includes(url))).slice(0,12)
  return {...result,embeds}
}
async function resolveBatch(links,signal,budget,depth,ctx){
  // Direct media need no network lookup. Bound fan-out across the entire tree.
  const inputs=unique(links).filter(webLink=>web(webLink)).sort((a,b)=>Number(!!videoURL(b))-Number(!!videoURL(a)))
  const batch=inputs.slice(0,depth?12:32)
  const results=await Promise.allSettled(batch.map(raw=>extractors.run({raw,url:web(raw),signal,budget,depth},ctx)))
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
function hostModule(id,hosts){
 return {id,supports:input=>!!input.url&&(!hosts||hosts.includes(new URL(input.url).hostname)),
   resolve:({raw,signal,budget,depth},ctx)=>resolve(raw,signal,budget,depth,ctx,id)}
}
async function euroStream({choice,variant,languages},ctx){
 const allowed=k=>!k||visible({language:k},ctx.filter)
 const links=variant==='auto'?languages.filter(allowed).flatMap(k=>choice.variants.get(k)):
   allowed(languages[variant])?choice.variants.get(languages[variant]):null
 return resolveAll(links||[],ctx)
}
export const extractors=registry([
 {id:'GuardaPlay',supports:x=>x.host==='guardaplay.autos',resolve:guardaPlay},
 {id:'Eurostream',supports:x=>!!x.choice?.variants&&['eurostream.buzz','eurostreamings.digital'].includes(x.host),resolve:euroStream},
 {id:'AnimeWorld',supports:x=>x.host==='www.animeworld.ac'&&!!x.choice?.url,resolve:animeWorld},
 {id:'AnimeSaturn',supports:x=>x.host==='www.animesaturn.net'&&!!x.choice?.url,resolve:saturn},
 {id:'direct',supports:x=>!!videoURL(x.url),resolve:({url})=>({streams:[url]})},
 hostModule('LoadM',['loadm.cam','mload.cam','mloadm.cam']),
 hostModule('Uqload',['uqload.vc']),
 hostModule('VixSrc',['vixsrc.to']),
 hostModule('MixDrop',['mixdrop.to','mixdrop.ag','mixdrop.co']),
 hostModule('Clicka',['clicka.cc']),
 hostModule('Uprot',['uprot.net']),
 hostModule('public-player')
])
export async function discover(html,u,index,variant=0,mode='',ctx=context()){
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
  if(choice?.variants){
    if(mode==='info')return {info:choice.title?{episodeTitle:choice.title}:{}}
    const result=await extractors.run({host:u.hostname,choice,variant,languages},ctx)
    return {...result,episode:row[0],languages,anime:/category-anime-cartoni-animati/i.test(html)}
  }
  if(choice?.url&&u.hostname==='www.animeworld.ac'&&mode!=='info'){
    const result=await extractors.run({host:u.hostname,choice},ctx)
    if(result.streams.length||result.blocked||result.missing||result.unavailable)return {...result,episode:row[0],languages}
  }
  if(choice?.url){
    const res=await ctx.request(page,{...headers,signal:AbortSignal.timeout(6000),cf:{cacheTtlByStatus:{'200-299':600}}},'episode')
    if(!res.ok){await res.body?.cancel();return {streams:[],blocked:[401,403,451].includes(res.status),missing:res.status===404,unavailable:res.status>=500||res.status===429}}
    html=await bodyText(res,u.hostname==='www.animesaturn.net'?4000000:1500000)
  }
  if(mode==='info')return {info:choice?.url?metadata(html,new URL(page)):{}}
  const links=frames(html,page)
  const streams=direct(html,page)
  const extra=(choice?.url&&u.hostname==='www.animesaturn.net'||u.hostname==='guardaplay.autos')?
    await extractors.run({host:u.hostname,choice,html,page,direct,frames,absolute},ctx):{}
  const result=await resolveAll([...links,...extra.links||[]],ctx)
  streams.push(...extra.streams||[])
  return {...result,extractor:extra.extractor||'public-player',missing:!!(result.missing||extra.missing),blocked:!!(result.blocked||extra.blocked),unavailable:!!(result.unavailable||extra.unavailable),externalPlayer:!!(extra.externalPlayer||result.embeds?.length&&!result.streams.length),info,streams:unique([...streams,...result.streams]).slice(0,12),episode:row?.[0],languages}
}
