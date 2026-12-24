import assert from 'node:assert/strict'
import {test} from 'node:test'
import {broadcast} from '../_worker/status.mjs'
const slug='76639a48-3792-464d-b309-66497d7ccd54'
const id='a'.repeat(32)
const html=(stream,channel=slug)=>'<script type="application/json" id="h">'+JSON.stringify({
  channels:{items:[{id:'12',slug:channel}]},'channel-streams':{'12':stream}
})+'</script>'
test('only return an active broadcast ID on the configured channel',()=>{
  const stream={endedAt:null,playback:{horizontal:id}}
  assert.deepEqual(broadcast(html(stream)),{live:true,id})
  assert.deepEqual(broadcast(html(null)),{live:false})
  assert.deepEqual(broadcast(html({...stream,endedAt:123})),{live:false})
  assert.throws(()=>broadcast(html(stream,'different-channel')))
  assert.throws(()=>broadcast(html({...stream,playback:{horizontal:'../'+id}})))
  assert.throws(()=>broadcast('<body>Temporarily unavailable</body>'))
})
