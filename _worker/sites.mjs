import {context} from './extractors.mjs'
import {metadata,plain} from './metadata.mjs'
import {discover} from './episodes.mjs'
import {collect,fail,bodyText,publicPage,web} from './catalog.mjs'

// Restrict server requests to channel roots and their public title paths.
const guard='https://guardoseries.autos'
const movieIndex=guard+'/guarda-film-streaming-ita/'
function guardMovie(u){
  return u.origin===guard&&/^\/(?!wp-|serie\/|film\/|serie-tv\/|feed\/|guarda-film-streaming-ita\/)[a-z0-9][a-z0-9-]{0,179}\/$/i.test(u.pathname)
}
export function channelRoot(value){
  const u=source(value)
  return u&&(guardMovie(u)?movieIndex:u.origin+'/')
}
const euros=new Set(['eurostream.buzz','eurostreamings.digital'])
const paths=new Map([
 ['cb01one.world',/^$/],
 ['cine-blog01.info',/^\/cb01-streaming\/\d+-[\w-]+\/?$/],
 ['il-geniodellostreaming.guru',/^\/film\/\d+-[\w-]+-streaming\/?$/],
 ['guardaplay.autos',/^\/movies\/[\w-]+\/?$/],
 ['streamingcommunityz.prof',/^\/it\/titles\/\d+-[\w-]+\/?$/],
 ['eurostreamings.digital',/^\/[\w-]+\/$/],
 ['guarda-serie.ovh',/^\/serie\/[\w-]+\/?$/],
 ['casa-cinema.fun',/^\/gratis\/\d+-[\w-]+\/?$/],
 ['filmsenzalimit.uno',/^\/guarda\/\d+-[\w-]+\/?$/],
 ['www.animeworld.ac',/^\/play\/[\w.-]+\.[\w-]+(?:\/[\w-]+)?\/?$/],
 ['www.animesaturn.net',/^\/anime\/[\w-]+\/?$/],
 ['altadefinizionex.ws',/^\/[\w-]+\/\d+-[\w-]+\.html$/],
 ['ad.altadefinizionex.bid',/^\/[\w-]+\/\d+-[\w-]+\.html$/],
 ['streaming-community.gift',/^\/titles\/\d+-[\w-]+$/],
 ['sc.streaming-community.report',/^\/titles\/\d+-[\w-]+$/],
 ['guardaseriex.fun',/^\/serie-tv\/\d+-[\w-]+$/],
 ['eurostream.buzz',/^\/[\w-]+\/$/],
 ['guardoseries.autos',/^\/(?:serie|film|serie-tv)\/[\w-]+\/?$/],
])
export function source(value){
  const href=web(value)
  if(!href)return
  const u=new URL(href)
  if(u.search)return
  if(u.hostname==='cb01one.life'&&u.pathname==='/')u.hostname='cb01one.world'
  if(u.hostname==='streamingcommunityz.gratis'&&u.pathname==='/')u.hostname='streamingcommunityz.prof'
  if(u.hostname==='altadefinizionex.pw')u.hostname='altadefinizionex.ws'
  if(u.hostname==='streaming-community.promo')u.hostname='streaming-community.gift'
  if(u.hostname==='eurostream.ing'&&u.pathname==='/')u.hostname='eurostream.buzz'
  if(['animeworld.ac','animesaturn.net'].includes(u.hostname))u.hostname='www.'+u.hostname
  const pattern=paths.get(u.hostname)
  if(pattern&&(u.pathname==='/'||pattern.test(u.pathname)||u.href===movieIndex||guardMovie(u)))return u
}
function attribute(tag,key){
  return tag.match(new RegExp('\\s'+key+'\\s*=\\s*["\']([^"\']+)["\']','i'))?.[1]
}
export function inspect(html,u){
  const titles=new Map()
  const moviesOnly=u.href===movieIndex
  if(u.pathname==='/'||moviesOnly){
    if(u.hostname==='guardaplay.autos'){
      for(const [block] of html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)){
        const title=plain(block.match(/<h2\b[^>]*class=["']entry-title["'][^>]*>([\s\S]{1,512}?)<\/h2>/i)?.[1],160)
        const src=attribute(block.match(/<img\b[^>]+>/i)?.[0]||'','src')
        for(const [a] of block.matchAll(/<a\b[^>]+>/gi)){
          try{
            const page=source(new URL(attribute(a,'href')||'/',u).href)
            if(!title||page?.origin!==u.origin||page.pathname==='/')continue
            const poster=src?web(new URL(src,u).href):''
            titles.set(page.href,{title,poster,page:page.href})
          }catch{}
        }
        if(titles.size>=120)break
      }
    }
    if(u.hostname==='streamingcommunityz.prof'){
      const json=html.match(/\sdata-page="([^"]+)"/i)?.[1]
      try{
        const {props}=JSON.parse(json.replaceAll('&quot;','"').replaceAll('&#039;',"'").replaceAll('&amp;','&'))
        for(const slider of props.sliders){
          for(const row of slider.titles||[]){
            const title=plain(row?.name,160)
            if(!title||!Number.isSafeInteger(row.id)||!/^[\w-]+$/.test(row.slug||'')||titles.size>=120)continue
            const page=u.origin+'/it/titles/'+row.id+'-'+row.slug
            const image=row.images?.find(x=>x.type==='poster'&&/^[\w-]+\.(?:webp|jpg|png)$/.test(x.filename))
            const poster=image?'https://cdn.streamingcommunityz.prof/images/'+image.filename:''
            titles.set(page,{title,page,poster,series:row.type==='tv'})
          }
        }
      }catch{ /* A plain HTML index can still supply links. */ }
    }
    for(const match of html.matchAll(/<a\s[^>]{1,4096}>/gi)){
      if(titles.size>=120)break
      const tag=match[0],href=attribute(tag,'href')
      if(!href)continue
      let page
      try{page=source(new URL(href,u).href)}catch{continue}
      if(page?.hostname==='www.animeworld.ac')page.pathname=page.pathname.split('/').slice(0,3).join('/')
      if(!page||page.origin!==u.origin||page.pathname==='/'||titles.has(page.href))continue
      // The movie index uses single slugs, just like category and menu links.
      if(u.origin===guard){
        if(moviesOnly){
          if(!guardMovie(page)||!attribute(tag,'oldtitle')||!attribute(tag,'class')?.split(/\s+/).includes('ml-mask'))continue
        }else if(!/^\/(?:serie|film|serie-tv)\//.test(page.pathname))continue
      }
      const content=html.slice(match.index+tag.length,match.index+tag.length+2400).split(/<\/a>/i)[0]
      const img=content.match(/<img\b[^>]+>/i)?.[0]||''
      const anime=u.hostname==='www.animeworld.ac'||u.hostname==='www.animesaturn.net'
      if(anime&&!img)continue
      let title=attribute(tag,'oldtitle')||attribute(tag,'data-title')||attribute(tag,'title')||attribute(img,'alt')||content.match(/class="cal-entry__name"[^>]*>([^<]+)/i)?.[1]
      if(!title&&(euros.has(u.hostname)||anime))continue
      if(anime)title=title.replace(/\s+Ep(?:isodio)?\.?\s*\d+(?:\.\d+)?\s*$/i,'')
      title ||= page.pathname.split('/').filter(Boolean).pop().replace(/^\d+-|\.html$/g,'').replace(/-streaming$/,'').replaceAll('-',' ')
      const series=anime||/class=["']tag-serie["']/i.test(content)
      let poster=''
      const src=attribute(img,'data-original')||attribute(img,'data-src')||attribute(img,'data-lazy-src')||attribute(img,'src')
      if(src)try{poster=web(new URL(src.replaceAll('&amp;','&'),page).href)}catch{}
      titles.set(page.href,{...(series?{series:true}:{}),poster,title:plain(title,160),page:page.href})
      if(titles.size===120)break
    }
  }
  let movies=[]
  try{
    movies=publicPage(html,u.href).movies.filter(m=>/\.(mp4|webm|m3u8|mpd|ogv|mov|m4v)(?:[?#]|$)/i.test(m.url))
  }catch{ /* A title index can lack direct media. */ }
  if(!titles.size&&!movies.length)return {issue:u.pathname==='/'||moviesOnly?'Nessuna scheda leggibile nella pagina del canale.':'Questa scheda non espone un video diretto compatibile.'}
  return {titles:[...titles.values()],movies}
}
// Match the exact public series title before resolving the same season and episode.
// An ordinal position is not portable across channel catalogues.
const slug=text=>text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export async function alternateSeries(title,episode,mode='',year='',ctx=context()){
  const term=title.replace(/\s*\(((?:19|20)\d\d)\)$/,(whole,y)=>String(year)===y?'':whole)
  const key=slug(term)
  if(!key||key.length>120||episode!==null&&!/^S\d+ E\d+$/.test(episode))return {}
  const primary=guard+'/serie/'+key+'/'
  const read=page=>readChannel(page,episode,0,key,mode,year,ctx)
  // The channel removes apostrophes from its permalinks and sometimes
  // publishes later seasons on a second card with the very same heading.
  const searchTerm=term.replace(/[’‘']/g,'')
  let first
  if(term===searchTerm){
    first=await read(primary)
    if(first.episode||first.episodes?.length||first.info||first.blocked||first.issue&&!first.issue.includes('404'))return first
  }
  const query=new URL(guard+'/')
  query.searchParams.set('s',searchTerm)
  const response=await ctx.request(query.href,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(3500),cf:{cacheTtlByStatus:{'200-299':3600}}}).catch(()=>null)
  let hits=[]
  if(response?.ok)hits=inspect(await bodyText(response,1500000),new URL(guard+'/')).titles||[]
  else await response?.body?.cancel()
  const matches=hits.filter(m=>m.page.startsWith(guard+'/serie/')&&slug(m.title)===key)
  if(matches.length>1){
    const base=guard+'/serie/'+slug(searchTerm)
    if(!matches.every(m=>m.page.startsWith(base)&&/^(?:-part\d+)?\/$/.test(m.page.slice(base.length))))return {matchStatus:'ambiguous'}
    matches.sort((a,b)=>a.page.length-b.page.length)
  }
  for(const {page} of matches.slice(0,3)){
    if(first&&page===primary)continue
    const result=await read(page)
    if(result.episode||result.episodes?.length||result.info||result.blocked)return result
    first??=result
  }
  return first||read(primary)
}
// Eurostream URLs may omit whole words. Use the channel's own search result
// plus an exact heading match, not a slug constructed from the title.
export async function euroSeries(title,episode,variant,year,ctx=context()){
  const key=slug(title)
  if(!key||key.length>120||episode!==null&&!/^S\d+ E\d+$/.test(episode))return {}
  const root=new URL('https://eurostream.buzz/')
  const search=new URL(root)
  search.searchParams.set('s',title)
  const response=await ctx.request(search.href,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(4500),cf:{cacheTtlByStatus:{'200-299':3600}}}).catch(()=>null)
  let hits=[]
  if(response?.ok)hits=inspect(await bodyText(response,1500000),root).titles||[]
  else await response?.body?.cancel()
  const matches=hits.filter(m=>slug(m.title)===key)
  if(matches.length>1)return {matchStatus:'ambiguous'}
  if(matches.length===1)return readChannel(matches[0].page,episode,variant,key,'',year,ctx)
  // Older permalinks omit articles and prepositions. A heading and year check
  // is mandatory before an episode from any such candidate can be considered.
  const path=key.split('-').filter(w=>!['the','an','a','about','of','in','on','to','and','for'].includes(w)).join('-')
  if(!path)return {}
  return readChannel(new URL('/'+path+'/',root).href,episode,variant,key,'',year,ctx)
}
export async function readChannel(value,index=undefined,variant=0,expected='',mode='',year='',ctx=context()){
  const u=source(value)
  if(!u)return {issue:'Indirizzo non supportato.'}
  const page=u.hostname==='guardoseries.autos'&&u.pathname==='/'?new URL('/serie/',u):u
  const request=url=>ctx.request(url,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000),cf:{cacheTtlByStatus:{'200-299':600}}})
  let response=await request(page.href)
  for(let i=0;i<2&&[301,302,303,307,308].includes(response.status);i++){
    const location=response.headers.get('location')
    const next=location&&source(new URL(location,page).href)
    if(next?.href===page.href)return {issue:'Reindirizzamento circolare del sito.'}
    if(!next||next.origin!==u.origin||next.pathname==='/')break
    response=await request(next.href)
    page.href=next.href
  }
  if(!response.ok)return {blocked:[401,403,451].includes(response.status),missing:response.status===404,issue:'Canale non disponibile (HTTP '+response.status+').'}
  const html=await bodyText(response,u.hostname==='www.animesaturn.net'?4000000:1500000)
  if(expected){
    const name=u.hostname==='eurostream.buzz'?html.match(/<h1\b[^>]*class=["']entry-title["'][^>]*>([\s\S]{1,2048}?)<\/h1>/i)?.[1]:
      html.match(/<title[^>]*>\s*([^|<]+)/i)?.[1]
    if(year){
      const found=metadata(html,u).year
      if(found&&String(year)!==found)return {}
    }
    if(slug(plain(name))!==expected)return {}
  }
  if(index!==undefined)return discover(html,u,index,variant,mode,ctx)
  const listing=inspect(html,u)
  if(euros.has(u.hostname)&&u.pathname==='/'&&listing.titles?.length){
    const cards=new Map(listing.titles.map(t=>[t.page,t]))
    let current=html
    for(let n=2;n<=5&&cards.size<120;n++){
      const path='/page/'+n+'/'
      if(!current.includes(path))break
      try{
        const res=await request(u.origin+path)
        if(!res.ok)break
        current=await bodyText(res,1500000)
        const before=cards.size
        for(const card of inspect(current,u).titles||[])cards.set(card.page,card)
        if(cards.size===before)break
      }catch{break}
    }
    listing.titles=[...cards.values()].slice(0,120)
  }
  return listing
}

export async function staffPreview(data){
  const text=(data.url||data.text)
  if(typeof text!=='string'||/^(?:#EXT|\[|\{)/i.test(text.trim()))return
  const lines=[...new Set(text.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]
  const sites=[],other=[]
  for(const line of lines){
    const u=source(line)
    if(u){
      sites.push(u.href)
      if(u.href===guard+'/')sites.push(movieIndex)
    }
    else if(!/^https:\/\/streamingcommunityz\.promo\/?$/i.test(line))other.push(line)
    else sites.push(null)
  }
  if(!sites.length&&(!lines.every(x=>web(x,true))||lines.every(x=>/\.(?:m3u8|mpd|mp4|webm|mov|m4v|mkv|json|m3u)(?:[?#]|$)/i.test(x))))return
  if(!sites.length&&lines.length===1&&new URL(lines[0]).pathname!=='/')return
  const urls=[...new Set(sites)]
  if(urls.length+other.length>24)fail('Massimo 24 canali per volta.')
  const channels=[],movies=[]
  let skipped=0
  for(let i=0;i<urls.length;i+=4){
    channels.push(...await Promise.all(urls.slice(i,i+4).map(async url=>{
      if(!url)return {host:'streamingcommunityz.promo',issue:'Escluso · dominio in vendita'}
      const host=new URL(url).hostname+(url===movieIndex?' · Film':'')
      try{return {host,url,...await readChannel(url)}}
      catch{return {host,url,issue:'Pagina non raggiungibile o reindirizzata.'}}
    })))
  }
  for(const channel of channels){
    movies.push(...channel.movies||[])
    if(channel.movies?.length)channel.directCount=channel.movies.length
    delete channel.movies
    if(channel.issue)skipped++
  }
  for(let i=0;i<other.length;i+=4){
    const results=await Promise.all(other.slice(i,i+4).map(async line=>{
      const url=web(line,true)
      const host=url?new URL(url).hostname:'Riga '+(lines.indexOf(line)+1)
      if(!url)return {host,issue:'Indirizzo HTTPS non valido.'}
      try{
        const list=await collect(url)
        return {host,list}
      }catch{return {host,issue:'Nessun catalogo o video diretto leggibile.'}}
    }))
    for(const {host,list,issue} of results){
      if(!list){channels.push({host,issue});skipped++;continue}
      movies.push(...list.movies)
      skipped+=list.skipped
      channels.push({host,directCount:list.movies.length})
    }
  }
  return {channels,movies,skipped}
}
