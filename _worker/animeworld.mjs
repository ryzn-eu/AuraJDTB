import {web,bodyText} from './catalog.mjs'
import {videoURL} from '../players.mjs'
const headers={redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'}
const unique=items=>[...new Set(items)]
// The public episode API used by AnimeWorld-API identifies the episode
// by the last part of the selected link. Ignore unrelated player URLs.
export async function animeWorld({choice},ctx){
  const responses=await Promise.allSettled([choice.url,...choice.others||[]].map(async link=>{
    const id=new URL(link).pathname.split('/')[3]
    if(!/^[a-zA-Z0-9_-]{1,64}$/.test(id))return {}
    const endpoint='https://www.animeworld.ac/api/episode/info?id='+id+'&alt=0'
    const res=await ctx.request(endpoint,{...headers,signal:AbortSignal.timeout(6000)},'AnimeWorld')
    if(!res.ok){
      await res.body?.cancel()
      return {blocked:[401,403,451].includes(res.status),missing:res.status===404,unavailable:res.status>=500||res.status===429}
    }
    const data=JSON.parse(await bodyText(res,64000))
    if(data.name!==id)return {}
    const url=web(data.grabber)
    return url&&videoURL(url)&&!/(trailer|preview|teaser|preroll)/i.test(url)?{url}:{}
  }))
  return {streams:unique(responses.flatMap(x=>x.value?.url||[])),blocked:responses.some(x=>x.value?.blocked),
    missing:responses.some(x=>x.value?.missing),unavailable:responses.some(x=>x.status==='rejected'||x.value?.unavailable)}
}
