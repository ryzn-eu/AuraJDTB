import {plain} from './metadata.mjs'
import {bodyText} from './catalog.mjs'

export const LIST='https://www.rakuten.tv/it/lists/free-film-gratis'
export const scope=['rakuten_tv','free-film-gratis','IT']
const home='https://www.rakuten.tv/it/'
export function links(slug){
 if(typeof slug!=='string'||!/^[a-z0-9][a-z0-9_-]{0,179}$/.test(slug))throw Error('invalid-id')
 return {official_url:home+'movies/'+slug,official_playback_url:home+'player/movies/stream/'+slug}
}
const names=items=>Array.isArray(items)?[...new Set(items.slice(0,40).map(x=>plain(typeof x==='string'?x:x?.name,90)).filter(Boolean))]:[]
const image=value=>typeof value==='string'&&value.length<1500&&
 /^https:\/\/(?:images-[0-9]+\.rakuten\.tv\/storage|image\.tmdb\.org\/t\/p|images\.metahub\.space\/(?:poster|background|logo))\/[\w./-]+$/.test(value)&&!value.includes('..')?value:''
export function normalizeMovie(m){
 const title=plain(m.title,160)
 if(!title||!/^\d{4}$/.test(String(m.year))||+m.year<1880||+m.year>new Date().getUTCFullYear()+1)throw Error('metadata')
 const date=String(m.releaseDate||'').slice(0,10)
 const movie={title,year:String(m.year),originalTitle:plain(m.originalTitle,160),aliases:names(m.aliases),
   tmdbId:Number.isSafeInteger(+m.tmdbId)&&+m.tmdbId>0?+m.tmdbId:null,
   imdbId:/^tt\d{6,12}$/.test(m.imdbId)?m.imdbId:null,
   releaseDate:/^\d{4}-\d{2}-\d{2}$/.test(date)?date:'',
   duration:plain(m.duration,30),director:plain(m.director,240),cast:plain(m.cast,600),
   genres:names(m.genres),countries:names(m.countries),production:plain(m.production,180),
   description:plain(m.description,2500),shortDescription:plain(m.shortDescription,550),
   poster:image(m.poster),landscape:image(m.landscape),backdrop:image(m.backdrop),movieLogo:image(m.movieLogo),
   age:plain(m.age,50),audio:names(m.audio),subtitles:names(m.subtitles),quality:names(m.quality),
   providerRating:Number(m.providerRating)>0&&Number(m.providerRating)<=10?Number(m.providerRating):null,
   ratingSite:plain(m.ratingSite,40)}
 return Object.fromEntries(Object.entries(movie).filter(([,v])=>v&&v.length!==0))
}

// A partner binding supplies *only* full film offers on this list. No public HTML,
// recommendations, arbitrary next links, streams, session tokens or licence data.
const avod=o=>o?.kind==='avod'&&o.is_recurring===false
export function offer(row,now){
 if(row?.type!=='movies'||row.trailer||row.preview||row.country!=='IT')throw Error('wrong-market-or-type')
 links(row.id)
 const details=row.details||row
 if(details.id!==row.id||details.type!=='movies'||!Array.isArray(row.labels?.purchase_types)||
   !Array.isArray(details.order_options))throw Error('incomplete-offer')
 const free=details.order_options.filter(o=>avod(o.purchase_type)&&o.price_without_currency===0)
 if(!row.labels.purchase_types.some(avod)||!free.length)return null
 const expires=row.expires_at==null?null:Date.parse(row.expires_at)
 if(expires!==null&&!Number.isFinite(expires))throw Error('invalid-expiry')
 if(expires&&expires<=now)return null
 const m={...row,...details}
 const art=m.images||{}, streams=m.view_options?.private?.streams||[]
 const languages=k=>streams.flatMap(s=>s[k]||[])
 const imdb=m.scores?.find(s=>s.site?.name==='IMDb')
 const rating=imdb||m.highlighted_score
 return {id:m.id,expires,movie:normalizeMovie({
   ...m,tmdbId:m.tmdb_id,imdbId:m.imdb_id||imdb?.href?.match(/^https:\/\/www\.imdb\.com\/title\/(tt\d+)\/?$/)?.[1],
   originalTitle:m.original_title,aliases:m.alternative_titles,releaseDate:m.release_date,
   description:m.plot||m.short_plot,shortDescription:m.short_plot,
   duration:m.duration>0?m.duration+' min':'',director:names(m.directors).join(', '),cast:names(m.actors).join(', '),
   poster:art.standard_artwork||art.artwork,landscape:art.landscape_cover_art,backdrop:art.snapshot,
   movieLogo:art.title_treatment,age:m.classification?.name,production:names(m.production_companies).join(', '),
   audio:languages('audio_languages'),subtitles:[...languages('subtitle_languages'),...languages('cc_subtitle_languages')],
   quality:free.map(o=>o.video_quality),providerRating:rating?.score,ratingSite:rating?.site?.name
 })}
}

async function readPage(feed,page,snapshot){
 for(let attempt=0;attempt<3;attempt++){
   let response
   try{
     response=await feed.fetch(LIST,{headers:{'X-Aura-Market':'IT','X-Aura-Page':String(page),
       ...(snapshot?{'X-Aura-Snapshot':snapshot}:{})},redirect:'error',signal:AbortSignal.timeout(12000)})
     if(response.ok)return JSON.parse(await bodyText(response,2000000))
     await response.body?.cancel()
     if(response.status===429||response.status<500)throw Error('provider-http')
   }catch(e){
     if(e.message==='provider-http'||e instanceof SyntaxError||e.name==='Invalid')throw e
   }
   if(attempt<2)await new Promise(ok=>setTimeout(ok,400*2**attempt))
 }
 throw Error('provider-offline')
}

export async function readList(feed,now){
 const ids=new Set(),entries=[]
 let snapshot,count,pages=1,perPage
 for(let page=1;page<=pages;page++){
   const packet=await readPage(feed,page,snapshot)
   const list=packet.data,contents=list?.contents,p=contents?.meta?.pagination
   const age=now-Date.parse(packet.verified_at)
   if(packet.list_url!==LIST||packet.country!=='IT'||!Number.isFinite(age)||age < -300000||age>86400000||
      !/^[\w.-]{1,100}$/.test(packet.snapshot_id||'')||packet.snapshot_id==='manual'||
      list?.type!=='lists'||!['free-film-gratis','free-all-movies'].includes(list.id)||
      list.category!=='avod'||list.content_type!=='Movie'||list.is_recommendation!==false||
      !Array.isArray(contents?.data)||!p||p.page!==page)throw Error('wrong-list')
   if(page===1){
     snapshot=packet.snapshot_id;count=p.count;pages=p.total_pages;perPage=p.per_page
     if(![count,pages,perPage].every(n=>Number.isSafeInteger(n)&&n>0)||count>5000||pages>100||
        pages!==Math.ceil(count/perPage))throw Error('pagination')
   }
   if(packet.snapshot_id!==snapshot||p.count!==count||p.total_pages!==pages||p.per_page!==perPage||
      p.offset!==(page-1)*perPage||contents.data.length!==Math.min(perPage,count-p.offset))throw Error('partial-list')
   for(const row of contents.data){
     if(ids.has(row.id))throw Error('duplicate-page')
     ids.add(row.id)
     const entry=offer(row,now)
     if(entry)entries.push(entry)
   }
 }
 if(!entries.length||ids.size!==count)throw Error('empty-list')
 return {snapshot,entries}
}
