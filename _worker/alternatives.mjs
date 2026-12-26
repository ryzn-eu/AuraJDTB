import index from './player-index.json' with {type:'json'}
import {bodyText} from './catalog.mjs'
import {attr,plain} from './metadata.mjs'
import {episodes} from './episodes.mjs'
import {alternateSeries,readChannel,source} from './sites.mjs'
import {titleKey} from '../stream-engine.mjs'
import {browserPlayer,embeddedFilm,matchedVix} from '../players.mjs'

// A fallback starts with a published title and a key actually listed by its
// source. All searches are fixed-origin and all matches are checked again.
const series='https://guardaseriex.fun',movies='https://filmsenzalimit.uno',anime='https://www.animeworld.ac'
const clean=s=>titleKey(plain(s,180))
const heading=html=>plain(html.match(/<h1\b[^>]*>([\s\S]{1,2048}?)<\/h1>/i)?.[1],180)
const term=(title,year)=>title.replace(/\s*\(((?:19|20)\d\d)\)$/,(whole,y)=>String(year)===y?'':whole).replace(/[’‘]/g,"'")
async function read(url,name,ctx){
 const response=await ctx.request(url,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
   signal:AbortSignal.timeout(4200),cf:{cacheTtlByStatus:{'200':600}}},name)
 if(!response.ok){await response.body?.cancel();return ''}
 return bodyText(response,1500000)
}
async function findPage(origin,title,ctx){
 if(!title||title.length>160)return
 const aw=origin===anime
 const query=new URL(aw?'/search':'/cerca',origin)
 query.searchParams.set(aw?'keyword':'q',title)
 const html=await read(query.href,'catalog-search',ctx)
 const matches=new Set()
 for(const [block,tag] of html.matchAll(/(<a\b[^>]{1,2048}>)(?:[^<]{0,512})/gi)){
   const href=attr(tag,'href')
   if(!href.startsWith('/')||href.startsWith('//'))continue
   const label=aw?block.slice(tag.length):attr(tag,'title')
   if(clean(label)!==clean(title))continue
   const page=source(origin+href)
   if(page?.origin!==origin||page.pathname==='/'||page.href!==origin+href)continue
   matches.add(page.href)
 }
 if(matches.size===1)return [...matches][0]
}

// The alternate is declared in the site's player props. Never run its scripts,
// use a trailer, infer a TMDb ID, or assume the listed seasons are contiguous.
export function listedPlayer(html,page,episode,save){
 const u=new URL(page)
 const id=u.pathname.split('/')[2]?.match(/^(\d+)-/)?.[1]
 if(!id)return ''
 const props=html.replaceAll('\\"','"')
 if(!episode&&u.origin===movies){
   const film=props.match(/"alt":\{"film":"(https:\/\/vixsrc\.to\/movie\/\d+)\??(?:lang=it)?"\}/)?.[1]
   return film==='https://vixsrc.to/movie/'+id?film:''
 }
 if(u.origin!==series)return ''
 const match=props.match(/"alt":(\{"base":"https:\/\/vixsrc\.to\/tv\/\d+","stagioni":\[[\d,\[\] ]{1,32000}\],"s":\d+,"e":\d+\})/)
 if(!match)return ''
 try{
   const {base,stagioni,s,e}=JSON.parse(match[1])
   if(base!=='https://vixsrc.to/tv/'+id||episode!=='S'+s+' E'+e||
     !stagioni.some(([season,keys])=>season===s&&keys.includes(e)))return ''
   const player=matchedVix(base+'/'+s+'/'+e,episode)
   if(player)save?.({id:Number(id),seasons:stagioni})
   return player
 }catch{return ''}
}

export async function seriesPlayer(film,key,ctx,save){
 const title=term(film.title,film.year).replace(/\s+\(Serie TV\)$/i,'')
 const page=await findPage(series,title,ctx)
 if(!page)return ''
 const html=await read(page,'GuardaSerieX',ctx)
 const year=html.match(/<title>[^<]{1,250}\(((?:19|20)\d\d)\) - Guardaserie<\/title>/i)?.[1]
 if(clean(heading(html))!==clean(title)||film.year&&year!==String(film.year))return ''
 const row=episodes(html,new URL(page)).find(([label])=>label===key)
 if(!row)return ''
 return listedPlayer(await read(row[1].url,'GuardaSerieX',ctx),page,key,save)
}

export async function filmPlayer(film,info,ctx){
 const year=String(film.year||info?.year||'')
 if(!/^\d{4}$/.test(year))return ''
 const title=term(film.title,year)
 const page=await findPage(movies,title,ctx)
 if(!page)return ''
 const html=await read(page,'FilmSenzaLimiti',ctx)
 const name=heading(html.replaceAll('<!-- -->',''))
 if(clean(name)!==clean(title+' '+year))return ''
 return listedPlayer(html,page,'')
}

async function animeBackup(film,key,ctx){
 // Preserve the dub marker and season number. Never substitute another edition.
 const page=await findPage(anime,film.title,ctx)
 if(!page)return
 const result=await readChannel(page,key,'auto','','',film.year,ctx)
 if(result.episode===key&&result.streams?.length)return result
}

// Snapshot of publicly listed title IDs and episode numbers. A new playId,
// a remake or a missing episode invalidates the match. No media URLs,
// signatures or player session data are cached.
export function indexedPlayer(film,key,info={}){
 const row=index[titleKey(film.title)]
 if(!row||row.playId!==film.playId||!Number.isSafeInteger(row.id))return ''
 const year=String(film.year||info.year||'')
 if(row.year&&year&&row.year!==year)return ''
 if(!key)return row.seasons?'':matchedVix('https://vixsrc.to/movie/'+row.id)
 const m=key.match(/^S(\d+) E(\d+)$/)
 if(!m||!row.seasons?.some(([s,episodes])=>s===Number(m[1])&&episodes.includes(Number(m[2]))))return ''
 return matchedVix('https://vixsrc.to/tv/'+row.id+'/'+m[1]+'/'+m[2],key)
}

export async function expandPlayback(film,data,key,ctx){
 if(data.streams?.length||ctx.filter!=='all'||!film.page)return data
 const links=data.embeds||[]
 const safe=fn=>fn().catch(()=>null)
 if(key&&data.episode===key&&(data.provider==='www.animesaturn.net'||data.anime&&key.startsWith('S1 '))){
   const found=await safe(()=>animeBackup(film,key,ctx))
   if(found)return {...data,streams:found.streams,extractor:'AnimeWorld',playbackProvider:'www.animeworld.ac'}
 }
 if(key&&data.episode===key&&['eurostreamings.digital','eurostream.buzz'].includes(data.provider)){
   const [other,player]=await Promise.all([
     safe(()=>alternateSeries(film.title,key,'',film.year,ctx)),indexedPlayer(film,key)||safe(()=>seriesPlayer(film,key,ctx))
   ])
   const exact=other?.episode===key?other:null
   const extras=(exact?.embeds||[]).filter(url=>embeddedFilm(url)||matchedVix(url,key))
   const streams=exact?.streams||[]
   if(streams.length||extras.length||player)return {...data,streams,
     embeds:[...new Set([...extras,player,...links].filter(Boolean))].slice(0,12),
     playbackProvider:streams.length||extras.some(embeddedFilm)?'guardoseries.autos':player?'guardaseriex.fun':'guardoseries.autos'}
 }
 if(!key&&!data.episode&&data.provider==='guardaplay.autos'&&!links.some(url=>embeddedFilm(url)||matchedVix(url,''))){
   const player=indexedPlayer(film,'',data.info)||await safe(()=>filmPlayer(film,data.info,ctx))
   if(browserPlayer(player))return {...data,embeds:[player,...links],playbackProvider:'filmsenzalimit.uno'}
 }
 return data
}
