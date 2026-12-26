import {bodyText} from './catalog.mjs'
import {browserPlayer} from '../players.mjs'

// Read the first media field from the provider's public player configuration.
// The base-36 dictionary is data. Never run downloaded scripts or modify the URL.
export function playlist(html,id){
  if(!/^[a-z0-9]{12}$/.test(id))return ''
  const accept=value=>{
    if(!value||value.length>2048)return ''
    try{
      const url=new URL(value)
      if(!/^https:\/\/strm\d+\.uqload\.vc\/hls2\/\d+\/\d+\/[a-z0-9]{12}_o\/master\.m3u8(?:\?|$)/.test(value)||
         url.hash||!url.pathname.endsWith('/'+id+'_o/master.m3u8'))return ''
      return value
    }catch{return ''}
  }
  for(const block of html.split('<script').slice(1,80)){
    const script=block.split('</script>',1)[0]
    if(!script.includes('m3u8')||script.length>64000)continue
    let fields=script
    const packed=script.match(/return p\}\('(.{1,16000})',36,(\d{1,4}),'([^'\n]{1,30000})'\.split\('\|'\)/)
    if(packed){
      const words=packed[3].split('|')
      if(words.length!==Number(packed[2]))continue
      fields=packed[1].slice(0,2048).replace(/\b[a-z0-9]{1,3}\b/g,k=>k.length>1&&k.startsWith('0')?k:words[parseInt(k,36)]||k)
    }
    const match=fields.match(/\bsources\s*:\s*\[\s*\{\s*file\s*:\s*"([^"]+)"/)
    const result=accept(match?.[1])
    if(result)return result
  }
  return ''
}

// Only a Play gesture requests the normal embed form for a published catalog item.
// No arbitrary destination, forwarded cookies, media proxy or cached playback links.
export async function playback(data,origin){
  if(!data.embeds?.length||data.streams?.length)return data
  const link=data.embeds.find(value=>browserPlayer(value)&&value.startsWith('https://uqload.vc/e/'))
  if(!link)return {...data,playbackStatus:'no-provider'}
  const id=new URL(link).pathname.slice(3)
  const options={credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)}
  try{
    const entry=await fetch(link,options)
    if(!entry.ok){await entry.body?.cancel();return {...data,unavailable:true}}
    const page=await bodyText(entry,64000)
    if(/under maintenance/i.test(page))return {...data,maintenance:true}
    const markup=page.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
    if(!/<form\b[^>]*action="\/dl"[^>]*method="POST"/i.test(page)||
       !/name="op" value="embed"/.test(page)||!page.includes('name="file_code"')||
       /captcha|challenge-form|type="password"/i.test(markup)||
       /<input\b(?![^>]*name="(?:op|auto|file_code|referer)")/i.test(markup))return {...data,playbackStatus:'no-play-form'}
    const body=new URLSearchParams({op:'embed',file_code:id,auto:'1',referer:origin+'/'})
    const response=await fetch('https://uqload.vc/dl',{...options,method:'POST',body})
    if(!response.ok){await response.body?.cancel();return {...data,unavailable:true}}
    const html=await bodyText(response,300000)
    if(/the system is under maintenance/i.test(html))return {...data,maintenance:true}
    const stream=playlist(html,id)
    if(stream)return {...data,streams:[stream],playbackStatus:'ready'}
    return {...data,playbackStatus:html.includes('m3u8')?'unsupported-playlist':'no-playlist'}
  }catch{return {...data,unavailable:true}}
}
