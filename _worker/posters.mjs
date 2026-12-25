const key=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'')
// Public movie metadata only. Never send stream URLs to the metadata provider.
export async function lookup(title,year){
  const name=String(title||'').replace(/\s*\(?\b(?:19|20)\d\d\)?\s*$/,'').trim()
  if(!name||name.length>130||/[/?#=&]/.test(name))return {}
  const r=await fetch('https://v3-cinemeta.strem.io/catalog/movie/top/search='+encodeURIComponent(name)+'.json',{signal:AbortSignal.timeout(3500),cf:{cacheTtl:86400}})
  if(!r.ok)return {}
  const {metas}=await r.json()
  const matches=metas.filter(m=>m.type==='movie'&&key(m.name)===key(name)&&(!year||String(m.releaseInfo)===String(year))&&/^tt\d+$/.test(m.id))
  if(matches.length!==1)return {}
  const movie=matches[0]
  return {poster:'https://images.metahub.space/poster/medium/'+movie.id+'/img'}
}
