// Only explicit player routes. No arbitrary pages, intermediary links or tracking parameters.
const players=new Map([
  ['vixsrc.to',/^\/(?:tv\/\d+\/\d+\/\d+|movie\/\d+)\/?$/],
  ['mixdrop.to',/^\/(?:e|f)\/[a-z\d_-]+\/?$/i],
  ['mixdrop.ag',/^\/(?:e|f)\/[a-z\d_-]+\/?$/i],
  ['maxstream.video',/^\/(?:embed-)?[a-z0-9]{12}(?:\.html)?\/?$/i],
  ['deltabit.co',/^\/embed-[a-z0-9]{12}\.html$/i],
  ['mixdrop.co',/^\/(?:e|f)\/[a-z\d_-]+\/?$/i],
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
    if(u.protocol==='https:'&&!u.username&&!u.password&&/\.(?:mp4|mkv|webm|m3u8|mpd|ogv|mov|m4v)$/i.test(u.pathname))return u.href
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

// This official click-to-play page is distinct from a media URL.
export function embeddedFilm(value){
 const page=browserPlayer(value)
 return page.startsWith('https://uqload.vc/e/')?page:''
}

// A top-level player may only open the movie or the requested episode.
// A TV show never falls back to a movie or to the provider's default episode.
export function matchedVix(value,key=''){
 const page=embedURL(value)
 if(!key)return /^https:\/\/vixsrc\.to\/movie\/[1-9]\d*\/?$/.test(page)?page:''
 const tv=page.match(/^https:\/\/vixsrc\.to\/tv\/[1-9]\d*\/(\d+)\/(\d+)\/?$/)
 return tv&&key==='S'+Number(tv[1])+' E'+Number(tv[2])?page:''
}
