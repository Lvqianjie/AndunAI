import autocannon from 'autocannon'
import {Agent,request} from 'node:http'
import {randomUUID} from 'node:crypto'
import {Queue} from 'bullmq'
import {pool,one,rows} from '../runtime/src/db'
import {redis} from '../runtime/src/queue'
import {sign} from '../runtime/src/auth'
type Client={id:string,token:string,attempt:string,version:number}
const percentile=(xs:number[],p:number)=>Number(xs.toSorted((a,b)=>a-b)[Math.ceil(xs.length*p)-1]?.toFixed(2))
async function sustained(base:string,clients:Client[],teacher:string){
 const scores=await Promise.all(['tasks','detail','reviews'].map(async name=>{
 let index=0
 const start=performance.now()
 const result:any=await new Promise((resolve,reject)=>{
 const instance=autocannon({url:base,connections:20,duration:60,pipelining:1,setupClient(client){
 const offset=index++%20
 client.setRequests([0,20,40].map(i=>{
 const student=clients[i+offset]
 return {path:'/api/'+(name==='tasks'?'student/tasks':name==='reviews'?'teacher/reviews':'student/attempts/'+student.attempt),method:'GET',headers:{authorization:'Bearer '+(name==='reviews'?teacher:student.token)}}
 }))
 }},(err,res)=>err?reject(err):resolve(res))
 instance.on('error',reject)
 })
 const errors=result.errors+result.timeouts+result.non2xx
 const latency=result.latency
 return {name,clients:20,duration_ms:Math.round(performance.now()-start),requests:result.requests.total,errors,p50_ms:latency.p50,p95_upper_bound_ms:latency.p97_5,p99_ms:latency.p99}
 }))
 return {scores,ok:scores.every(r=>r.requests>0&&r.errors===0&&r.p50_ms<15&&r.p95_upper_bound_ms<30&&r.p99_ms<80)}
}
export async function classLoad(base:string,continuous=false){
 const prefix=process.env.ANDUN_QUEUE_PREFIX
 if(!prefix?.startsWith('class_'))throw Error('Isolated queue required')
 const grade=new Queue('grade',{connection:redis,prefix})
 const agent=new Agent({keepAlive:true,maxSockets:96,maxFreeSockets:96})
 const times:Record<string,number[]>={}
 const [task,teacher]=await Promise.all([one("select id,class_id from tasks where mode='train' and task_code='361101'"),one("select id from users where account='teacher'")])
 if(!task)throw Error('Training fixture unavailable')
 const users=await rows("insert into users(account,password_hash,display_name,role) select $1||i,crypt(gen_random_uuid()::text,gen_salt('bf')),'压测样本','student' from generate_series(1,60) i returning id",[randomUUID().slice(0,12)])
 const ids=users.map(u=>u.id)
 const learners:Client[]=ids.map(id=>({id,attempt:'',version:0,token:sign({sub:id,role:'student',class_ids:[task.class_id]},180)}))
 const instructor=sign({sub:teacher.id,role:'teacher',class_ids:[task.class_id]},180)
 const call=async(token:string,url:string,kind:string,body?:any)=>{
 const start=performance.now()
 const result=await new Promise<any>((resolve,reject)=>{
 const req=request(base+'/api/'+url,{agent,method:body?'POST':'GET',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},signal:AbortSignal.timeout(12000)},res=>{
 let text=''
 res.setEncoding('utf8')
 res.on('data',s=>text+=s).on('error',reject).on('end',()=>{
 try{
 const r=JSON.parse(text)
 if(!res.statusCode||res.statusCode>=300)reject(Error(kind+' '+res.statusCode+' '+r.error_code))
 else resolve(r)
 }catch(e){reject(e)}
 })
 })
 req.on('error',reject);req.end(body?JSON.stringify(body):undefined)
 })
 const ms=performance.now()-start
 ;(times[kind]??=[]).push(ms)
 return result
 }
 const group=async(fn:(s:Client,i:number)=>Promise<any>)=>{
 const tasks=await Promise.allSettled(learners.map(fn))
 const failure=tasks.find(x=>x.status==='rejected')
 if(failure)throw failure.reason
 }
 const write=async(s:Client,kind:string,payload:any)=>{
 const data=await call(s.token,'student/attempts/'+s.attempt+'/'+kind,kind,{event_id:randomUUID(),expected_version:s.version,...payload})
 s.version=data.version
 }
 try{
 await pool.query("insert into class_members select $1,unnest($2::uuid[]),'student'",[task.class_id,ids])
 await group(async(s,i)=>{
 const a=await call(s.token,'student/attempts','start',{task_id:task.id,role:i%2?'operator':'safety'})
 s.attempt=a.id;s.version=a.version
 })
 await group(s=>call(s.token,'student/attempts/'+s.attempt,'open_detail'))
 await group(s=>call(s.token,'student/attempts/'+s.attempt,'detail'))
 await group(s=>write(s,'intervene',{kind:'skip'}))
 await group((s,i)=>write(s,'evidence',{source_id:'PT-101',note:'PT-101 当前读数与就地表需核对',inspection_method:i%2?'dcs_trend':'visual',hazard_category:'process_param',step:0}))
 await group(s=>write(s,'step',{step:0,judgment:'压力波动',reason:'核对趋势',action:'联系岗位核实'}))
 await group(s=>write(s,'step',{step:1,judgment:'维持判断',reason:'回执待查',action:'报告班长'}))
 await Promise.all([group(s=>write(s,'submit',{})),...Array.from({length:12},()=>call(instructor,'teacher/analytics','analytics'))])
 const enqueued=await grade.getWaitingCount()
 await group(()=>call(instructor,'teacher/reviews','reviews'))
 const mix=continuous?await sustained(base,learners,instructor):undefined
 const stats=(xs:number[])=>({count:xs.length,p50_ms:percentile(xs,.5),p95_ms:percentile(xs,.95),p99_ms:percentile(xs,.99)})
 const measurements=Object.fromEntries(Object.entries(times).map(([k,v])=>[k,stats(v)]))
 const writeOK=['intervene','evidence','step'].every(k=>measurements[k].p95_ms<50&&measurements[k].p99_ms<120)
 const readOK=['reviews','detail'].every(k=>measurements[k].p50_ms<15&&measurements[k].p95_ms<30&&measurements[k].p99_ms<80)
 const passed=(!continuous||mix?.ok===true)&&writeOK&&readOK&&enqueued===60&&measurements.submit.p95_ms<80&&measurements.submit.p99_ms<150&&measurements.analytics.p95_ms<50&&measurements.evidence.p95_ms<50
 return {passed,mix,writeOK,readOK,enqueued,measurements,errors:0,queue:'isolated, enqueue only'}
 }finally{
 agent.destroy()
 await grade.drain(true);await grade.close()
 await pool.query('delete from receipts where actor=any($1::uuid[])',[ids])
 await pool.query('delete from attempts where user_id=any($1::uuid[])',[ids])
 await pool.query('delete from users where id=any($1::uuid[])',[ids])
 }
}
