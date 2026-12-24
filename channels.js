const el=id=>document.getElementById(id)
const status=el('channelsStatus'),input=el('channelsText'),list=el('channelsList')
const key='aura.webChannels.v1'
function address(line){
  const match=line.match(/https:\/\/[^\s<>"'*)\]]+/i)
  if(!match)return
  try{
    const url=new URL(match[0])
    if(url.username||url.password||url.port||url.search||url.href.length>2048||
      !/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname))return
    url.hash=''
    return url.href
  }catch{}
}
let channels=[]
const result=el('channelResult')
let selection=0
function clearResult(){
  selection++
  result.replaceChildren()
}
el('channelsBox').addEventListener('close',clearResult)
function action(label,fn){
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=fn
  return button
}
function start(href){
  clearResult()
  status.textContent=new URL(href).hostname
  status.scrollIntoView({block:'start'})
  return selection
}
function browse(href){
  start(href)
  const frame=document.createElement('iframe')
  frame.title=new URL(href).hostname
  frame.sandbox='allow-scripts'
  frame.referrerPolicy='no-referrer'
  frame.allowFullscreen=true
  frame.src=href
  const link=document.createElement('a')
  link.href=href
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.textContent='Apri nel browser esterno ↗'
  link.style.color='white'
  result.append(action('Chiudi sito',clearResult),link,frame)
  status.textContent+=' · Alcuni siti impediscono la visualizzazione integrata.'
  result.scrollIntoView({block:'start'})
}
async function library(href){
  const id=start(href)
  status.textContent+=' · Ricerca video…'
  try{
    const reader=await import('./cms/catalog.mjs')
    const data=await reader.load(href)
    if(id!==selection)return
    status.textContent=new URL(href).hostname+' · '+data.movies.length+' video'
    for(const movie of data.movies){
      result.append(action('▶ '+movie.title,()=>{
        let index=files.findIndex(entry=>entry[0]===movie.url)
        if(index<0){
          includeFilms([movie])
          index=files.length-1
          lastCatalog=null
        }
        el('channelsBox').close()
        openFilm(index)
      }))
    }
  }catch{
    if(id!==selection)return
    status.textContent=new URL(href).hostname+' · Nessun video leggibile. Il sito potrebbe limitare l’accesso o usare un player esterno.'
    result.append(action('Apri in Browser',()=>browse(href)))
  }
  status.scrollIntoView({block:'start'})
}
function render(){
  clearResult()
  list.replaceChildren()
  for(const href of channels){
    const row=document.createElement('div'),link=document.createElement('a'),remove=document.createElement('button')
    link.href=href
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent=href.slice(8).replace(/\/$/,'')+' ↗'
    remove.textContent='Rimuovi'
    remove.onclick=()=>save(channels.filter(x=>x!==href),'Canale rimosso.')
    row.append(link,action('Videoteca',()=>library(href)),action('Browser',()=>browse(href)),remove)
    list.append(row)
  }
}
function save(next,message){
  try{localStorage.setItem(key,JSON.stringify(next))}
  catch{status.textContent='Impossibile salvare su questo dispositivo.';return false}
  channels=next
  render()
  status.textContent=message
  return true
}
el('channelsOpen').onclick=()=>{
  el('channelsBox').showModal()
  try{
    channels=JSON.parse(localStorage.getItem(key)||'[]').filter(x=>typeof x==='string'&&address(x)===x)
    status.textContent=channels.length?channels.length+' canali salvati':'Nessun canale salvato'
    render()
  }catch{status.textContent='Memoria locale non disponibile.'}
}
el('channelsAdd').onclick=()=>{
  const lines=input.value.split(/\r?\n/).filter(x=>x.trim())
  const urls=lines.map(address).filter(Boolean)
  if(!urls.length){status.textContent='Inserisci indirizzi HTTPS senza credenziali o parametri.';return}
  const next=[...new Set([...channels,...urls])]
  const added=next.length-channels.length
  if(save(next,'Aggiunti '+added+' · Duplicati '+(urls.length-added)+' · Esclusi '+(lines.length-urls.length)))input.value=''
}
