import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'

const template=JSON.parse(readFileSync(new URL('./manifest.json',import.meta.url)))
export const extensionId=createHash('sha256').update(Buffer.from(template.key,'base64')).digest('hex')
 .slice(0,32).replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)))

// The preview hostname comes from the Cloud launcher, never an HTTP header.
export function extensionZip(parent,host){
 if(host&&!/^[a-z0-9]+--3000--preview\.chatgpt\.site$/.test(host))throw Error('Host di anteprima non valido')
 const manifest=structuredClone(template)
 if(host)manifest.externally_connectable.matches=['https://'+host+'/*']
 const files={
  'manifest.json':JSON.stringify(manifest,null,2)+'\n',
  'rientro.js':readFileSync(new URL('./rientro.js',import.meta.url)),
  'aura.png':readFileSync(new URL('../../assets/icon-192.png',import.meta.url))
 }
 const dir=mkdtempSync(join(parent,'auratv-'))
 try{
  for(const [name,body] of Object.entries(files))writeFileSync(join(dir,name),body)
  return execFileSync('zip',['-q','-X','-',...Object.keys(files)],{cwd:dir})
 }finally{
  for(const name of Object.keys(files))try{unlinkSync(join(dir,name))}catch{}
  rmdirSync(dir)
 }
}
