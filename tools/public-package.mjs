import {cp,readFile,readdir,mkdir,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'
const tag=process.argv[2]
assert(/^[a-z0-9-]{4,40}$/.test(tag))
const out=join('.run','public','release-'+tag)
await mkdir(dirname(out),{recursive:true})
await mkdir(out)
const deps=['@aws-sdk/client-s3','@aws-sdk/s3-request-presigner','bullmq','dotenv','fastify','ioredis','p-limit','pg','sharp','tsx','zod']
const dependencies=Object.fromEntries(await Promise.all(deps.map(async name=>{
 const pkg=JSON.parse(await readFile('node_modules/'+name+'/package.json','utf8'))
 assert.equal(pkg.name,name)
 return [name,pkg.version]
})))
await writeFile(join(out,'package.json'),JSON.stringify({name:'andun-service',private:true,type:'module',dependencies},null,2))
const lock=JSON.parse(await readFile('deploy/service-lock.json','utf8'))
assert.deepEqual(lock.packages[''].dependencies,dependencies)
await cp('deploy/service-lock.json',join(out,'package-lock.json'))
const files=['tsconfig.json','docs/codex/02_DATABASE.sql','tools/db.ts','tools/public-init.ts','tools/public-serve.ts']
async function select(dir,pattern){
 const entries=await readdir(dir,{recursive:true,withFileTypes:true})
 for(const e of entries){
 const path=join(e.parentPath,e.name)
 assert(!e.isSymbolicLink())
 if(e.isFile()&&pattern.test(e.name)&&!e.name.startsWith('.'))files.push(path)
 }
}
await Promise.all([
 ...['apps/api','apps/ai-worker','packages/runtime','packages/sim-engine','packages/shared-schema','packages/skills-registry'].map(dir=>select(dir+'/src',/\.ts$/)),
 ...['coach','grader','common','kb'].map(dir=>select('packages/skills-registry/'+dir,/\.(md|txt|json|yaml|png|jpg)$/)),
 select('apps/web/dist/visual',/\.webp$/),
 select('apps/web/dist/assets',/^[\w.-]+-[\w-]+\.(js|css|wasm)$/),
 select('apps/web/dist/packed',/^(?:(?:plant|control|inspector)\.glb|(?:floor|steel)\.ktx2)$/)
])
for(const file of ['student.html','teacher.html','admin.html','sw.js','mark.svg','patrol.jpg','control.jpg'])files.push('apps/web/dist/'+file)
await Promise.all(files.map(async file=>{
 assert(!/(?:\.env|\.pem|accounts\.txt|runtime\.json|\.git|\.map$)/i.test(file))
 const dest=join(out,file)
 await mkdir(dirname(dest),{recursive:true})
 await cp(file,dest)
}))
console.log('Production package ready',files.length,'files')
