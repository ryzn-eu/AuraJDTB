const {chromium,devices}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   for(const device of ['Pixel 7','iPhone 13']){
     const p=await b.newPage(devices[device])
     await p.setContent(fs.readFileSync('index.html','utf8').replace(/<script[\s\S]*?<\/script>/g,''))
     await p.addScriptTag({path:'install.js'})
     const control=p.locator('[data-install-app]')
     await control.click()
     assert.match(await p.locator('.installHint').innerText(),device==='Pixel 7'?/menu/:/Condividi/)
     await p.evaluate(()=>{
       window.called=0
       const event=new Event('beforeinstallprompt',{cancelable:true})
       Object.assign(event,{prompt:async()=>window.called++,userChoice:Promise.resolve({outcome:'accepted'})})
       dispatchEvent(event)
       document.body.append(document.querySelector('#cinemaApp').content)
       document.getElementById('welcome').remove()
       document.getElementById('control').showModal()
     })
     assert.equal(await control.innerText(),'Installa Aura TV')
     assert.equal(await p.evaluate(()=>window.called),0)
     await control.click()
     assert.equal(await p.evaluate(()=>window.called),1)
     await p.evaluate(()=>dispatchEvent(new Event('appinstalled')))
     assert(await control.isHidden())
     console.log('PASS',device)
     await p.close()
   }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
