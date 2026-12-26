import {bodyText} from './catalog.mjs'
import {attr} from './metadata.mjs'
import {pool} from '../stream-engine.mjs'

// A movie lists its own numbered player choices. Never follow a different post,
// a generic home page, arbitrary query parameters, or a redirect out of the site.
export function options(html,page,frames){
 const u=new URL(page)
 if(u.origin!=='https://guardaplay.autos'||!/^\/movies\/(?:[\w-]|%[89A-Fa-f][\da-fA-F]){1,320}\/?$/.test(u.pathname))return []
 const body=html.match(/<body\b[^>]{0,4096}>/i)?.[0]
 const id=attr(body,'class').match(/(?:^|\s)postid-(\d{1,12})(?:\s|$)/)?.[1]
 if(!id)return []
 return frames(html,page).filter(link=>{
   if(!link)return false
   const player=new URL(link)
   const params=player.searchParams
   return player.origin===u.origin&&!player.username&&!player.password&&!player.hash&&player.pathname==='/'&&
     [...params].length===3&&params.get('trid')===id&&params.get('trtype')==='1'&&/^\d{1,2}$/.test(params.get('trembed'))
 })
}
export async function guardaPlay({html,page,direct,frames},ctx){
 const targets=options(html,page,frames)
 const results=await pool(targets,3,async url=>{
   const res=await ctx.request(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'manual'},'GuardaPlay')
   if(!res.ok){
     await res.body?.cancel()
     return {blocked:[401,403,451].includes(res.status),missing:res.status===404,unavailable:true}
   }
   const markup=await bodyText(res,250000)
   return {streams:direct(markup,url),links:frames(markup,url)}
 },ctx.signal)
 const rows=results.map(r=>r.value||{unavailable:true})
 return {streams:rows.flatMap(r=>r.streams||[]),links:rows.flatMap(r=>r.links||[]),
   blocked:rows.some(r=>r.blocked),missing:rows.some(r=>r.missing),unavailable:rows.some(r=>r.unavailable)}
}
