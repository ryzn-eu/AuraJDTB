// Only explicit player routes. No arbitrary pages, intermediary links or tracking parameters.
const players=new Map([
  ['vixsrc.to',/^\/(?:tv\/\d+\/\d+\/\d+|movie\/\d+)\/?$/],
  ['mixdrop.ag',/^\/e\/[a-z\d_-]+\/?$/i],
  ['maxstream.video',/^\/(?:embed-)?[a-z0-9]{12}(?:\.html)?\/?$/i],
  ['deltabit.co',/^\/embed-[a-z0-9]{12}\.html$/i],
  ['mixdrop.co',/^\/e\/[a-z\d_-]+\/?$/i],
  ['wolfstream.tv',/^\/embed-[a-z\d_-]+\.html$/i],
  ['streamtape.com',/^\/e\/[a-z\d_-]+\/?$/i],
  ['uqload.vc',/^\/embed-[a-z\d_-]+\.html$/i],
  ['www.youtube-nocookie.com',/^\/embed\/[a-zA-Z0-9_-]{11}$/],
  ['player.vimeo.com',/^\/video\/\d+$/]
])
export function embedURL(value){
  if(typeof value!=='string'||value.length>512)return ''
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.search)return ''
    if(u.hostname==='loadm.cam'&&u.pathname==='/'&&/^#[a-z0-9_-]{3,48}$/i.test(u.hash))return u.href
    if(u.hash)return ''
    return players.get(u.hostname)?.test(u.pathname)?u.href:''
  }catch{return ''}
}
export function videoURL(value){
  try{
    const u=new URL(value)
    if(u.protocol==='https:'&&!u.username&&!u.password&&/\.(?:mp4|mkv|webm|m3u8|ogv|mov|m4v)$/i.test(u.pathname))return u.href
  }catch{}
  return ''
}

// Browser-only embeds. Never fetch these URLs as media or accept arbitrary queries.
export function browserPlayer(raw){
  if(typeof raw!=='string'||raw.length>512)return ''
  if(/^https:\/\/mload\.cam\/\?v=[a-zA-Z0-9_-]{5,48}$/.test(raw))return raw
  if(/^https:\/\/uqload\.vc\/e\/([a-z0-9]{12})(?:\?strm\d+\.uqload\.vc\/i\/\d+\/\d+\/\1)?$/.test(raw))return raw
  return embedURL(raw)
}

// Navigation is reserved for an exact episode or a movie player, never a site landing page.
export function sameTabVideo(links,key){
  for(const raw of links){
    const checked=embedURL(raw)
    if(!checked)continue
    const u=new URL(checked)
    if(u.hostname!=='vixsrc.to')continue
    const match=u.pathname.match(/^\/tv\/\d+\/(\d+)\/(\d+)\/?$/)
    if(match&&key==='S'+Number(match[1])+' E'+Number(match[2]))return u.href
    if(!key&&u.pathname.startsWith('/movie/'))return u.href
  }
  return ''
}
