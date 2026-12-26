import {plain} from './metadata.mjs'
import {bodyText} from './catalog.mjs'

const day=86400000
const valid=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,179}$/.test(id)
const avod=t=>t?.kind==='avod'&&t.is_recurring===false
const image=s=>typeof s==='string'&&s.length<1000&&/^https:\/\/images-\d+\.rakuten\.tv\/storage\/[\w./-]+$/.test(s)&&!s.includes('..')?s:''
const available=m=>m?.type==='movies'&&valid(m.id)&&!m.trailer&&!m.preview&&
 m.labels?.purchase_types?.some(avod)&&m.classification?.adult!==true

export function offerOK(m,details){
 return available(m)&&details?.id===m.id&&details.type==='movies'&&!details.preview&&!details.trailer&&
   details.order_options?.some(o=>avod(o.purchase_type)&&o.price_without_currency===0)===true
}

export function publicCard(m){
 if(!available(m))return
 const {id,numerical_id:num,year,duration}=m
 const poster=image(m.images?.standard_artwork)||image(m.images?.artwork)
 const title=plain(m.title,160)
 if(!Number.isSafeInteger(num)||num<=0||!title||!poster||!/^\d{4}$/.test(String(year))||!(duration>0))return
 return [num,id,title,String(year),duration,poster,m.genres.map(g=>plain(g.name,60)).filter(Boolean),
   plain(m.short_plot,440),image(m.images?.snapshot)]
}

// Italian public catalogue and price information only. No stream, session,
// cookies or arbitrary destination is accepted or stored.
async function read(path,params){
 const url=new URL('https://gizmo.rakuten.tv/v3/'+path)
 url.search=new URLSearchParams({classification_id:36,device_identifier:'web',device_stream_audio_quality:'2.0',
   device_stream_hdr_type:'NONE',device_stream_video_quality:'FHD',locale:'it',market_code:'it',...params})
 const response=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8500)})
 if(!response.ok){await response.body?.cancel();throw Error('catalogue offline')}
 return JSON.parse(await bodyText(response,1600000))
}
export async function collectOffers(previous,request=read){
 const {data:list}=await request('lists/free-film-gratis',{'contents[per_page]':100})
 if(list?.id!=='free-all-movies'||list.type!=='lists'||list.category!=='avod'||list.content_type!=='Movie'||
    list.is_recommendation!==false)throw Error('wrong list')
 const seen=new Set(),rows=[]
 const {count,total_pages:pages}=list.contents.meta.pagination
 if(!Number.isSafeInteger(count)||count<=0||count>3000||Math.ceil(count/100)!==pages)throw Error('invalid size')
 for(let n=1;n<=pages;n++){
   const body=n===1?list.contents:await request('lists/free-all-movies/contents',{page:n,per_page:100})
   const meta=body.meta.pagination
   if(meta.page!==n||meta.offset!==seen.size||meta.count!==count||meta.total_pages!==pages||meta.per_page!==100||
     body.data.length!==Math.min(100,count-seen.size))throw Error('partial page')
   for(const m of body.data){
     if(seen.has(m.id))throw Error('duplicate movie')
     seen.add(m.id)
     const card=publicCard(m)
     if(card)rows.push({m,card})
   }
 }
 const approved=new Map(previous.map(c=>[c[1],c[0]]))
 // Retain already price-checked movies only while still advertised as AVOD.
 // Check new offers individually within the daily network budget.
 let budget=12
 const cards=[]
 for(const {m,card} of rows){
   if(approved.get(m.id)===m.numerical_id)cards.push(card)
   else if(budget-->0){
     const details=await request('movies/'+m.id,{})
     if(offerOK(m,details.data))cards.push(card)
   }
 }
 if(seen.size!==count||!cards.length||cards.length<previous.length*.75)throw Error('incomplete snapshot')
 return cards
}

export async function latest(db,now=Date.now()){
 const row=await db.prepare('SELECT stamp,total FROM rakuten_it WHERE batch=0 ORDER BY stamp DESC LIMIT 1').first()
 if(row?.stamp>now-3*day&&row.stamp<=now+300000)return {stamp:row.stamp,total:row.total,expires:row.stamp+3*day}
}
async function pages(db,stamp){
 const {results}=await db.prepare('SELECT cards FROM rakuten_it WHERE stamp=? AND batch>0 ORDER BY batch').bind(stamp).all()
 return results
}
export async function rakutenResponse(db,headers){
 const meta=await latest(db)
 if(!meta)return Response.json({cards:[]},{headers})
 const result=await pages(db,meta.stamp)
 // Reuse already validated JSON to avoid parsing a thousand records on each login.
 return new Response('{"expires":'+meta.expires+',"total":'+meta.total+',"cards":['+
   result.map(r=>r.cards.slice(1,-1)).join(',')+']}',{headers:{...headers,'Content-Type':'application/json'}})
}
export async function refreshOffers(db,now){
 const active=await db.prepare('SELECT stamp FROM rakuten_it WHERE batch=0 ORDER BY stamp DESC LIMIT 1').first()
 if(!active||active.stamp>now-22*3600000)return
 const prev=(await pages(db,active.stamp)).flatMap(p=>JSON.parse(p.cards))
 const rows=await collectOffers(prev)
 const insert=(batch,data)=>db.prepare('INSERT INTO rakuten_it(stamp,batch,total,cards) VALUES(?,?,?,?)')
   .bind(now,batch,rows.length,JSON.stringify(data))
 const writes=[]
 for(let i=0;i<rows.length;i+=100)writes.push(insert(i/100+1,rows.slice(i,i+100)))
 writes.push(insert(0,[]))
 writes.push(db.prepare('DELETE FROM rakuten_it WHERE stamp<?').bind(active.stamp))
 await db.batch(writes)
}
