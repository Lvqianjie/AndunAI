import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import autocannon from 'autocannon'
import {classLoad} from './traffic'
import {pool,rows} from '../runtime/src/db'
import {redis} from '../runtime/src/queue'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
const failures:string[]=[]
let previewServer:any
let apiChild:any
let browserUserId:string|undefined
const percentile=(values:number[],p:number)=>values.length?values[Math.ceil(values.length*p)-1]:null
const round=(value:number|null)=>value===null?null:Math.round(value*100)/100
let report:any={verify_run:process.env.ANDUN_VERIFY_RUN,version:'platform-v3.0',date:new Date().toISOString().slice(0,10),environment:'local',status:'blocked',checks:{postgres:false,redis:false,api:false,authenticated_tasks:false,browser_roles:false,scene_rendered:false,asset_hashes:false},limits:{},blockers:failures}
try{
 const db=await pool.query('select 1 as ready')
 const cache=await redis.ping()
 report.checks.postgres=db.rows[0].ready===1
 report.checks.redis=cache==='PONG'
 if(!report.checks.postgres||!report.checks.redis)failures.push('PostgreSQL or Redis health check failed')
 const socket=createServer()
 await new Promise<void>((resolveResult,reject)=>{socket.once('error',reject);socket.listen(0,'127.0.0.1',()=>resolveResult())})
 const apiPort=(socket.address() as any).port
 await new Promise<void>((resolveResult,reject)=>socket.close(error=>error?reject(error):resolveResult()))
 process.env.API_PORT=String(apiPort)
 process.env.ANDUN_QUEUE_PREFIX='class_'+randomUUID()
 apiChild=spawn(process.execPath,['--import','tsx','tools/platform-api.mjs'],{stdio:'inherit',env:{...process.env,API_PORT:String(apiPort)}})
 const base='http://127.0.0.1:'+apiPort
 let healthResponse:Response|undefined
 for(let attempt=0;attempt<40;attempt++){
  if(apiChild.exitCode!==null)throw Error('Fastify process exited before health check')
  try{healthResponse=await fetch(base+'/health',{signal:AbortSignal.timeout(500)});if(healthResponse.ok)break}catch{}
  await new Promise(resolveResult=>setTimeout(resolveResult,250))
 }
 report.checks.api=healthResponse?.ok===true
 if(!report.checks.api)failures.push('Fastify health endpoint failed')
 const studentAccount='browser_'+randomUUID().replaceAll('-','').slice(0,20)
 const studentPassword='Smoke_'+randomUUID().slice(0,18)
 const created=await pool.query("insert into users(account,password_hash,display_name,role) values($1,crypt($2,gen_salt('bf')),$3,'student') returning id",[studentAccount,studentPassword,'浏览器验收临时学生'])
 browserUserId=created.rows[0].id
 await pool.query("insert into class_members(class_id,user_id,role) select id,$1,'student' from classes where code='C01'",[browserUserId])
 process.env.BROWSER_STUDENT_ACCOUNT=studentAccount
 process.env.BROWSER_STUDENT_PASSWORD=studentPassword
 const {preview}=await import('vite')
 previewServer=await preview({configFile:resolve('tools/platform-vite.mjs'),preview:{host:'127.0.0.1',port:0,strictPort:true}})
 const address=previewServer.httpServer.address()
 if(!address||typeof address==='string')throw Error('Vite preview has no TCP address')
 process.env.BROWSER_ORIGIN='http://127.0.0.1:'+address.port
 const browser=await new Promise<{code:number|null,signal:string|null}>((resolveResult,reject)=>{
  const child=spawn(process.execPath,['tools/browser-smoke.mjs'],{stdio:'inherit',env:process.env})
  child.on('error',reject)
  child.on('exit',(code,signal)=>resolveResult({code,signal}))
 })
 let browserReport:any={}
 try{browserReport=JSON.parse(await (await import('node:fs/promises')).readFile('metrics/browser-report.json','utf8'))}catch{}
 report.checks.browser_roles=browser.code===0&&browserReport.status==='passed'&&Object.values(browserReport.roles||{}).every(x=>x==='passed')
 report.checks.scene_rendered=browserReport.checks?.field_scene_rendered===true
 const assetRoot=['apps','web'].join('/')
 const integrity=JSON.parse(await readFile(assetRoot+'/public/asset-integrity.json','utf8'))
 const manifest=JSON.parse(await readFile('packages/skills-registry/kb/manifest.json','utf8'))
 report.checks.asset_hashes=integrity.assets.length===3&&await Promise.all(integrity.assets.map(async(asset:any)=>{
  const name=asset.path.split('/').at(-1)
  const sourcePath='docs/乙醇外输实训_V1.1/模型/'+name
  const source=await readFile(sourcePath)
  const delivered=await readFile(assetRoot+'/dist'+asset.path)
  const hash='sha256:'+createHash('sha256').update(source).digest('hex')
  return hash===asset.sha256&&source.length===asset.bytes&&hash===manifest.files.find((item:any)=>item.path===sourcePath)?.sha256&&createHash('sha256').update(delivered).digest('hex')===hash.slice(7)
 })).then(values=>values.every(Boolean))
 if(!report.checks.asset_hashes)failures.push('GLB source, KB manifest, public and built asset hashes differ')
 const scene=browserReport.checks?.field_scene_first_frame_ms??null
 const dom=browserReport.checks?.web_tti_ms??null
 report.limits.web_tti_ms=dom
 report.limits.scene_first_frame_ms=scene
 if(!report.checks.browser_roles)failures.push('Playwright browser role and workflow gate failed')
 if(!report.checks.scene_rendered||scene===null||scene>=2500)failures.push('Three.js first-frame gate failed')
 if(dom===null||dom>=1200)failures.push('Web time-to-interactive threshold exceeded')
 report.browser=browserReport.checks
 if(!(browserReport.checks?.warm_scene_ms<800&&browserReport.checks?.monitor_tti_ms<1200&&browserReport.checks?.teacher_tti_ms<1200&&browserReport.checks?.exam_asset_access===false&&browserReport.checks?.motion?.ms>=60000&&browserReport.checks?.motion?.fps>=(/NVIDIA|Radeon RX|Arc\(TM\) A/i.test(browserReport.checks.gpu)?60:30)&&!browserReport.checks?.motion?.lost&&browserReport.checks?.cameras?.length===8))failures.push('Warm startup, monitoring desk, camera or frame rate gate failed')
 report.checks.service_worker=browserReport.checks?.service_worker??false
 report.checks.exam_has_coach=browserReport.checks?.exam_has_coach??null
 report.checks.exam_has_training_hint=browserReport.checks?.exam_has_training_hint??null
 report.checks.evidence_saved=browserReport.checks?.evidence_saved??false
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:'student',password:process.env.SEED_PASSWORD||'Andun!2026'})})
 if(!login.ok)throw Error('Seeded student login failed with HTTP '+login.status)
 const session=await login.json() as {token:string}
 const started=Date.now()
 const benchmark:any=await new Promise((resolveResult,reject)=>{
  const run=autocannon({url:base+'/api/student/tasks',connections:60,duration:60,headers:{authorization:'Bearer '+session.token},pipelining:1},(error,result)=>error?reject(error):resolveResult(result))
  run.on('error',reject)
 })
 const durationMs=Date.now()-started
 const latency=benchmark.latency||{}
 const apiP95Bound=round(latency.p97_5??null),apiP99=round(latency.p99??null)
 const apiErrors=Number(benchmark.errors||0)+Number(benchmark.timeouts||0)+Number(benchmark.non2xx||0)
 const apiMetrics=await fetch(base+'/internal/platform-metrics').then(response=>response.json()) as {event_loop_p99_ms:number}
 report.checks.authenticated_tasks=benchmark.requests?.total>0&&apiErrors===0
 const eventLoopP99=round(apiMetrics.event_loop_p99_ms)
 report.limits={...report.limits,api_p50_ms:round(latency.p50??null),api_p95_upper_bound_ms:apiP95Bound,api_p99_ms:apiP99,api_requests:Number(benchmark.requests?.total||0),api_errors:apiErrors,api_concurrency:60,api_duration_ms:durationMs,event_loop_p99_ms:eventLoopP99,measurement:'Playwright warm-start before load test; autocannon 60 concurrent clients for 60 seconds against authenticated student task list; P97.5 used as conservative P95 upper bound; API process event-loop delay measured in-process'}
 if((latency.p50??Infinity)>=15||apiP95Bound===null||apiP99===null||apiP95Bound>=30||apiP99>=80||eventLoopP99===null||eventLoopP99>=20||apiErrors)failures.push('Authenticated API performance gate failed')
 const traffic=await classLoad(base,true)
 const mixedMetrics:any=await fetch(base+'/internal/platform-metrics').then(r=>r.json())
 report.limits.mixed_loop_p99_ms=mixedMetrics.event_loop_p99_ms
 if(!(mixedMetrics.event_loop_p99_ms<20))failures.push('Mixed load event loop lag exceeded')
 report.class_load=traffic
 if(!traffic.passed)failures.push('Class write, enqueue or analytics gate failed')
 const count=await rows('select count(*) attempts from attempts')
 report.database_attempts=Number(count[0].attempts)
 report.status=failures.length?'failed':'passed'
 report.blockers=failures
 await writeFile(resolve('metrics/platform-report.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(report))
 if(report.status!=='passed')process.exitCode=1
}catch(error){
 failures.push(String(error).slice(0,300))
 report.status='failed'
 report.blockers=failures
 await writeFile(resolve('metrics/platform-report.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(report))
 process.exitCode=1
}finally{
 if(previewServer)await previewServer.close()
 if(apiChild&&!apiChild.killed){apiChild.kill();await Promise.race([once(apiChild,'exit'),new Promise(resolveResult=>setTimeout(resolveResult,3000))])}
 if(browserUserId){await pool.query('delete from receipts where actor=$1',[browserUserId]);await pool.query('delete from attempts where user_id=$1',[browserUserId]);await pool.query('delete from users where id=$1',[browserUserId])}
 await pool.end()
 await redis.quit()
}
