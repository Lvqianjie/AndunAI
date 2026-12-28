import {readdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {basename} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=resolve('apps/web/dist/assets')
const files=await readdir(root)
const js=files.filter(x=>x.endsWith('.js'))
assert(js.length>=3)
assert(js.some(x=>x.startsWith('teacher-')))
assert(js.some(x=>x.startsWith('admin-')))
const text=await Promise.all(js.map(x=>readFile(resolve(root,x),'utf8')))
assert(text.some(x=>x.includes('教师复核')))
assert(text.some(x=>x.includes('AI 工作流配置')))
const manifest=JSON.parse(await readFile('apps/web/dist/.vite/manifest.json','utf8'))
for(const role of ['student','teacher','admin']){
 const visited=new Set()
 function inspect(key){
 if(visited.has(key))return
 visited.add(key)
 const m=manifest[key]
 assert(m,key)
 if(m.isEntry)assert.equal(m.name,role)
 if(role==='student')assert(!/AI 工作流配置|["\']教师复核["\']|题本校验与发布|\/api\/(?:admin|teacher)\/|hazards\/inspection-cases|kb\/visual-examples/.test(text[js.indexOf(basename(m.file))]))
 for(const k of [...m.imports??[],...m.dynamicImports??[]])inspect(k)
 }
 inspect(role+'.html')
}
const packed=JSON.parse(await readFile('apps/web/dist/packed/inventory.json','utf8'))
assert.equal(packed.length,5)
await Promise.all(packed.map(async p=>{
 const bytes=await readFile('apps/web/dist/packed/'+p.file)
 assert.equal('sha256:'+createHash('sha256').update(bytes).digest('hex'),p.sha256)
 if(p.file.endsWith('.glb')){
 const body=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
 assert(body.extensionsRequired.includes('KHR_draco_mesh_compression'))
 assert.equal(body.materials.filter(x=>x.extensions?.EXT_materials_bump).length,p.preserved_bump_maps)
 assert.equal(body.materials.length,p.materials)
 }else assert.equal(bytes.subarray(1,7).toString(),'KTX 20')
}))
const integrity=JSON.parse(await readFile('apps/web/public/asset-integrity.json','utf8'))
const knowledge=JSON.parse(await readFile('packages/skills-registry/kb/manifest.json','utf8'))
assert.equal(integrity.version,'v1.1')
assert.equal(integrity.assets.length,3)
for(const asset of integrity.assets){
 const name=basename(asset.path)
 assert.equal(asset.path,'/assets/'+name)
 const sourcePath='docs/乙醇外输实训_V1.1/模型/'+name
 const source=knowledge.files.find(x=>x.path===sourcePath)
 assert(source)
 const sourceBytes=await readFile(sourcePath)
 const publicBytes=await readFile(resolve('apps/web/public',asset.path.slice(1)))
 const builtBytes=await readFile(resolve('apps/web/dist',asset.path.slice(1)))
 const digest='sha256:'+createHash('sha256').update(sourceBytes).digest('hex')
 assert.equal(digest,source.sha256)
 assert.equal(digest,asset.sha256)
 assert.equal(sourceBytes.length,source.bytes)
 assert.equal(sourceBytes.length,asset.bytes)
 assert.equal(createHash('sha256').update(publicBytes).digest('hex'),digest.slice(7))
 assert.equal(createHash('sha256').update(builtBytes).digest('hex'),digest.slice(7))
}
console.log(JSON.stringify({bundles:js.length,studentIsolation:'separate html entrypoints'}))
