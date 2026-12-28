import {readdir,readFile,writeFile} from 'node:fs/promises'
import {resolve,relative} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const roots=['packages/skills-registry/kb','docs/乙醇外输实训_V1.1/模型']
const list=[]
const digest=data=>'sha256:'+createHash('sha256').update(data).digest('hex')
const dest='packages/skills-registry/kb/manifest.json'
async function add(p){const data=await readFile(p);list.push({path:relative('.',p).replaceAll('\\','/'),sha256:digest(data),bytes:data.length})}
async function walk(dir){
 await Promise.all((await readdir(dir,{withFileTypes:true})).map(async item=>{
 const p=resolve(dir,item.name)
 if(item.isDirectory())await walk(p)
 else if(p!==resolve(dest))await add(p)
 }))
}
await Promise.all([...roots.map(walk),add('docs/工艺设备巡检要点.pdf')])
list.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
const manifest={version:'kb-1.4',policy:'prompt-only-no-vector',hash:digest(JSON.stringify(list)),files:list}
if(process.argv.includes('--check'))assert.deepEqual(JSON.parse(await readFile(dest,'utf8')),manifest)
else await writeFile(dest,JSON.stringify(manifest,null,2)+'\n')
console.log(JSON.stringify({files:list.length,hash:manifest.hash}))
