// Aura TV only. Never accept a destination from a caller or relay audio/video.
const slug = '76639a48-3792-464d-b309-66497d7ccd54'
const channel = 'https://beamstream.gg/' + slug

export function broadcast(html) {
  const block = html.match(/<script\s+type="application\/json"\s+id="h">([\s\S]*?)<\/script>/i)
  if (!block) throw Error('missing metadata')
  const root = JSON.parse(block[1])
  const row = root.channels.items.find(item => item.slug === slug)
  if (!row || !Object.hasOwn(root['channel-streams'], row.id)) throw Error('unknown channel')
  const stream = root['channel-streams'][row.id]
  if (stream === null || stream.endedAt != null) return {live:false}
  const id = stream.playback?.horizontal
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw Error('missing playback ID')
  return {live:true, id}
}

const headers = {'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'}
export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/status') return new Response('Not found',{status:404})
    if (request.method !== 'GET') return new Response(null,{status:405,headers:{Allow:'GET'}})
    const key = new Request(new URL('/status', request.url))
    const cached = await caches.default.match(key)
    if (cached) return cached
    try {
      const response = await fetch(channel, {redirect:'error',headers:{Accept:'text/html','Cache-Control':'no-cache'},signal:AbortSignal.timeout(6000)})
      if (!response.ok || !response.body) throw Error('channel unavailable')
      const reader=response.body.getReader(), chunks=[]
      let size=0
      for (;;) {
        const {value,done}=await reader.read()
        if (done) break
        size+=value.length
        if (size>524288) {await reader.cancel();throw Error('response too large')}
        chunks.push(value)
      }
      const result=broadcast(await new Blob(chunks).text())
      const reply=Response.json(result,{headers:{...headers,'Cache-Control':'public, max-age=10'}})
      ctx.waitUntil(caches.default.put(key,reply.clone()))
      return reply
    } catch (error) {
      console.warn({event:'channel_unavailable',type:error.name})
      return Response.json({live:null},{status:503,headers:{...headers,'Cache-Control':'no-store'}})
    }
  }
}
