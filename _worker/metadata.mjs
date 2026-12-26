import {web,label} from './catalog.mjs'

const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',hellip:'…',egrave:'è',eacute:'é',agrave:'à',igrave:'ì',ograve:'ò',ugrave:'ù'}
export function plain(raw,max=140){
  return label(String(raw||'').replace(/<[^>]*>/g,' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(m,x)=>{
    if(!x.startsWith('#'))return entities[x.toLowerCase()]??m
    const code=Number(x.slice(1).replace(/^x/i,'0x'))
    return code>0&&code<=0x10ffff?String.fromCodePoint(code):''
  }).replace(/\s+,/g,','),max)
}
export function attr(tag,key){
  return tag?.match(new RegExp('\\s'+key+'\\s*=\\s*["\x27]([^"\x27]+)["\x27]','i'))?.[1]||''
}
export function picture(value,base){
  if(!value)return ''
  try{return web(new URL(plain(value,2048),base).href)}catch{return ''}
}
export function metadata(html,u){
  const tags=new Map(),fields=new Map()
  for(const [tag] of html.matchAll(/<meta\b[^>]{1,4096}>/gi)){
    tags.set((attr(tag,'property')||attr(tag,'name')).toLowerCase(),attr(tag,'content'))
  }
  const main=html.split(/class="mvic-info"/i)[1]?.slice(0,16000).split(/<style|bar-player|les-content/i)[0]||''
  for(const [,name,value] of main.matchAll(/<strong[^>]*>([^<:]+):\s*<\/strong>([\s\S]{1,6000}?)<\/p>/gi)){
    fields.set(plain(name).toLowerCase(),plain(value,500))
  }
  const section=html.includes('class="mvic-desc"')?html.split('class="mvic-desc"')[1].split(/class="(?:simplesocial|mvic-info)/)[0]:html
  const desc=section.match(/<p\b[^>]*class=["']f-desc["'][^>]*>([\s\S]{1,3000}?)<\/p>/i)?.[1]
  const thumb=html.match(/class=["']thumb mvic-thumb[^>]*>\s*(<img\b[^>]+>)/i)?.[1]
  const wide=html.match(/<img\b[^>]{0,800}class=["']aligncenter["'][^>]*>/i)?.[0]
  const intro=plain(html.match(/<p\b[^>]*>[^<]{0,300}(?:Serie TV|film di genere)[^<]{0,800}/i)?.[0],1200)
  const genre=fields.get('genere')||intro.match(/di genere ([^,.]{2,52})(?:,|\s+(?:iniziat|del\b|andat))/i)?.[1]||''
  const calendar=u.hostname==='guardaplay.autos'&&html.match(/<span class="year fa-calendar[^"]*">((?:19|20)\d\d)<\/span>/i)?.[1]
  const year=(calendar||fields.get('pubblicazione')||fields.get('anno')||tags.get('video:release_date')||intro.match(/(?:nel|del|dal) ((?:19|20)\d\d)/i)?.[1]||'').match(/(?:19|20)\d\d/)?.[0]
  const rating=Number(fields.get('tmdb'))
  const description=plain(desc||tags.get('og:description')||tags.get('description'),1100)
    .replace(/^.{0,200}?\bstreaming\b[^.]{0,135}\.\s*/i,'')
    .replace(/^.{0,150}?(?:cb01 serie in streaming|Altadefinizione)\.\s*/i,'')
    .replace(/^(?:Guarda(?:re)?\s+|Stato:|.*\b(?:streaming|altadefinizione|cb01)\b).*/i,'')
  const info={
    description,year,poster:picture(attr(thumb,'data-src')||attr(thumb,'src')||tags.get('og:image')||tags.get('twitter:image'),u),
    backdrop:picture(attr(wide,'src'),u),director:fields.get('direttore'),cast:fields.get('attori'),
    network:fields.get('reti')||intro.match(/trasmessa da ([^.]{1,65})\./i)?.[1],
    episodeTitle:fields.get('titolo'),date:fields.get('data aerea'),duration:fields.get('durata'),
    genres:genre.split(/\s*[,/]\s*/).filter(Boolean).map(g=>g==='Dramma'?'Drammatico':g[0].toUpperCase()+g.slice(1)).slice(0,6),
    score:rating>0&&rating<=10?Math.round(rating*10)/10:null
  }
  return Object.fromEntries(Object.entries(info).filter(([,v])=>v&&v.length!==0))
}
export function combine(primary={},secondary={}){
  const genres=[...new Set([...(primary.genres||[]),...(secondary.genres||[])])]
  return {...secondary,...primary,...(genres.length?{genres}:{})}
}
