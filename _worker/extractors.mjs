import {combineSignals,lookup} from '../stream-engine.mjs'

// A single request budget for the complete tree, including nested frames.
// Only the extractor that owns a provider sees its request URL.
export function context({signal,report,filter='all'}={}){
 const lifetime=combineSignals(signal,AbortSignal.timeout(25000))
 const waiting=[],denied=new Set()
 let active=0,remaining=42
 async function request(url,options={},extractor='catalog'){
   lifetime.throwIfAborted()
   if(remaining--<=0)throw Error('budget')
   if(active>=4)await new Promise(resolve=>waiting.push(resolve))
   active++
   try{
     const combined=combineSignals(lifetime,options.signal||AbortSignal.timeout(8000))
     const response=await lookup(url,{...options,signal:combined},report,extractor)
     if([401,403,404,410,429,451].includes(response.status))denied.add(url)
     return response
   }finally{
     active--
     waiting.shift()?.()
   }
 }
 return {signal:lifetime,request,report,filter,denied}
}

export function registry(modules){
 const names=new Set()
 for(const {id,supports,resolve} of modules){
   if(!id||names.has(id)||typeof supports!=='function'||typeof resolve!=='function')throw TypeError('Invalid extractor')
   names.add(id)
 }
 return {
   ids:[...names],
   async run(input,ctx){
     const extractor=modules.find(m=>m.supports(input))
     if(!extractor)return {streams:[],unavailable:true}
     ctx.signal.throwIfAborted()
     try{
       const result=await extractor.resolve(input,ctx)
       return {streams:[],...result,extractor:extractor.id}
     }catch(error){
       if(ctx.signal.aborted)throw error
       return {streams:[],extractor:extractor.id,unavailable:true}
     }
   }
 }
}
