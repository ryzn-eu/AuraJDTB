// Local Cloud-only harness. The authenticated preview host supplies the private
// boundary. It cannot reach production D1, /admin, Firebase or a production Worker.
import {createServer} from 'node:http'
import {readFileSync,statSync} from 'node:fs'
import {extname,dirname} from 'node:path'
import {extensionId,extensionZip} from './auratv/bundle.mjs'
import {catalogueService} from '../_worker/cms.mjs'
import {localDB} from './sqlite.mjs'
const {db}=localDB(process.argv[2])
const installer=extensionZip(dirname(process.argv[2]),process.env.CODEX_PREVIEW_HOST)
const origin=process.env.CODEX_PREVIEW_HOST?'https://'+process.env.CODEX_PREVIEW_HOST:'http://127.0.0.1:3000'
const helper=readFileSync('aura-return.user.js','utf8').replaceAll('https://www.auratv.it',origin)
const env={DB:db,viewer:{external:false},RAKUTEN_CATALOG:'enabled'}
const ctx={waitUntil(task){task.catch(()=>{})}}
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
 '.webmanifest':'application/manifest+json','.json':'application/json','.jpg':'image/jpeg','.png':'image/png',
 '.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}
const app=readFileSync('index.html','utf8')
const main=app.split('<template id="cinemaApp">')[1].split('</template>')[0]
const head=app.split('</head>')[0].replace(/<script[\s\S]*?<\/script>/g,'').replace(/access\.css[^"]*/,'cinema.css')
const scripts=['preview','install','posters','library','sheets','cinema','navigation']
const html=head+'</head><body>'+main+scripts.map(f=>'<script src="/'+f+'.js"></script>').join('')+'</body></html>'
const bootstrap=`
window.auraSession={
 auth:{app:{options:{projectId:'private-cloud'}}},user:{uid:'owner'},
 extensionId:${JSON.stringify(extensionId)},
 api(url,options){
   const u=new URL(url,location.href)
   if(u.origin==='https://aura-tv-cms.dev-ryzn.workers.dev')return fetch('/api'+u.pathname+u.search,options)
   if(u.origin===location.origin)return fetch(u,options)
   throw Error('Preview only')
 }
}
`
const allowed=/^\/(?:assets\/[a-zA-Z0-9_./-]+|(?:install|posters|library|sheets|cinema|navigation)\.js|(?:stream-engine|stream-player|players)\.mjs|cinema\.css|stations\.json|manifest\.webmanifest)$/
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://api.tvmaze.com; media-src 'self' blob: https:; frame-src https://uqload.vc; object-src 'none'; base-uri 'none'; form-action 'none'")
 const send=(code,type,data)=>{res.writeHead(code,{'Content-Type':type});res.end(data)}
 try{
   const u=new URL(req.url,'http://localhost'),path=u.pathname
   if(path.startsWith('/api/')){
     const route=path.slice(4)
     if(!['GET /films','GET /archive','GET /cover','POST /play'].includes(req.method+' '+route))
       return send(404,'text/plain','Servizio non attivo in anteprima')
     if(req.method==='POST'&&req.headers['sec-fetch-site']!=='same-origin')return send(403,'text/plain','Origine non valida')
     const request=new Request('https://localhost'+route+u.search,{method:req.method,headers:{Origin:'https://www.auratv.it'}})
     const result=await catalogueService.fetch(request,env,ctx)
     return send(result.status,result.headers.get('Content-Type')||'application/octet-stream',Buffer.from(await result.arrayBuffer()))
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return send(405,'text/plain','')
   if(path==='/')return send(200,'text/html; charset=utf-8',html)
   if(path==='/preview.js')return send(200,types['.js'],bootstrap)
   if(path==='/playback-host.mjs')return send(200,types['.mjs'],readFileSync('playback-host.mjs'))
   if(path==='/aura-return.user.js')return send(200,types['.js'],helper)
   if(path==='/AuraTv.zip'){
     res.setHeader('Content-Disposition','attachment; filename="AuraTv.zip"')
     return send(200,'application/zip',installer)
   }
   const type=types[extname(path)]
   if(allowed.test(path)&&type&&!path.includes('..')&&statSync('.'+path,{throwIfNoEntry:false})?.isFile())
     return send(200,type,readFileSync('.'+path))
   send(404,'text/plain','Risorsa non disponibile')
 }catch{send(500,'text/plain','Errore locale')}
})
server.listen(3000,'0.0.0.0')
