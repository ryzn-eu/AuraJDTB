const additions=new Map()
const escapeTV=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
const filmKey=i=>additions.get(i)?.id??i
function cover(i){
 const item=additions.get(i)
 return '<span class="cover">'+(item?.poster?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="'+escapeTV(item.poster)+'">':icon('tv'))+'</span>'
}
function credits(i){
 const source=files[i][1]
 if(!source)return ''
 const version=additions.get(i)?.licence||(i>=6?'3.0':'')
 return '<a target="_blank" rel="noopener" href="'+escapeTV(source)+'">Scheda e attribuzione</a> · '+
    (version?'<a href="https://creativecommons.org/licenses/by/'+version+'/" target="_blank" rel="noopener">CC BY '+version+'</a>':i>=3?'Pubblico dominio':'Edizione storica · verifica territoriale in corso')
}
// Keep local favourites and progress independent of a provider's display order.
function includeFilms(data,builtin=false){
 const seen=new Set(files.map(x=>x[0]))
 for(const row of data){
  if(!row||typeof row.title!=='string'||typeof row.url!=='string'||!row.url.startsWith('https://')||seen.has(row.url))continue
  seen.add(row.url)
  const i=films.length
  additions.set(i,{id:'video:'+row.url,poster:typeof row.poster==='string'&&row.poster.startsWith('https://')?row.poster:'',licence:builtin?row.licence:null})
  films.push([row.title,row.year||'',row.director||'', 'Novità',row.genre||'Film'])
  files.push([row.url,builtin?row.credit:null])
  values.push(i)
 }
}
let lastCatalog='[]',checking=false,lastCheck=0
async function syncFilms(){
 if(checking||playing>=0||Date.now()-lastCheck<15000)return
 checking=true;lastCheck=Date.now()
 try{
  const res=await fetch('https://aura-tv-cms.dev-ryzn.workers.dev/films',{credentials:'omit',cache:'no-store',redirect:'error'})
  if(!res.ok)return
  const {films:library}=await res.json()
  if(!Array.isArray(library)||playing>=0||$('dialog[open]'))return
  const version=JSON.stringify(library)
  if(version===lastCatalog)return
  const count=8+recentFilms.length
  for(let i=count;i<films.length;i++)additions.delete(i)
  films.length=values.length=files.length=count
  includeFilms(library)
  lastCatalog=version
  const focused=document.activeElement
  render()
  if(!focused.isConnected)($('#catalog .tile')||$('#spot .primary'))?.focus({preventScroll:true})
 }catch{/* Leave the local catalogue available when the network is down. */}
 finally{checking=false}
}
let hlsPlayer,loadHls
function stopVideo(){
 if(hlsPlayer){hlsPlayer.destroy();hlsPlayer=null}
 v.onerror=null
}
function getHls(){
 if(!loadHls)loadHls=new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.src='assets/hls.light.min.js'
    s.onload=()=>resolve(window.Hls);s.onerror=()=>{loadHls=null;reject(Error('HLS'))}
    document.head.append(s)
 })
 return loadHls
}
async function startVideo(i){
 const url=files[i][0]
 const issue=()=>{if(playing===i)$('#status').textContent='Video non disponibile. Controlla la rete o la compatibilità del formato.'}
 v.onerror=issue
 try{
  if(/\.m3u8(?:[?#]|$)/i.test(url)&&!v.canPlayType('application/vnd.apple.mpegurl')){
    const Hls=await getHls()
    if(playing!==i)return
    if(!Hls?.isSupported())return issue()
    hlsPlayer=new Hls({maxBufferLength:30})
    hlsPlayer.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)issue()})
    hlsPlayer.attachMedia(v);hlsPlayer.loadSource(url)
  }else v.src=url
  await v.play()
 }catch(err){
   if(err.name==='NotAllowedError'&&playing===i)$('#status').textContent='Premi ▶ per avviare.'
   else issue()
 }
}
document.addEventListener('error',e=>{
 if(e.target.matches?.('.cover img'))e.target.parentElement.innerHTML=icon('tv')
},true)
