// Run a local, unpublished build against a read-only export of selected catalog rows.
// All writes (including playback counters) go to in-memory SQLite, not Cloudflare.
// Never supply credentials. Real provider responses are not mocked or rewritten.
const {DatabaseSync}=require('node:sqlite')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
module.exports=async function integration(browser,origin,path){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Local test origin required')
 const {catalogueService:worker}=await import('../_worker/cms.mjs')
 const {source}=await import('../_worker/sites.mjs')
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec(readFileSync(join(__dirname,'../_worker/schema.sql'),'utf8'))
 const selected=JSON.parse(readFileSync(path,'utf8'))
 const movies=selected.map(({title,page,year,firstEpisode,series,playId})=>{
   if(!source(page)||!/^[-a-f0-9]{36}$/.test(playId))throw Error('Invalid row')
   return {title,page,year,firstEpisode,series:!!series,playId,kind:'film',pending:true,metaVersion:2,checkAfter:Date.now()+3600000}
 })
 sqlite.prepare('INSERT INTO sources(id,name,movies,published,updated,checked) VALUES(?,?,?,1,?,?)')
   .run(crypto.randomUUID(),'QA',JSON.stringify(movies),Date.now(),Date.now())
 const DB={prepare(sql){
   const stmt=sqlite.prepare(sql)
   let args=[]
   return {bind(...values){args=values;return this},run:()=>stmt.run(...args),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}
 }}
 return {
   async attach(p){
     await p.route('https://aura-tv-cms.dev-ryzn.workers.dev/**',async route=>{
       const request=route.request()
       const url=new URL(request.url())
       if(!['/media','/films','/play'].includes(url.pathname))return route.abort()
       // Exercise the existing origin check on the local Worker object only.
       const req=new Request(url,{method:request.method(),headers:{Origin:'https://www.auratv.it'}})
       const res=await worker.fetch(req,{DB},{waitUntil(promise){promise.catch(()=>{})}})
       const headers=Object.fromEntries(res.headers)
       headers['access-control-allow-origin']=origin
       await route.fulfill({headers,status:res.status,body:Buffer.from(await res.arrayBuffer())}).catch(()=>{})
     })
   },
   attempts(ids){
     const read=sqlite.prepare('SELECT attempts FROM stream_checks WHERE play_id=? AND scope=\'resolver\' ORDER BY checked DESC LIMIT 1')
     return ids.map(id=>JSON.parse(read.get(id)?.attempts||'[]'))
   }
 }
}
