import {createServer,type IncomingMessage,type ServerResponse} from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import {extname} from 'node:path'
import {isIP} from 'node:net'
import {promisify} from 'node:util'
import {gzip} from 'node:zlib'
const compress=promisify(gzip)
import {app} from './server'
import {deliver} from './core'
import {mediaTicket} from './storage'
import {rows} from '../../../packages/runtime/src/db'
import {redis} from '../../../packages/runtime/src/queue'
import {env,path} from '../../../packages/runtime/src/env'
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ktx2':'image/ktx2','.wasm':'application/wasm'}
const files=new Map<string,{content:Buffer,type:string,compressed?:Buffer}>()
const dist=path('apps/web/dist')
async function load(name:string){
 const type=types[extname(name)]
 if(!type)throw Error('Unknown file type')
 const source=await readFile(path(dist,name))
 const content=name.endsWith('.html')?Buffer.from(source.toString().replace('<base href="/">','<base href="/andun/">')):source
 if(name.endsWith('.js')&&/Andun!2026|开发快捷登录|DEEPSEEK_API_KEY/.test(content.toString()))throw Error('Development bundle refused')
 const compressed=/\.(js|html|css|svg)$/.test(name)?await compress(content,{level:7}):undefined
 files.set('/'+name,{content,type,compressed})
}
async function preload(){
 const names=['student.html','teacher.html','admin.html','mark.svg','sw.js','patrol.jpg','control.jpg']
 const [assets,packed]=await Promise.all(['assets','packed'].map(dir=>readdir(path(dist,dir),{withFileTypes:true})))
 for(const f of assets)if(f.isFile()&&/^[\w.-]+-[\w-]+\.(?:js|css|wasm)$/.test(f.name))names.push('assets/'+f.name)
 for(const f of packed)if(f.isFile()&&/^(?:(?:plant|control|inspector)\.glb|(?:steel|floor)\.ktx2)$/.test(f.name))names.push('packed/'+f.name)
 for(const dir of ['visual','visual/equip'])for(const file of await readdir(path(dist,dir)))if(/^[\w-]+\.webp$/.test(file))names.push(dir+'/'+file)
 await Promise.all(names.map(load))
 for(const page of ['student','teacher','admin']){
 const resources=[...files.get('/'+page+'.html')!.content.toString().replace('<base href="/andun/">','').matchAll(/(?:src|href)="\.?(\/[^"]+)"/g)]
 if(!resources.length||resources.some(x=>!files.has(x[1])))throw Error('Incomplete build')
 }
}
function fail(res:ServerResponse,status:number,message='资源不可用'){
 res.writeHead(status,{'content-type':'application/json; charset=utf-8'}).end(JSON.stringify({message}))
}
const maxImage=5*1024*1024
async function media(req:IncomingMessage,res:ServerResponse,key:string){
 const method=req.method
 if(method!=='PUT'&&method!=='GET')return fail(res,405)
 const record=await redis.get(mediaTicket(key))
 if(!record)return fail(res,404)
 const ticket=JSON.parse(record)
 const target=new URL(ticket.signed)
 if(method!==ticket.method||target.origin!==new URL(env.S3_ENDPOINT).origin||!target.pathname.startsWith('/'+env.S3_BUCKET+'/')||!(/^\/[^/]+\/(evidence|staging)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(target.pathname)||method==='GET'&&/^\/[^/]+\/knowledge\/[a-f0-9]{64}\.webp$/.test(target.pathname)))return fail(res,403)
 const init:RequestInit={method,redirect:'error',signal:AbortSignal.timeout(20000)}
 if(method==='PUT'){
 if(req.headers['content-type']!=='image/jpeg')return fail(res,415)
 if(Number(req.headers['content-length'])>maxImage)return fail(res,413)
 const chunks:Buffer[]=[]
 let size=0
 for await(const chunk of req){size+=chunk.length;if(size>maxImage)return fail(res,413);chunks.push(chunk)}
 const img=Buffer.concat(chunks)
 if(img.length<4||img.readUInt16BE(0)!==0xffd8||img.readUInt16BE(img.length-2)!==0xffd9)return fail(res,415)
 if(!await redis.del(mediaTicket(key)))return fail(res,410)
 init.body=new Uint8Array(img)
 init.headers={'content-type':'image/jpeg'}
 }
 const result=await fetch(target,init)
 if(!result.ok||Number(result.headers.get('content-length'))>maxImage){await result.body?.cancel();return fail(res,502,'图片存储请求失败')}
 if(method==='PUT'){await result.body?.cancel();res.writeHead(204).end();return}
 const data=Buffer.from(await result.arrayBuffer())
 res.writeHead(200,{'content-type':target.pathname.endsWith('.webp')?'image/webp':'image/jpeg','content-length':data.length}).end(data)
}
const limits=new Map<string,number>()
let windowStart=0
function allow(req:IncomingMessage,name:string){
 const now=Date.now()
 if(now-windowStart>=60000){limits.clear();windowStart=now}
 const addr=String(req.headers['x-forwarded-for']||'').split(',').at(-1)?.trim()||''
 const ip=isIP(addr)?addr:req.socket.remoteAddress
 const category=name==='/api/auth/login'?'login':name.endsWith('/stream')?'stream':'api'
 const key=category+':'+ip
 const count=(limits.get(key)??0)+1
 if(limits.size>20000&&!limits.has(key))return false
 limits.set(key,count)
 return count<=(category==='login'?20:category==='stream'?60:600)
}
async function route(req:IncomingMessage,res:ServerResponse){
 const name=(req.url??'').split('?')[0]
 const host=req.headers.host??''
 const proto=String(req.headers['x-forwarded-proto']??'').split(',').at(-1)?.trim()
 if(!['localhost:4288','127.0.0.1:4288'].includes(host)||proto){
 if(!process.env.ANDUN_PUBLIC_HOST||host!==process.env.ANDUN_PUBLIC_HOST)return fail(res,421)
 if(proto!=='https'){
 if(proto==='http'&&(req.method==='GET'||req.method==='HEAD')){res.writeHead(308,{location:'https://'+host+(req.url??'/')}).end();return}
 return fail(res,403,'请使用 HTTPS 访问')
 }
 res.setHeader('strict-transport-security','max-age=86400')
 }
 res.setHeader('cache-control','private,no-store')
 res.setHeader('referrer-policy','no-referrer')
 res.setHeader('x-content-type-options','nosniff')
 res.setHeader('x-frame-options','DENY')
 res.setHeader('x-robots-tag','noindex, nofollow, noarchive')
 res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=()')
 res.setHeader('content-security-policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
 if(req.headers['sec-fetch-site']==='cross-site'&&!['GET','HEAD'].includes(req.method??''))return fail(res,403)
 if(name==='/'||name==='/index.html'){res.writeHead(302,{location:'./student.html'}).end();return}
 const page=name.match(/^\/(student|teacher|admin)\//)?.[1]
 const file=files.get(name==='/login'?'/student.html':page?'/'+page+'.html':name)
 if(file){
 if(req.method!=='GET'&&req.method!=='HEAD')return fail(res,405)
 if(name.startsWith('/assets/'))res.setHeader('cache-control','public,max-age=31536000,immutable')
 const encoded=file.compressed&&/\bgzip\b/.test(req.headers['accept-encoding']??'')?file.compressed:undefined
 if(file.compressed)res.setHeader('vary','Accept-Encoding')
 if(encoded)res.setHeader('content-encoding','gzip')
 const body=encoded??file.content
 res.writeHead(200,{'content-type':file.type,'content-length':body.length}).end(req.method==='HEAD'?undefined:body)
 return
 }
 if(!allow(req,name))return fail(res,429,'访问频繁，请稍后再试')
 if(/^\/media\/[0-9a-f-]{36}$/.test(name))return media(req,res,name.slice(7))
 if(!/^\/api\/(?:student|teacher|admin|auth)\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(name))return fail(res,404)
 if(!['GET','POST','PATCH','DELETE'].includes(req.method??''))return fail(res,405)
 if(name.startsWith('/api/admin/eval-suite/'))return fail(res,403,'公网体验环境不开放本地评测及报告')
 if(req.method!=='GET'&&!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415)
 app.routing(req,res)
}
export async function serve(){
 if(process.env.ANDUN_PUBLIC!=='1'||process.env.NODE_ENV!=='production'||!/^andun-public-[a-f0-9]{12}$/.test(env.S3_BUCKET)||process.env.ANDUN_QUEUE_PREFIX!==env.S3_BUCKET||env.JWT_SECRET.length<48)throw Error('Public profile required')
 const [user]=await rows('select current_user as name,current_database() as db')
 const suffix=env.S3_BUCKET.slice(-12)
 if(user.name!=='andun_app_'+suffix||user.db!=='andun_public_'+suffix)throw Error('Database isolation required')
 await Promise.all([app.ready(),preload(),redis.ping()])
 const recover=async()=>{for(const item of await rows('select * from delivery order by created_at'))await deliver(item)}
 redis.on('ready',()=>recover().catch(()=>console.error('QUEUE_RECOVERY_FAILED')))
 await recover()
 const server=createServer({requestTimeout:30000,headersTimeout:10000},(req,res)=>{route(req,res).catch(()=>{if(res.headersSent)res.destroy();else fail(res,503,'服务暂不可用')})})
 server.maxConnections=256
 server.listen(4288,'127.0.0.1',()=>console.log('Public frontend ready on 127.0.0.1:4288'))
 return server
}
