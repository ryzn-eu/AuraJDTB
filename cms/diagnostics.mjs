import {classify,groupKey,pool} from '../stream-engine.mjs'
import {probe} from '../stream-player.mjs'

const labels={
 response:'Risposta ricevuta',candidate:'Flusso individuato',playing:'Riproduzione verificata (avvio)',
 timeout:'Tempo scaduto',network:'Errore tecnico',missing:'Non disponibile',denied:'Accesso negato',
 limited:'Limite richieste',server:'Errore del server',http:'Risposta HTTP inattesa',
 manifest:'Manifest non valido',segment:'Segmento mancante',expired:'Link scaduto',short:'Durata insufficiente',
 decode:'Errore di decodifica',duration:'Durata non valida',incompatible:'Formato incompatibile',
 type:'Content-Type incoerente',container:'Contenitore non valido',audio:'Audio atteso assente',
 gesture:'Avvio bloccato dal browser',external:'Solo player esterno',empty:'Nessun flusso diretto'
}
function node(tag,text){
 const e=document.createElement(tag)
 if(text)e.textContent=text
 return e
}
function show(box,title,episode,attempts,checked,discovered=[]){
 const asked=new Set(attempts.filter(a=>a.ms!=null).map(a=>a.host).filter(Boolean))
 const hosts=new Set([...discovered,...attempts.map(a=>a.host).filter(Boolean)])
 const group=node('section')
 group.append(node('strong',[title,episode].filter(Boolean).join(' · ')),
   node('p',new Date(checked).toLocaleString('it-IT')+' · '+hosts.size+' host individuati · '+asked.size+' interrogati'))
 const list=node('ol')
 for(const a of attempts){
   const parts=[a.host,a.extractor,a.http?'HTTP '+a.http:'',a.format,a.duration?Math.round(a.duration)+' s':'',
     a.compatible===true?'Compatibile':a.compatible===false?'Incompatibile':'',labels[a.state]||labels.network,a.ms!=null?a.ms+' ms':'']
   list.append(node('li',parts.filter(Boolean).join(' · ')))
 }
 group.append(list)
 box.append(group)
}
export async function panel(box,row,api,signal){
 const {movies}=await api('review',{id:row.id},signal)
 if(signal.aborted)return
 const film=node('select'),episode=node('select'),state=node('p'),output=node('div'),actions=node('div')
 film.setAttribute('aria-label','Titolo')
 episode.setAttribute('aria-label','Episodio')
 actions.className='actions'
 state.setAttribute('role','status')
 movies.forEach((m,n)=>film.add(new Option([m.title,classify(m),m.page?new URL(m.page).hostname:'CMS'].join(' · '),n)))
 const selected=()=>movies[Number(film.value)]
 const source=m=>({id:row.id,playId:m.playId})
 const reset=()=>{
   episode.replaceChildren(new Option('Seleziona un episodio',''))
   episode.hidden=true
   output.replaceChildren()
   state.textContent='Catalogato · In attesa di verifica'
 }
 film.onchange=reset
 reset()
 function button(text,run){
   const b=node('button',text)
   b.onclick=async()=>{
     for(const el of [film,episode,...actions.children])el.disabled=true
     state.textContent='Ricerca in corso…'
     output.replaceChildren()
     try{await run(selected())}
     catch(e){if(!signal.aborted)state.textContent='Errore tecnico · '+e.message}
     finally{for(const el of [film,episode,...actions.children])el.disabled=false}
   }
   actions.append(b)
 }
 function options(keys){
   const current=episode.value
   episode.replaceChildren(...keys.map(k=>new Option(k,k)))
   episode.hidden=!keys.length
   if(keys.includes(current))episode.value=current
 }
 async function verify(movie,key,all=false,provider=false){
   const request={...source(movie),key,all}
   const data=await api('diagnose',request,signal)
   signal.throwIfAborted()
   const attempts=data.attempts
   if(data.episodes?.length&&!key){
     if(movie===selected())options(data.episodes)
     state.textContent=data.provider+' · '+data.episodes.length+' episodi · Scegli un episodio da verificare.'
   }else if(!provider&&data.streams.length){
     state.textContent=labels.candidate
     const check=async stream=>{
       const winner=await probe(stream.url,{signal,inspect:true,provider:data.provider,expectedAudio:!!movie.audioLanguage||movie.series,
         valid:duration=>duration>60,report:r=>attempts.push({...r,extractor:data.extractor||'direct'})})
       if(winner){
         state.textContent='Flusso validato · '+labels.playing
         winner.stop()
         return true
       }
     }
     if(all)await pool(data.streams,3,check,signal)
     else for(const stream of data.streams)if(await check(stream))break
     state.textContent=attempts.some(a=>a.state==='playing')?'Flusso validato · '+labels.playing:'Nessun avvio verificato.'
   }else{
     if(!attempts.length||data.state!=='candidate')attempts.push({host:data.provider,extractor:data.extractor,state:data.state})
     state.textContent=labels[data.state]||labels.network
   }
   signal.throwIfAborted()
   const saved=await api('record',{...request,attempts},signal)
   show(output,movie.title,key,saved.attempts,saved.checked,data.hosts)
 }
 button('Verifica contenuto',m=>verify(m,''))
 button('Verifica episodio',async m=>{
   if(episode.hidden)await verify(m,'')
   if(episode.value)await verify(m,episode.value)
 })
 button('Verifica tutti gli host',async m=>{
   if(m.series&&episode.hidden)await verify(m,'')
   const group=movies.filter(x=>groupKey(x)===groupKey(m))
   const years=new Set(group.map(x=>x.year).filter(Boolean))
   for(const candidate of group){
     if(years.size>1&&candidate.year!==m.year)continue
     await verify(candidate,episode.value,true)
   }
 })
 button('Verifica provider',m=>verify(m,'',false,true))
 button('Ultime verifiche',async m=>{
   const {history}=await api('history',source(m),signal)
   state.textContent=history.length?'Ultima verifica per episodio':'In attesa di verifica'
   for(const check of history)show(output,m.title+(check.scope==='resolver'?' · Ricerca automatica':' · Staff'),check.episode,check.attempts,check.checked)
 })
 box.replaceChildren(film,episode,actions,state,output)
}
