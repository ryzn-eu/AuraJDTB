import {attr} from './metadata.mjs'
import {web,bodyText} from './catalog.mjs'
import {browserPlayer,videoURL} from '../players.mjs'
const unique=items=>[...new Set(items)]
const headers={redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'}
// The episode landing page links to a separate watch page. Only follow the
// exact same show and episode, and only from the public play action.
export async function saturn({html,page,direct,frames,absolute},ctx){
  const u=new URL(page)
  const target=u.origin+u.pathname.replace(/^\/episode\//,'/anime/')
  if(![...html.matchAll(/<a\b[^>]{1,2048}>/gi)].some(([a])=>
    attr(a,'class').split(/\s+/).includes('ept-btn--play')&&absolute(attr(a,'href'),u)===target))return {}
  const response=await ctx.request(target,headers,'AnimeSaturn')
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
  const results=await Promise.allSettled(players.slice(0,16).map(async url=>{
    const r=await ctx.request(url,headers,'AnimeSaturn')
    if(!r.ok){await r.body?.cancel();return {blocked:[401,403,451].includes(r.status),missing:r.status===404,unavailable:true}}
    const body=await bodyText(r,500000)
    return {streams:direct(body,url),links:frames(body,url)}
  }))
  const values=results.map(r=>r.value||{})
  return {streams:[...streams,...links.filter(x=>web(x)&&videoURL(x)),...values.flatMap(x=>x.streams||[])],
    links:[...links,...values.flatMap(x=>x.links||[])].filter(x=>browserPlayer(x)),
    blocked:values.some(x=>x.blocked),missing:values.some(x=>x.missing),
    unavailable:results.some(x=>x.status==='rejected'||x.value?.unavailable),
    externalPlayer:players.length>0}
}
