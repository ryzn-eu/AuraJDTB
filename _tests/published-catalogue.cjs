// Public read-only smoke check, no demo streams or submissions.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
 try{
  const p=await b.newPage({viewport:{width:1440,height:1010},acceptDownloads:false})
  p.setDefaultTimeout(25000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto('https://www.auratv.it/',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>document.querySelectorAll('#catalog .tile').length>0)
  const result=await p.evaluate(async()=>{
    const titles=values.filter(i=>!additions.get(i).station&&!additions.get(i).child)
    const home=[feature[slide],...Array.from(document.querySelectorAll('.rail [data-film]'),e=>+e.dataset.film)]
    const unique=new Set(home.map(i=>fold(films[i][0]))).size
    const failures=[]
    let loaded=0,images=0,episodes=0
    const queue=[...titles]
    async function check(){
      while(queue.length){
        const i=queue.shift(),m=additions.get(i)
        try{
          const cover=new Image()
          cover.src=m.poster
          await cover.decode()
          if(!cover.naturalWidth)throw Error('copertina')
          images++
          const listing=await titleData(i)
          updateInfo(i,listing)
          if(!m.labels.length&&!listing.streams?.length)throw Error('elenco assente')
          if(m.labels.length!==new Set(m.labels).size)throw Error('episodi ripetuti')
          episodes+=m.labels.length
          loaded++
        }catch(e){failures.push([m.title,e.message])}
      }
    }
    await Promise.all([check(),check(),check()])
    return {titles:titles.length,home:home.length,unique,images,loaded,episodes,failures}
  })
  console.log(result)
  assert.equal(result.home,result.unique)
  assert.deepEqual(result.failures,[])
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
