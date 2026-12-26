import {context} from './extractors.mjs'
import {pool} from '../stream-engine.mjs'
import {bodyText,web} from './catalog.mjs'
import {browserPlayer,embeddedFilm,matchedVix,videoURL} from '../players.mjs'

// Read the first media field from the provider's public player configuration.
// The base-36 dictionary is data. Never run downloaded scripts or modify the URL.
export function playlist(html,id,report={}){
  if(!/^[a-z0-9]{12}$/.test(id))return ''
  report.status=html.includes('m3u8')?'unsupported-playlist':'no-playlist'
  const accept=value=>{
    if(!value||value.length>2048)return ''
    try{
      const url=new URL(value)
      // Do not expose a rejected URL, a signed query, a host page or a promotional clip.
      report.status=/\/(?:taunt|promo|ad|preview)\//i.test(url.pathname)?'preview':
        !url.pathname.includes('/'+id+'_o/')?'different-file':'unsupported-format'
      if(!/^https:\/\/strm\d+\.uqload\.vc\/hls2\/\d+\/\d+\/[a-z0-9]{12}_o\/master\.m3u8(?:\?|$)/.test(value)||
         url.hash||!url.pathname.endsWith('/'+id+'_o/master.m3u8'))return ''
      return value
    }catch{return ''}
  }
  for(const block of html.split('<script').slice(1,80)){
    const script=block.split('</script>',1)[0]
    if(!script.includes('m3u8')||script.length>64000)continue
    let fields=script
    const packed=script.match(/return p\}\('(.{1,16000})',36,(\d{1,4}),'([^'\n]{1,30000})'\.split\('\|'\)/)
    if(packed){
      const words=packed[3].split('|')
      if(words.length!==Number(packed[2]))continue
      fields=packed[1].slice(0,2048).replace(/\b[a-z0-9]{1,3}\b/g,k=>k.length>1&&k.startsWith('0')?k:words[parseInt(k,36)]||k)
    }
    const match=fields.match(/\bsource[s]?["']?\s*:\s*\[\s*\{\s*["']?file["']?\s*:\s*["']([^"']+)["']/i)
    const result=accept(match?.[1])
    if(result)return result
  }
  return ''
}

// https://uqload.vc/api.html#file_direct_link
// Only the Worker can supply this credential. Never forward a provider response,
// error message, redirect or secret to the caller. Media are fetched by the player.
async function directLink(id,key,ctx){
  const endpoint=new URL('https://uqload.vc/api/file/direct_link')
  endpoint.search=new URLSearchParams({key,file_code:id,hls:'1'})
  try{
    const response=await ctx.request(endpoint.href,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)},'Uqload')
    if(!response.ok){
      await response.body?.cancel()
      return [401,403].includes(response.status)?{blocked:true}:{unavailable:true}
    }
    const {status,result}=JSON.parse(await bodyText(response,64000))
    if([401,403].includes(Number(status)))return {blocked:true}
    if(Number(status)!==200||!result)return {unavailable:true}
    const duration=Number(result.file_length)
    if(duration>0&&duration<=60)return {playbackStatus:'preview'}
    const versions=Array.isArray(result.versions)?result.versions.slice(0,8):[]
    const links=[result.hls_direct,...versions.map(v=>v?.url)]
    const streams=[]
    let preview=false
    for(const link of links){
      if(typeof link!=='string'||link.length>4096||!videoURL(link))continue
      const u=new URL(link)
      if(u.port||u.hash||!/(^|\.)uqload\.vc$/.test(u.hostname)||!/\.(m3u8|mp4)$/i.test(u.pathname))continue
      let decoded
      try{decoded=decodeURIComponent(link)}catch{continue}
      if(link.includes(key)||decoded.includes(key)||[...u.searchParams.keys()].some(k=>/^(api_?key|key|password)$/i.test(k)))continue
      if(/\/(?:taunt|promo|ad|preview)\//i.test(u.pathname)){preview=true;continue}
      streams.push(link)
    }
    return streams.length?{streams}:{playbackStatus:preview?'preview':'no-playlist'}
  }catch{return {unavailable:true}}
}

// Only a Play gesture can request playback of a published catalog item.
export async function playback(data,origin,apiKey,ctx=context()){
  // A publicly declared stream can be tried immediately, with no form or paid API request.
  if(data.streams?.length&&(!ctx.expand||!data.embeds?.length))return prepareStreams({...data,playbackStatus:'candidate'},ctx)
  if(!data.embeds?.length)return data
  const key=typeof apiKey==='string'?apiKey.trim():''
  // The host serves only a short clip when its own player is not used.
  // Let the viewer start the official, isolated player with its normal controls.
  const film=data.provider==='guardaplay.autos'&&!data.episode
  const series=data.episode&&['guardoseries.autos','eurostreamings.digital','eurostream.buzz','guardaseriex.fun'].includes(data.provider)
  if(ctx.inlinePlayer&&(film||ctx.player40&&series)){
    const eligible=data.embeds.filter(url=>!ctx.denied.has(url))
    const inline=eligible.map(embeddedFilm).find(Boolean)
    const sameTab=ctx.player40&&eligible.map(url=>matchedVix(url,data.episode)).find(Boolean)
    if(inline||sameTab){
      data={...data,...(inline?{inline}:{}),...(sameTab?{sameTab}:{}),
        playbackStatus:data.streams?.length?'candidate':'external'}
      if(!key)return data
    }
  }
  const links=new Map()
  for(const value of data.embeds){
    if(!key&&ctx.denied.has(value))continue
    const player=browserPlayer(value)
    const id=player.match(/^https:\/\/uqload\.vc\/(?:e\/([a-z0-9]{12})(?:\?|$)|embed-([a-z0-9]{12})\.html$)/)
    if(id&&(id[1]||key))links.set(id[1]||id[2],player)
  }
  if(!links.size)return {...data,playbackStatus:data.streams?.length?'candidate':'no-provider'}
  const attempts=await pool([...links],3,([id,link])=>key?directLink(id,key,ctx):playForm(link,origin,ctx),ctx.signal)
  const results=attempts.map(t=>t.value||{unavailable:true})
  const streams=[...new Set([...(data.streams||[]),...results.flatMap(r=>r.streams||[])])].slice(0,12)
  // Only the browser can confirm video frames and the final duration.
  if(streams.length)return {...data,streams,playbackStatus:'candidate'}
  const error=results.find(r=>r.playbackStatus==='preview')||results.find(r=>r.maintenance)||results[0]
  return {...data,...error}
}
async function playForm(link,origin,ctx){
  const data={}
  const id=new URL(link).pathname.slice(3)
  const options={credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)}
  try{
    const entry=await ctx.request(link,options,'Uqload')
    if(!entry.ok){await entry.body?.cancel();return {...data,unavailable:true}}
    const page=await bodyText(entry,64000)
    if(/under maintenance/i.test(page))return {...data,maintenance:true}
    const markup=page.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
    if(!/<form\b[^>]*action="\/dl"[^>]*method="POST"/i.test(page)||
       !/name="op" value="embed"/.test(page)||!page.includes('name="file_code"')||
       /captcha|challenge-form|turnstile|type="password"/i.test(markup)||
       /<input\b(?![^>]*name="(?:op|auto|file_code|referer)")/i.test(markup))return {...data,playbackStatus:'no-play-form'}
    const body=new URLSearchParams({op:'embed',file_code:id,auto:'1',referer:origin+'/'})
    const response=await ctx.request('https://uqload.vc/dl',{...options,method:'POST',body},'Uqload')
    if(!response.ok){await response.body?.cancel();return {...data,unavailable:true}}
    const html=await bodyText(response,300000)
    if(/the system is under maintenance/i.test(html))return {...data,maintenance:true}
    const report={}
    const stream=playlist(html,id,report)
    if(stream)return {streams:[stream]}
    return {...data,playbackStatus:report.status}
  }catch{return {...data,unavailable:true}}
}

// Inspect only public manifests already resolved for a published item.
// Never proxy segments or pass cookies. A network failure in the Worker
// doesn't imply the user's browser will fail, so keep unknowns as backups.
export async function prepareStreams(data,ctx=context()){
  if(!data.streams?.length||data.streams.length===1)return data
  let budget=3
  const checks=await Promise.all(data.streams.map(async url=>{
    if(!web(url)||!/^https:\/\/[^?#]+\.m3u8$/i.test(url)||budget--<=0)return 'unknown'
    try{
      const response=await ctx.request(url,{redirect:'error',credentials:'omit',
        signal:AbortSignal.timeout(1600),cf:{cacheTtlByStatus:{'200':15,'400-599':0}}},'HLS')
      if(!response.ok){await response.body?.cancel();return [401,403,404,410,429,451].includes(response.status)?'rejected':'unknown'}
      const text=(await bodyText(response,256000)).trim()
      if(!text.startsWith('#EXTM3U'))return 'rejected'
      if(/^#EXT-X-STREAM-INF:/m.test(text))return 'manifest'
      const durations=Array.from(text.matchAll(/^#EXTINF:([\d.]+),/gm),m=>Number(m[1]))
      if(!durations.length||!/^#EXT-X-ENDLIST\s*$/m.test(text))return 'unknown'
      const seconds=durations.reduce((sum,n)=>sum+n,0)
      return seconds>60?'manifest':seconds>0?'short':'unknown'
    }catch{return 'unknown'}
  }))
  const streams=['manifest','unknown'].flatMap(state=>data.streams.filter((_,i)=>checks[i]===state))
  // Keep short films available. The client applies the title-specific duration rule.
  streams.push(...data.streams.filter((_,i)=>checks[i]==='short'))
  return {...data,streams}
}
