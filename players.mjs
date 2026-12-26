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

// A verification page is never passed to <video> or counted as a play.
export function verificationURL(value){
  if(typeof value!=='string'||value.length>512)return ''
  return /^https:\/\/safego\.cc\/safe\.php\?url=[A-Za-z0-9+/%_-]+={0,2}$/.test(value)?value:''
}
