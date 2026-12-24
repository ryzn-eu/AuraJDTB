import {bodyText,publicPage,web} from './catalog.mjs'

// Restrict server requests to channel roots and their public title paths.
const paths=new Map([
 ['altadefinizionex.pw',/^\/[\w-]+\/\d+-[\w-]+\.html$/],
 ['streaming-community.promo',/^\/titles\/\d+-[\w-]+$/],
 ['guardaseriex.fun',/^\/serie-tv\/\d+-[\w-]+$/],
 ['eurostream.buzz',/^\/[\w-]+\/$/],
 ['guardoseries.autos',/^\/(?:serie|film|serie-tv)\/[\w-]+\/?$/],
])
export function source(value){
  const href=web(value)
  if(!href)return
  const u=new URL(href)
  if(u.search)return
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
  const response=await fetch(page.href,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  if(!response.ok)return {issue:'Canale non disponibile (HTTP '+response.status+').'}
  return inspect(await bodyText(response,1500000),u)
}
