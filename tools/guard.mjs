import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {parse} from '@typescript-eslint/parser'
import YAML from 'yaml'
import postcss from 'postcss'
import assert from 'node:assert/strict'
const read=f=>readFile(f,'utf8')
const specs=JSON.parse(await read('spec-hashes.json'))
assert.equal(Object.keys(specs).length,7)
await Promise.all(Object.entries(specs).map(async ([p,h])=>assert.equal(createHash('sha256').update(await readFile(p)).digest('hex'),h,p)))
const compose=YAML.parse(await read('compose.yaml'))
const topology={postgres:[5432,'db:/var/lib/postgresql/data','postgres:16-alpine'],redis:[6379,'queue:/data','redis:7-alpine'],minio:[9000,'objects:/data','minio/minio:RELEASE.2025-09-07T16-13-09Z']}
assert.deepEqual(Object.keys(compose.services).sort(),Object.keys(topology).sort())
assert.deepEqual(compose.networks,{private:{internal:true}})
assert.deepEqual(compose.volumes,{db:{},queue:{},objects:{}})
assert(!compose.include)
for(const [name,[port,mount,image]] of Object.entries(topology)){
 const s=compose.services[name]
 assert.deepEqual(s.ports,['127.0.0.1:'+port+':'+port])
 assert.equal(s.image,image)
 assert.deepEqual(s.networks,['private'])
 assert.deepEqual(s.volumes,[mount])
 assert(s.healthcheck.test.length>1 && !s.healthcheck.disable && s.healthcheck.interval && s.healthcheck.retries)
 assert(Object.keys(s).every(k=>['image','ports','networks','command','volumes','healthcheck','environment'].includes(k)))
}
let count=0
async function scan(dir){
 const items=await readdir(dir,{withFileTypes:true})
 await Promise.all(items.map(async item=>{
 if(['.git','docs','node_modules','dist','.run','coverage','.vite'].includes(item.name))return
 const path=dir+'/'+item.name
 if(item.isDirectory())return scan(path)
 if(!item.isFile())return
 if(path.endsWith('.css'))postcss.parse(await read(path)).walkComments(()=>assert.fail(path))
 if(/\.(html|svg)$/.test(path))assert(!(await read(path)).includes('<!--'),path)
 if(!/\.[cm]?[jt]sx?$/.test(path))return
 const tree=parse(await read(path),{sourceType:'module',filePath:path,comment:true,jsx:true})
 count++
 assert(!tree.comments.length,path+' comments')
 function visit(n){
 if(!n || typeof n!=='object')return
 if(n.type==='WhileStatement'||n.type==='DoWhileStatement'||n.type==='ForStatement'&&!n.test)assert.fail(path+' spin')
 if(n.type==='Identifier'&&/^(?:setInterval|.*Sync|Atomics)$/.test(n.name))assert.fail(path+' '+n.name)
 if(n.type==='Literal'&&typeof n.value==='string'){
 const v=n.value
 if(path.startsWith('./packages/'))assert(!/(^|\/)apps\//.test(v),path)
 if(path.includes('/sim-engine/src/')&&n.parent?.type==='ImportDeclaration')assert(!/pg|redis|http|react/.test(v))
 }
 for(const [key,child] of Object.entries(n)) if(!['parent','loc','range','tokens','comments'].includes(key))visit(child)
 }
 for (const n of tree.body) if(n.type==='ImportDeclaration'&&path.includes('/sim-engine/src/'))assert(/^(\.|@andun\/shared-schema|zod)/.test(n.source.value),path)
 visit(tree)
 }))
}
await scan('.')
console.log('AST',count,'files; 7 specifications and deployment topology verified')
