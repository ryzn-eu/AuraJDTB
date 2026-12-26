import {createRemoteJWKSet,jwtVerify} from 'jose'
import {bodyText} from './catalog.mjs'

const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const projects=['orion-d2c23','horizongls','horizon-id-core']
// 10 January 2027, midnight in Europe/Rome. Use the Worker clock only.
export const paidAt=Date.parse('2027-01-10T00:00:00+01:00')
export async function identity(header,key=keys){
 if(!header?.startsWith('Bearer ')||header.length>12000)return null
 try{
   const {payload:p}=await jwtVerify(header.slice(7),key,{
     algorithms:['RS256'],audience:projects,issuer:projects.map(id=>'https://securetoken.google.com/'+id),
     requiredClaims:['sub','auth_time','iat','exp'],maxTokenAge:'1h',clockTolerance:5
   })
   if(typeof p.aud!=='string'||p.iss!=='https://securetoken.google.com/'+p.aud||
      !p.sub||p.sub.length>128||/[.#$\[\]\/\x00-\x1f]/.test(p.sub)||
      !Number.isFinite(p.auth_time)||p.auth_time>Date.now()/1000+5||
      !['password','google.com'].includes(p.firebase?.sign_in_provider))return null
   return {id:p.aud+':'+p.sub,uid:p.sub,project:p.aud,token:header.slice(7)}
 }catch{return null}
}

// Same input normalization and numeric validation as AuraLicense.accepts.
export function licenseCode(input){
 if(typeof input!=='string'||input.length>80)return ''
 const code=input.trim().toUpperCase().replace(/[ _]/g,'-')
 const m=code.match(/^AURA-(\d{1,9})-(\d{1,9})-(\d{1,9})$/)
 if(!m||Number(m[1])<=0||Number(m[1])%3||Number(m[2])<=0||Number(m[2])%8||
   ![4,16,36,64].includes(Number(m[3])))return ''
 return code
}
async function record(user,path){
 // Firebase REST accepts its own project's short-lived ID token for RTDB.
 const url=new URL('https://'+user.project+'-default-rtdb.europe-west1.firebasedatabase.app/'+path+'.json')
 url.searchParams.set('auth',user.token)
 const r=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)})
 if(!r.ok){await r.body?.cancel();throw Error('license registry')}
 return JSON.parse(await bodyText(r,8192))
}
async function fingerprint(code){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function access(db,user,code,now=Date.now(),read=record){
 if(now<paidAt)return {allowed:true,free:true,until:paidAt}
 if(user.project==='orion-d2c23')return {allowed:false,reason:'issuer'}
 const activation=await db.prepare('SELECT digest,expires,checked FROM aura_access WHERE account=?').bind(user.id).first()
 if(code===undefined){
   if(!activation||activation.expires<=now)return {allowed:false,reason:'license'}
   if(activation.checked<=now&&now-activation.checked<300000)return {allowed:true,until:activation.expires}
 }else if(!licenseCode(code))return {allowed:false,reason:'invalid'}
 const profile=user.project==='horizongls'?'utenti_profilo':'users'
 const row=await read(user,profile+'/'+encodeURIComponent(user.uid)+'/auraPlusLicense_v2')
 const key=licenseCode(row?.licenseKey)
 if(!key||row.uid!==user.uid||row.status!=='ATTIVO'||(code!==undefined&&key!==licenseCode(code)))return {allowed:false,reason:'invalid'}
 const digest=await fingerprint(key)
 if(code===undefined&&activation.digest!==digest)return {allowed:false,reason:'license'}
 const registered=await read(user,'licenses_v2/'+key)
 const expires=Math.min(Date.parse(row.expiresAt),Date.parse(registered?.expiresAt))
 if(registered?.uid!==user.uid||registered.licenseKey!==key||registered.status!=='ATTIVO'||
    !Number.isFinite(expires)||expires<=now)return {allowed:false,reason:'invalid'}
 await db.prepare('INSERT OR REPLACE INTO aura_access(account,digest,expires,checked) VALUES(?,?,?,?)')
  .bind(user.id,digest,expires,now).run()
 return {allowed:true,until:expires}
}

const protectedRoutes=new Set(['/access','/films','/media','/play','/guide','/stations'])
export function protect(service,reply,identify=identity){
 return {
   scheduled:service.scheduled,
   async fetch(req,env,ctx){
     const route=new URL(req.url).pathname
     if(req.method==='OPTIONS'||!protectedRoutes.has(route))return service.fetch(req,env,ctx)
     try{
       const user=await identify(req.headers.get('Authorization'))
       if(!user)return reply({allowed:false,reason:'login'},401)
       let code
       if(route==='/access'&&req.method==='POST'){
         if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({},400)
         try{code=JSON.parse(await bodyText(req,512)).code}catch{return reply({},400)}
       }
       const result=await access(env.DB,user,code)
       if(!result.allowed||route==='/access')return reply({...result,now:Date.now()},result.allowed?200:403)
       const viewer={external:new URL(req.url).searchParams.get('browser')==='webkit'}
       return service.fetch(req,{...env,viewer},ctx)
     }catch{return reply({allowed:false,reason:'unavailable'},503)}
   }
 }
}
