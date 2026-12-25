import defaults from '../stations.json' with {type:'json'}
const feeds=[
 'https://iptv-org.github.io/iptv/countries/it.m3u',
 'https://de1.api.radio-browser.info/json/stations/search?countrycode=IT&limit=100&order=clickcount&reverse=true&hidebroken=true'
]
const key=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
export function refreshRows(tv,radio){
 const candidates=new Map()
 for(const entry of tv.split('#EXTINF:').slice(1)){
   const id=entry.match(/tvg-id="([^.]+)\.it@/)?.[1]
   const url=entry.split(/\r?\n/).find(x=>x.startsWith('https://'))
   if(id&&url)candidates.set('tv'+key(id),url)
 }
 for(const r of radio)if(typeof r.name==='string')candidates.set('radio'+key(r.name),r.url_resolved)
 return defaults.map(row=>{
   const value=candidates.get(row.kind+key(row.title))
   if(!value||value===row.url)return row
   try{
     const next=new URL(value),old=new URL(row.url)
     if(next.origin!==old.origin||next.search||next.hash||next.username||next.password||next.pathname.length>220)return row
     if(row.kind==='tv'&&(!next.pathname.endsWith('.m3u8')||!next.pathname.includes(old.pathname.split('/').at(-3))))return row
     return {...row,url:next.href}
   }catch{return row}
 })
}
export async function stations(req,ctx,cors){
 const cache=caches.default,request=new Request(new URL('/stations',req.url))
 const hit=await cache.match(request)
 if(hit)return hit
 const [tv,radio]=await Promise.all(feeds.map(async(url,i)=>{
   try{
     const r=await fetch(url,{signal:AbortSignal.timeout(4500),cf:{cacheTtl:21600}})
     if(r.ok)return i?await r.json():await r.text()
   }catch{}
 }))
 const rows=refreshRows(tv||'',Array.isArray(radio)?radio:[])
 const res=Response.json(rows,{headers:{...cors,'Cache-Control':'public, max-age='+ (tv&&radio?21600:900)}})
 ctx.waitUntil(cache.put(request,res.clone()))
 return res
}
