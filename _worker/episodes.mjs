import {web,publicPage,bodyText} from './catalog.mjs'

const frameHosts=new Set(['mloadm.cam','uqload.vc','vixsrc.to','uprot.net','clicka.cc'])
const unique=items=>[...new Set(items)]
function frames(html){
  return unique(Array.from(html.matchAll(/<iframe\b[^>]{1,4096}>/gi),m=>
    m[0].match(/\s(?:data-)?src=["'](https:\/\/[^"']+)/i)?.[1]).filter(Boolean))
}
export function episodes(html,u){
  const list=new Map()
  if(u.hostname==='guardoseries.autos'){
    for(const [,path,s,e] of html.matchAll(/href=["'](?:https:\/\/guardoseries\.autos)?(\/episodio\/[\w-]+-stagione-(\d+)-episodio-(\d+))\/?["']/gi)){
      list.set('S'+Number(s)+' E'+Number(e),{url:u.origin+path+'/'})
    }
  }
  if(u.hostname==='eurostream.buzz'){
    for(const line of html.split(/<br\s*\/?>|\n/i)){
      const match=line.match(/(?:^|>)\s*(\d{1,3})(?:&#215;|×|x)(\d{1,4})\b/i)
      if(!match)continue
      const media=Array.from(line.matchAll(/href=["'](https:\/\/[^"']+)/gi),m=>m[1])
      if(media.length)list.set('S'+Number(match[1])+' E'+Number(match[2]),{media})
    }
  }
  return [...list].slice(0,1000)
}
async function read(url){
  const response=await fetch(url,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)})
  if(!response.ok)return ''
  return bodyText(response,1500000)
}
function direct(html,url){
  try{
    return publicPage(html,url).movies.flatMap(m=>m.streams||[m.url])
      .filter(x=>!/trailer|teaser|preview/i.test(x)&&/\.(?:mp4|webm|m3u8|ogv|mov|m4v)(?:[?#]|$)/i.test(x))
  }catch{return []}
}
export async function discover(html,u,index){
  const rows=episodes(html,u)
  if(rows.length&&index===null)return {episodes:rows.map(([name])=>name)}
  const choice=rows[index]?.[1]
  if(index!==null&&!choice)return {streams:[]}
  const page=choice?.url||u.href
  if(choice?.url)html=await read(page)
  const links=choice?.media||frames(html)
  const streams=choice?.media?[]:direct(html,page)
  const results=await Promise.allSettled(unique(links).slice(0,6).map(async raw=>{
    const url=web(raw.replaceAll('&amp;','&'))
    if(!url)return []
    if(/\.(mp4|m3u8|webm)$/i.test(new URL(url).pathname))return [url]
    if(!frameHosts.has(new URL(url).hostname))return []
    return direct(await read(url),url)
  }))
  return {streams:unique([...streams,...results.flatMap(r=>r.value||[])]).slice(0,12)}
}
