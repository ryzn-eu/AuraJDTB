import {stations} from './stations.mjs'
import {readChannel} from '../cms/web-library.mjs'
import {createRemoteJWKSet,jwtVerify} from 'jose'

const admin='dev@infohorizon.it'
const project='orion-d2c23'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const origin='https://www.auratv.it'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers:cors})
import {Invalid,fail,label,web,clean,bodyText,load,collect} from '../cms/catalog.mjs'
export {parse,clean,collect} from '../cms/catalog.mjs'
export async function allowed(header,key=keys){
  if(!header?.startsWith('Bearer ')||header.length>12000)return false
  try{
    const {payload:p}=await jwtVerify(header.slice(7),key,{
      algorithms:['RS256'],issuer:'https://securetoken.google.com/'+project,audience:project,
      requiredClaims:['sub','auth_time','iat','exp'],maxTokenAge:'1h',clockTolerance:5
    })
    return !!p.sub&&p.sub.length<=128&&p.email?.toLowerCase()===admin&&
      p.auth_time<=Date.now()/1000+5&&p.firebase?.sign_in_provider==='password'
  }catch{return false}
}

async function sync(db,row){
  const time=Date.now()
  try{
    const {movies,skipped}=await load(row.url,row.kind)
    await db.prepare('UPDATE sources SET movies=?,updated=?,checked=?,issue=? WHERE id=? AND updated=?')
      .bind(JSON.stringify(movies),time,time,skipped?skipped+' voci escluse':'',row.id,row.updated).run()
    return movies.length
  }catch(error){
    await db.prepare('UPDATE sources SET checked=?,issue=? WHERE id=? AND updated=?')
      .bind(time,'Ultimo aggiornamento non riuscito. Conservato il catalogo precedente.',row.id,row.updated).run()
    throw error
  }
}
async function catalog(db,ctx){
  const {results}=await db.prepare('SELECT movies FROM sources WHERE published=1 ORDER BY updated DESC').all()
  const seen=new Set(),films=[]
  for(const row of results){
    for(const movie of JSON.parse(row.movies)){
      if(!seen.has(movie.url)){films.push(movie);seen.add(movie.url)}
    }
  }
  // Update at most one opted-in source per request, keeping the previous snapshot on failure.
  ctx.waitUntil((async()=>{
    const now=Date.now()
    const due=await db.prepare("UPDATE sources SET checked=? WHERE id=(SELECT id FROM sources WHERE published=1 AND auto=1 AND checked<? ORDER BY checked LIMIT 1) RETURNING id,url,updated,json_extract(movies,'$[0].kind') AS kind")
      .bind(now,now-21600000).first()
    if(due)await sync(db,due)
  })().catch(()=>console.warn({event:'sync_failed'})))
  return Response.json({films},{headers:{...cors,'Cache-Control':'public, max-age=60'}})
}
export async function manage(db,route,data){
  if(route==='sources'){
    const {results}=await db.prepare("SELECT id,name,json_array_length(movies) AS count,json_extract(movies,'$[0].kind') AS kind,published,auto,updated,issue,url<>'' AS linked FROM sources ORDER BY updated DESC").all()
    return {sources:results}
  }
  const kind=['tv','radio'].includes(data.kind)?data.kind:'film'
  if(route==='preview')return data.url?load(data.url,kind):collect(data.text,kind)
  if(route==='save'){
    const name=label(data.name,80),url=data.url?web(data.url,true):''
    if(!name||data.url&&!url)fail('Verifica il nome e il link della fonte.')
    const {movies}=clean(data.movies,kind)
    const time=Date.now(),id=crypto.randomUUID()
    await db.prepare('INSERT INTO sources (id,name,url,movies,published,auto,updated,checked) VALUES(?,?,?,?,0,?,?,?)')
      .bind(id,name,url,JSON.stringify(movies),data.auto===true&&url?1:0,time,time).run()
    return {id,count:movies.length}
  }
  if(typeof data.id!=='string'||data.id.length!==36)fail('Seleziona una fonte valida.')
  const row=await db.prepare("SELECT id,url,updated,json_extract(movies,'$[0].kind') AS kind FROM sources WHERE id=?").bind(data.id).first()
  if(!row)fail('Fonte non trovata.')
  if(route==='review'){
    const source=await db.prepare('SELECT movies FROM sources WHERE id=?').bind(row.id).first()
    return {movies:JSON.parse(source.movies)}
  }
  if(route==='sync'&&row.url)return {count:await sync(db,row)}
  if(route==='publish')await db.prepare('UPDATE sources SET published=?,updated=? WHERE id=?').bind(data.publish===true?1:0,Date.now(),row.id).run()
  else if(route==='remove')await db.prepare('DELETE FROM sources WHERE id=?').bind(row.id).run()
  else if(route==='auto'&&row.url)await db.prepare('UPDATE sources SET auto=? WHERE id=?').bind(data.auto===true?1:0,row.id).run()
  else fail('Operazione non valida.')
  return {ok:true}
}
export default {
  async fetch(req,env,ctx){
    const route=new URL(req.url).pathname
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
    try{
      if(route==='/stations'&&req.method==='GET')return await stations(req,ctx,cors)
      if(route==='/channel'&&req.method==='GET')return reply(await readChannel(new URL(req.url).searchParams.get('url')))
      if(route==='/films'&&req.method==='GET')return await catalog(env.DB,ctx)
      if(!route.startsWith('/admin/'))return reply({error:'Percorso non valido.'},404)
      if(!await allowed(req.headers.get('Authorization')))return reply({error:'Accesso riservato all’account staff.'},403)
      if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Richiesta non valida.'},400)
      let data
      try{data=JSON.parse(await bodyText(req,2000000))}catch{fail('Richiesta non valida o troppo grande.')}
      return reply(await manage(env.DB,route.slice(7),data))
    }catch(error){
      if(error instanceof Invalid)return reply({error:error.message},400)
      console.error({event:'catalog_error',type:error.name})
      return reply({error:'Operazione non riuscita. Riprova tra poco.'},503)
    }
  }
}
