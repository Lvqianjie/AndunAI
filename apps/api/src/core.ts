import {active} from './batch'
import {getSignalsAt} from '@andun/sim-engine'
import Fastify from 'fastify'
import {z} from 'zod'
import {randomUUID,createHash} from 'node:crypto'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {verify,sign,requestId} from '../../../packages/runtime/src/auth'
import {one,tx,pool,type Client} from '../../../packages/runtime/src/db'
import {lookup,timeline,scenario,elapsed} from '../../../packages/runtime/src/context'
import {enqueue,redis,attemptTopic} from '../../../packages/runtime/src/queue'
export const app=Fastify({logger:false,bodyLimit:128*1024})
app.addHook('onReady',async()=>{
 await Promise.all(Array.from({length:6},()=>pool.query('select 1')))
})
const loop=monitorEventLoopDelay({resolution:1})
if(process.env.ANDUN_PUBLIC!=='1')loop.enable()
export const reject=(status=403,code='FORBIDDEN',message='无权访问') : never=>{throw Object.assign(Error(message),{status,code})}
export const conflict=():never=>reject(409,'VERSION_CONFLICT','操作已提交或答卷版本已更新，请刷新')
export const locked=():never=>reject(409,'EXAM_STEP_LOCKED','当前步骤已锁定')
export const invalid=():never=>reject(400,'VALIDATION_ERROR','输入不符合要求')
export const role=(value:string)=>({preHandler:async(req:any)=>{if(req.claims.role!==value)reject()}})
export const student=role('student'),teacher=role('teacher'),admin=role('admin')
export const id=()=>randomUUID()
app.decorateRequest('claims',null)
app.setErrorHandler((e:any,req,reply)=>{
 const val=e instanceof z.ZodError||['22P02','23503','23514'].includes(e.code)
 const status=e.status??(val?400:e.code==='23505'?409:e.statusCode??500)
 if(status>=500)console.error(e.code,e.message.slice(0,120),e.stack?.split('\n').find(line=>line.includes('apps')) )
 const error_code=e.status?e.code:status===400?'VALIDATION_ERROR':status===409?'VERSION_CONFLICT':'SERVICE_UNAVAILABLE'
 reply.status(status).send({error_code,message:e.status?e.message:status===400?'请检查输入':status===409?'重复提交或版本冲突':'服务暂不可用',request_id:requestId()})
})
const pending=new Map<string,Promise<any>>()
export function shareRead<T>(key:string,read:()=>Promise<T>):Promise<T>{
 const inflight=pending.get(key)
 if(inflight)return inflight
 const result=read().finally(()=>pending.delete(key))
 pending.set(key,result)
 return result
}
app.addHook('preHandler',async(req:any)=>{
 if(req.url==='/api/auth/login'||req.url==='/health'||req.url==='/internal/platform-metrics')return
 try{if(!/^Bearer /i.test(req.headers.authorization))throw Error();req.claims=verify(req.headers.authorization.slice(7))}catch{reject(401,'UNAUTHORIZED','请先登录')}
 const {sub,role}=req.claims
 if(role==='student'&&req.routeOptions.url?.match(/^\/api\/student\/attempts\/:id(?:\/(?:step|operation|submit|evidence|intervene))?$/))return
 if(!await shareRead('active:'+sub+':'+role,()=>active({sub,role})))reject(401,'UNAUTHORIZED','账号已停用或授权变更')
})
app.get('/health',async()=>({ok:true}))
app.get('/internal/platform-metrics',async(req:any)=>{
 if(!['127.0.0.1','::1'].includes(req.ip))reject()
 return {event_loop_p99_ms:Number(loop.percentile(99))/1e6}
})
app.post('/api/auth/login',async(req:any)=>{
 const input=z.object({account:z.string().min(1).max(80),password:z.string().min(1).max(128)}).parse(req.body)
 const u=await one("select id,role,display_name,array(select class_id from class_members where user_id=u.id) class_ids from users u where account=$1 and is_active and password_hash=crypt($2,password_hash)",[input.account,input.password])
 if(!u)reject(401,'UNAUTHORIZED','账号或密码错误')
 return {user:u,token:sign({sub:u.id,role:u.role,class_ids:u.class_ids})}
})
app.get('/api/auth/me',async(req:any)=>({user:await one('select id,role,display_name,array(select class_id from class_members where user_id=u.id) class_ids from users u where id=$1',[req.claims.sub])}))
export async function attempt(req:any,c?:Client,lock=false){
 const learner=req.claims.role==='student'
 const a=await one(lookup+" join class_members m on m.class_id=t.class_id and m.user_id=$2 and m.role=$3 where a.id=$1"+(learner?' and a.user_id=$2':'')+(lock?' for update of a':''),[req.params.id,req.claims.sub,req.claims.role],c)
 return a||reject()
}
export async function deliver(row:any){
 await enqueue(row.kind,row.body,'send_'+row.id)
 await pool.query('delete from delivery where id=$1',[row.id])
}
export const dispatch=async(c:Client,kind:string,body:any)=>one('insert into delivery(kind,body) values($1,$2) returning *',[kind,body],c)
export async function mutate(req:any,kind:string,input:any,fn:(a:any,c:Client)=>Promise<any>){
 const actor=req.claims.sub,key=input.event_id
 const hash=createHash('sha256').update(JSON.stringify([req.params.id,kind,input])).digest('hex')
 const result=await tx(async c=>{
 const a=await attempt(req,c,true)
 const prior=await one('select body,request_hash from receipts where actor=$1 and event_id=$2',[actor,key],c)
 if(prior)return prior.request_hash===hash?{body:prior.body}:conflict()
 if(a.version!==input.expected_version)conflict()
 const {body,job}=await fn(a,c)
 await c.query('insert into receipts(actor,event_id,scope,request_hash,body) values($1,$2,$3,$4,$5)',[actor,key,kind,hash,body])
 return {body,job}
 })
 if(result.job)await deliver(result.job).catch(()=>{setTimeout(()=>deliver(result.job).catch(()=>console.error('QUEUE_DELIVERY_FAILED',result.job.id)),2000).unref()})
 return result.body
}
export async function audit(req:any,action:string,target:string,targetId:string,detail:any,c?:Client){
 const row=await dispatch(c??pool as any,'audit',{logEntry:[req.claims.sub,req.claims.role,action,target,targetId,detail]})
 if(!c)await deliver(row)
 return row
}
export async function stream(req:any,reply:any){
 const a=await attempt(req)
 const sub=redis.duplicate(),topic=attemptTopic(a.id)
 const exam=a.mode==='exam'&&req.claims.role==='student'
 const send=(type:string,data:any)=>{
 if(exam&&!['signal','grade_completed','grade_failed','ready'].includes(type))return
 reply.raw.write('event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n')
 }
 reply.hijack()
 reply.raw.writeHead(200,{'content-type':'text/event-stream;charset=utf-8','cache-control':'no-cache,no-transform','connection':'keep-alive','x-accel-buffering':'no'})
 let ticker:ReturnType<typeof setTimeout>|undefined,closed=false
 reply.raw.on('close',()=>{closed=true;clearTimeout(ticker);sub.disconnect()})
 sub.on('message',(_,s)=>{const d=JSON.parse(s);send(d.type,d)})
 await sub.subscribe(topic)
 if(req.claims.role==='student'&&a.status==='in_progress'){
 const base=scenario(a),log=await timeline(a.id)
 if(!exam){
 const event=log.findLast(e=>e.op_type==='coach')
 if(event){
 const msg=await one("select id,kind,body from inbox where attempt_id=$1 and body->>'event_id'=$2 and kind in ('done','error') order by id desc limit 1",[a.id,event.event_id])
 if(msg)send(msg.kind,{id:msg.id,...msg.body})
 }
 }
 const tick=()=>{if(closed)return;send('signal',{version:a.version,signal:getSignalsAt(base,a.step,elapsed(a),log)});ticker=setTimeout(tick,1000)}
 tick()
 }
 send('ready',{ai_status:(await one('select ai_status from attempts where id=$1',[a.id])).ai_status})
}

