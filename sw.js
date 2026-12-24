// Streams, account data and the staff area always use the network.
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.mode!=='navigate'||url.origin!==location.origin||url.pathname!=='/')return
  event.respondWith(fetch(request).catch(()=>new Response(
    '<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Aura TV</title><body style="background:#090918;color:white;font:18px system-ui;text-align:center;padding:15vh 5vw"><h1>Aura TV</h1><p>Per guardare film e dirette serve una connessione.</p><a style="color:#ff95ca" href="/">Riprova</a></body></html>',
    {headers:{'Content-Type':'text/html;charset=utf-8'}})))
})
