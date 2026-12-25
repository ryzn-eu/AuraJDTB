import {collect,fail,bodyText,publicPage,web} from './catalog.mjs'

// Restrict server requests to channel roots and their public title paths.
const paths=new Map([
 ['altadefinizionex.ws',/^\/[\w-]+\/\d+-[\w-]+\.html$/],
 ['streaming-community.gift',/^\/titles\/\d+-[\w-]+$/],
 ['guardaseriex.fun',/^\/serie-tv\/\d+-[\w-]+$/],
 ['eurostream.buzz',/^\/[\w-]+\/$/],
 ['guardoseries.autos',/^\/(?:serie|film|serie-tv)\/[\w-]+\/?$/],
])
export function source(value){
  const href=web(value)
  if(!href)return
  const u=new URL(href)
  if(u.search)return
  if(u.hostname==='altadefinizionex.pw')u.hostname='altadefinizionex.ws'
  if(u.hostname==='streaming-community.promo')u.hostname='streaming-community.gift'
  if(u.hostname==='eurostream.ing'&&u.pathname==='/')u.hostname='eurostream.buzz'
  const pattern=paths.get(u.hostname)
  if(pattern&&(u.pathname==='/'||pattern.test(u.pathname)))return u
}
function attribute(tag,key){
  return tag.match(new RegExp('\\s'+key+'\\s*=\\s*["\']([^"\']+)["\']','i'))?.[1]
}
export function inspect(html,u){
  const titles=new Map()
  if(u.pathname==='/'){
    for(const [tag] of html.matchAll(/<a\s[^>]{1,4096}>/gi)){
      const href=attribute(tag,'href')
      if(!href)continue
      let page
      try{page=source(new URL(href,u).href)}catch{continue}
      if(!page||page.origin!==u.origin||page.pathname==='/'||titles.has(page.href))continue
      let title=attribute(tag,'oldtitle')||attribute(tag,'data-title')||attribute(tag,'title')
      if(!title&&u.hostname==='eurostream.buzz')continue
      title ||= page.pathname.split('/').filter(Boolean).pop().replace(/^\d+-|\.html$/g,'').replace(/-streaming$/,'').replaceAll('-',' ')
      titles.set(page.href,{title:title.slice(0,160).replaceAll('&amp;','&'),page:page.href})
      if(titles.size===120)break
    }
  }
  let movies=[]
  try{
    movies=publicPage(html,u.href).movies.filter(m=>/\.(mp4|webm|m3u8|ogv|mov|m4v)(?:[?#]|$)/i.test(m.url))
  }catch{ /* A title index can lack direct media. */ }
  if(!titles.size&&!movies.length)return {issue:u.pathname==='/'?'Nessuna scheda leggibile nella pagina del canale.':'Questa scheda non espone un video diretto compatibile.'}
  return {titles:[...titles.values()],movies}
}
export async function readChannel(value){
  const u=source(value)
  if(!u)return {issue:'Indirizzo non supportato.'}
  const page=u.hostname==='guardoseries.autos'&&u.pathname==='/'?new URL('/serie/',u):u
  const request=url=>fetch(url,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  let response=await request(page.href)
  for(let i=0;i<2&&[301,302,303,307,308].includes(response.status);i++){
    const location=response.headers.get('location')
    const next=location&&source(new URL(location,page).href)
    if(!next||next.origin!==u.origin||next.pathname==='/')break
    response=await request(next.href)
    page.href=next.href
  }
  if(!response.ok)return {issue:'Canale non disponibile (HTTP '+response.status+').'}
  return inspect(await bodyText(response,1500000),u)
}

export async function staffPreview(data){
  const text=(data.url||data.text)
  if(typeof text!=='string'||/^(?:#EXT|\[|\{)/i.test(text.trim()))return
  const lines=[...new Set(text.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]
  const sites=[],other=[]
  for(const line of lines){
    const u=source(line)
    if(u)sites.push(u.href)
    else if(!/^https:\/\/streamingcommunityz\.promo\/?$/i.test(line))other.push(line)
    else sites.push(null)
  }
  if(!sites.length)return
  const urls=[...new Set(sites)]
  if(urls.length>24)fail('Massimo 24 canali per volta.')
  const channels=[],movies=[]
  let skipped=0
  for(let i=0;i<urls.length;i+=4){
    channels.push(...await Promise.all(urls.slice(i,i+4).map(async url=>{
      if(!url)return {host:'streamingcommunityz.promo',issue:'Escluso · dominio in vendita'}
      const host=new URL(url).hostname
      try{return {host,url,...await readChannel(url)}}
      catch{return {host,url,issue:'Pagina non raggiungibile o reindirizzata.'}}
    })))
  }
  for(const channel of channels){
    movies.push(...channel.movies||[])
    delete channel.movies
    if(channel.issue)skipped++
  }
  if(other.length){
    try{
      const list=await collect(other.join('\n'))
      movies.push(...list.movies)
      skipped+=list.skipped
    }catch(e){channels.push({host:'Altre fonti',issue:e.message});skipped+=other.length}
  }
  return {channels,movies,skipped}
}
