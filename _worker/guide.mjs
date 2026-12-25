import stations from '../stations.json' with {type:'json'}
const normalize=s=>s.toLowerCase().replace(/\.it$/,'').replace(/\.hd(\.\.\d+)?$/,'').replace(/[^a-z0-9]/g,'')
const names=new Map(stations.map(s=>[normalize(s.title),s.title]))
for(const [id,title] of Object.entries({'20':'20 Mediaset','27twentyseven':'TwentySeven',giallotv:'Giallo',deejaytv:'Radio Deejay',radioitaliatv:'Radio Italia',r101tv:'R101'}))names.set(id,title)
const decode=s=>s.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&apos;',"'").replaceAll('&#39;',"'")
function time(value){
 return Date.parse(value.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ([+-]\d\d)(\d\d)$/,'$1-$2-$3T$4:$5:$6$7:$8'))
}
export async function schedule(stream,now){
 const reader=stream.pipeThrough(new TextDecoderStream()).getReader()
 const rows={}
 let pending='',size=0
 const today=new Date(now).toISOString().slice(0,10).replaceAll('-','')
 while(true){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.length
   if(size>35000000||pending.length>2000000){await reader.cancel();break}
   const chunks=(pending+value).split('</programme>')
   pending=chunks.pop()
   for(const chunk of chunks){
     const start=chunk.lastIndexOf('<programme ')
     if(start<0)continue
     const item=chunk.slice(start)
     const head=item.slice(0,200)
     const stop=head.match(/stop="([^"]+)"/)?.[1]
     if(!stop||stop.slice(0,8)<today)continue
     const channel=names.get(normalize(head.match(/channel="([^"]+)"/)?.[1]||''))
     if(!channel)continue
     const end=time(stop),begin=time(head.match(/start="([^"]+)"/)?.[1]||'')
     if(!(end>now&&begin<now+7200000))continue
     const title=item.match(/<title[^>]*>([^<]+)<\/title>/)?.[1]
     if(!title)continue
     const image=decode(item.match(/<icon src="(https:\/\/[^"]+)"/)?.[1]||'')
     const slots=rows[channel]??=[]
     if(slots.length<32)slots.push({title:decode(title),image,begin,end})
   }
 }
 return rows
}
export async function guide(req,ctx,cors){
 const cache=caches.default,key=new Request(new URL('/guide?edition=2',req.url))
 const hit=await cache.match(key)
 if(hit)return hit
 const r=await fetch('https://epgshare01.online/epgshare01/epg_ripper_IT1.xml.gz',{signal:AbortSignal.timeout(15000)})
 if(!r.ok||!r.body)throw Error('Guida non disponibile')
 const rows=await schedule(r.body.pipeThrough(new DecompressionStream('gzip')),Date.now())
 await radioArt(rows,Date.now())
 const res=Response.json(rows,{headers:{...cors,'Cache-Control':'public, max-age=1800'}})
 if(Object.keys(rows).length)ctx.waitUntil(cache.put(key,res.clone()))
 return res
}

// Match public programme artwork to the current broadcast, never to the station alone.
const radioSites={'Radio Deejay':'www.deejay.it','RTL 102.5':'www.rtl.it',Radiofreccia:'www.radiofreccia.it','Virgin Radio':'www.virginradio.it',R101:'www.r101.it','Radio 105':'www.105.net'}
const slug=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
async function radioArt(rows,now){
 await Promise.allSettled(Object.entries(radioSites).map(async([name,host])=>{
   const live=rows[name]?.find(r=>r.begin<=now&&now<r.end)
   if(!live)return
   const title=slug(live.title.replace(/\s+'\d{2}$/,''))
   if(!title||title.length>90)return
   const rtl=name==='RTL 102.5'||name==='Radiofreccia'
   const r=await fetch('https://'+host+(rtl?'/':'/programmi/'+title+'/'),{redirect:'error',signal:AbortSignal.timeout(3500),cf:{cacheTtl:3600}})
   if(!r.ok)return
   const html=await r.text()
   if(rtl){
     const urls=html.replaceAll('\\u002F','/').match(/https:\/\/cloud\.rtl\.it\/[^" ]{1,40}\/program\/400x400\/[^" ]{1,180}/g)||[]
     const match=urls.find(url=>url.includes('/'+title+'-square-'))
     if(match)live.image=match
   }else{
     const label=html.match(/<title>([^<]+)<\/title>/i)?.[1]?.split(/ \|| - /)[0]
     const image=html.match(/<meta[^>]*property="og:image"[^>]*content="(https:\/\/[^"]+)"/i)?.[1]
     if(image&&label&&slug(label)===title)live.image=decode(image)
   }
 }))
}
