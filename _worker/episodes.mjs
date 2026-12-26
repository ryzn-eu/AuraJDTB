import {web,publicPage,bodyText} from './catalog.mjs'
import {embedURL,videoURL,verificationURL} from '../players.mjs'

const frameHosts=new Set(['mloadm.cam','uqload.vc','vixsrc.to','uprot.net','clicka.cc','safego.cc'])
const unique=items=>[...new Set(items)]
function absolute(raw,base){
  try{return new URL(raw.replace(/&(?:amp|#0*38);/gi,'&'),base).href}catch{return ''}
}
function frames(html,base){
  return unique(Array.from(html.matchAll(/<iframe\b[^>]{1,4096}>/gi),m=>{
    const src=m[0].match(/\sdata-src\s*=\s*["']([^"']+)/i)||m[0].match(/\ssrc\s*=\s*["']([^"']+)/i)
    return src?absolute(src[1],base):''
  }).filter(Boolean))
}
export function episodes(html,u){
  const list=new Map()
  if(u.hostname==='guardoseries.autos'){
    for(const [,path,s,e] of html.matchAll(/href=["'](?:https:\/\/guardoseries\.autos)?(\/episodio\/[\w-]+-stagione-(\d+)-episodio-(\d+))\/?["']/gi)){
      list.set('S'+Number(s)+' E'+Number(e),{url:u.origin+path+'/'})
    }
  }
  if(u.hostname==='eurostream.buzz'){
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
      const {variants}=list.get(name)
      variants.set(language,unique([...(variants.get(language)||[]),...media]).slice(0,8))
    }
  }
  return [...list].slice(0,1000)
}
const headers={redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'}
function direct(html,url){
  try{
    return publicPage(html,url).movies.flatMap(m=>m.streams||[m.url])
      .filter(x=>!/trailer|teaser|preview/i.test(x)&&videoURL(x))
  }catch{return []}
}
async function resolve(raw,signal,depth=0){
  const url=web(raw)
  if(!url)return {}
  const host=new URL(url).hostname
  const player=embedURL(raw)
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
    return {players:[player]}
  }
  if(videoURL(url))return {streams:[url]}
  if(!frameHosts.has(host))return player?{players:[player]}:{}
  const response=await fetch(url,{...headers,signal})
  if(!response.ok){
    await response.body?.cancel()
    if([301,302,303,307,308].includes(response.status)&&depth<2){
      const next=absolute(response.headers.get('Location')||'',url)
      if(next&&next!==url)return resolve(next,signal,depth+1)
    }
    return {blocked:[401,403,451].includes(response.status)}
  }
  const html=await bodyText(response,1500000)
  const denied=response.headers.get('x-frame-options')||/frame-ancestors/i.test(response.headers.get('content-security-policy')||'')
  if(host==='safego.cc'){
    // Keep interactive steps on the provider's own origin. Never submit the form here.
    if(/<form\b/i.test(html)&&/<input\b/i.test(html)){
      return !denied&&depth>0&&verificationURL(url)?{verification:url}:{blocked:true}
    }
    const center=html.match(/<center\b[^>]*>([\s\S]{0,5000}?)<\/center>/i)?.[1]
    const link=center?.match(/<a\b[^>]{0,1024}?\shref\s*=\s*["']([^"']+)["']/i)
    if(link&&depth<3){
      const target=absolute(link[1],url)
      if(target&&target!==url)return resolve(target,signal,depth+1)
    }
  }
  const streams=direct(html,url)
  const players=frames(html,url).map(embedURL).filter(Boolean)
  if(new URL(url).hostname==='uprot.net'){
    for(const [,href] of html.matchAll(/<a\b[^>]{0,1024}?\shref=["']([^"']+)["']/gi)){
      const target=embedURL(absolute(href,url))
      if(target&&new URL(target).hostname==='maxstream.video')players.push(target)
    }
  }
  if(!streams.length&&!players.length&&player&&!denied&&/text\/html/i.test(response.headers.get('content-type')||''))players.push(player)
  return {streams,players}
}
export async function discover(html,u,index,variant=0){
  const rows=episodes(html,u)
  if(rows.length&&index===null)return {episodes:rows.map(([name])=>name)}
  const row=typeof index==='string'?rows.find(([key])=>key===index):rows[index]
  const choice=row?.[1]
  if(index!==null&&!choice)return {streams:[]}
  const page=choice?.url||u.href
  const languages=choice?.variants?[...choice.variants.keys()].sort((a,b)=>a.localeCompare(b)):[]
  const media=choice?.variants?.get(languages[variant])
  if(choice?.variants&&!media)return {streams:[],languages}
  if(choice?.url){
    const res=await fetch(page,{...headers,signal:AbortSignal.timeout(6000)})
    if(!res.ok)return {streams:[],blocked:res.status===403}
    html=await bodyText(res,1500000)
  }
  const links=media||frames(html,page)
  const streams=media?[]:direct(html,page)
  const signal=AbortSignal.timeout(6000)
  const results=await Promise.allSettled(unique(links).slice(0,8).map(raw=>resolve(raw,signal)))
  const resolved=results.map(r=>r.value||{})
  return {
    streams:unique([...streams,...resolved.flatMap(r=>r.streams||[])]).slice(0,12),
    players:unique(resolved.flatMap(r=>r.players||[])).slice(0,6),
    checks:resolved.flatMap((r,n)=>{
      if(!r.verification)return []
      const key=new URL(links[n]).pathname.split('/')[1]
      const name=new Map([['mix','MixDrop'],['tv','Turbovid'],['delta','DeltaBit']]).get(key)||'Fonte '+(n+1)
      return [{url:r.verification,name}]
    }),
    episode:row?.[0],languages,blocked:resolved.some(r=>r.blocked),
    missing:resolved.some(r=>r.missing),unavailable:results.some(r=>r.status==='rejected')
  }
}
