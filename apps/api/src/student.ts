import {createHash} from 'node:crypto'
import {batch,commitStudent,fetchStudent,openStudent} from './batch'
import {z} from 'zod'
import {app,student,shareRead,attempt,deliver,conflict,reject,mutate,locked,invalid,dispatch,id,stream} from './core'
import {one,rows} from '../../../packages/runtime/src/db'
import {scenario,timeline,elapsed} from '../../../packages/runtime/src/context'
import {devices,text,job,change,evidence,decision,operation} from '@andun/shared-schema'
import {evaluateRules,getSignalsAt,branch,verified} from '@andun/sim-engine'
import {presign,images,picture} from './storage'
import {audit} from './core'
import {consume} from '../../../packages/runtime/src/quota'
import {redis,queues} from '../../../packages/runtime/src/queue'
const grades=batch(async jobs=>{
 await queues.grade.addBulk(jobs.map(j=>({name:'grade_attempt',data:j.body,opts:{jobId:'send_'+j.id,removeOnComplete:100,removeOnFail:100}})))
 await rows('delete from delivery where id=any($1::uuid[])',[jobs.map(j=>j.id)])
 return jobs
})
const home='/api/student/',path=home+'attempts/:id'
const mine=" join class_members m on m.class_id=t.class_id and m.user_id=$1 and m.role='student' "
const gate=" and (t.start_at is null or t.start_at<=now()) and (t.end_at is null or t.end_at>now())"
const taskList=batch(async users=>{
 const data=await rows("select m.user_id,t.id,t.title,t.task_code,t.mode,t.start_at,t.end_at,t.config_json->>'course' course,c.name class_name,array(select json_build_object('id',a.id,'status',a.status,'role',a.role) from attempts a where a.user_id=m.user_id and a.task_id=t.id order by started_at desc) attempts from tasks t join classes c on c.id=t.class_id join class_members m on m.class_id=t.class_id and m.role='student' where m.user_id=any($1::uuid[]) order by t.created_at desc",[users])
 const grouped=new Map<string,any[]>(users.map(u=>[u,[]]))
 for(const {user_id,...task} of data)grouped.get(user_id)?.push(task)
 return users.map(u=>grouped.get(u))
})
app.get(home+'tasks',student,async(req:any)=>shareRead('tasks:'+req.claims.sub,()=>taskList(req.claims.sub)))
app.post(home+'tasks/join',student,async(req:any)=>{
 const code=z.string().regex(/^\d{6}$/).parse(req.body.task_code)
 const t=await one('select t.id task_id from tasks t'+mine+'where t.task_code=$2'+gate,[req.claims.sub,code])
 return t||reject(404,'NOT_FOUND','任务未开放或不属于当前班级')
})
app.post(home+'attempts',student,async(req:any)=>{
 const x=z.object({task_id:z.string().uuid(),role:job,variant:z.boolean().optional()}).strict().parse(req.body),uid=req.claims.sub
 const a=await openStudent({actor:uid,task:x.task_id,role:x.role,variant:!!x.variant})
 if(!a?.id)reject()
 if(a.mode==='exam'&&a.status!=='in_progress')locked()
 if(a.status!=='in_progress')invalid()
 return {id:a.id,role:a.role,status:a.status,version:a.version}
})
export const texture=(f:any)=>[Number(f.wrapped),Number(f.shared),Number(f.open),Number(f.missing),Number(f.poly),Number(f.purge),Number(f.frost),Number(f.leak)]
const allowed=(a:any)=>a.mode==='train'||a.config_json.release===true
const frames=new WeakMap<object,Map<number,ReturnType<typeof getSignalsAt>>>()
function neutral(c:ReturnType<typeof scenario>,t:number){
 let memo=frames.get(c)
 if(!memo){memo=new Map();frames.set(c,memo)}
 if(!memo.has(t)){
 if(memo.size>=64)memo.delete(memo.keys().next().value!)
 memo.set(t,getSignalsAt(c,0,t))
 }
 return memo.get(t)!
}
const bySchema=new WeakMap<object,ReturnType<typeof scenario>>()
const progress=(a:any)=>{
 const c=(!a.override_json&&bySchema.get(a.schema_json))||scenario(a),t=elapsed(a)
 if(!a.override_json)bySchema.set(a.schema_json,c)
 const events=a.events,ev=a.evidence,inbox=a.messages??[]
 const snapshot=(time:number)=>a.step||operations.length?getSignalsAt(c,a.step,time,events):neutral(c,time)
 const operations=events.filter(e=>e.op_type==='operation')
 const changes=events.filter(e=>e.op_type==='step').map(e=>{if(a.mode==='train')return e;const {receipt,...payload}=e.payload;return {...e,payload}})
 const signal=snapshot(t)
 return {id:a.id,title:a.title,mode:a.mode,role:a.role,step:a.step,version:a.version,status:a.status,weather:c.weather,handover:c.handover,limits:c.limits,deadline:a.deadline,now:Date.now(),signal,materials:texture(c.flags),pump:c.pump,evidence:ev,operations,changes,trail:Array.from({length:Math.min(t,29)},(_,i)=>{
 const s=Math.max(0,t-29)+i
 const shot=!operations.length&&!changes.length?neutral(c,s):getSignalsAt(c,changes.filter(e=>e.signal_time<=s).length,s,events)
 return [s,...Object.values(shot.values).map(v=>[v.value,v.level,v.alarm])]
 }),...(a.mode==='train'?{feedback:changes[0]?.payload.receipt,reply:inbox[0],checked:verified(events),can_skip:inbox.length===2&&inbox.every(m=>m.kind==='error')}:{})}
}
const studentData=async(req:any,event?:string)=>await fetchStudent({id:req.params.id,actor:req.claims.sub,event,detail:!event})||reject()
app.get(path,student,async(req:any)=>shareRead('detail:'+req.claims.sub+':'+req.params.id,async()=>progress(await studentData(req))))
app.get(path+'/events/stream',student,stream)
app.post(path+'/uploads/presign',student,presign)
app.get(path+'/images',student,images)
async function writeEvent(req:any,kind:string,x:any){
 const actor=req.claims.sub,event_id=x.event_id
 const hash=createHash('sha256').update(JSON.stringify([req.params.id,kind,x])).digest('hex')
 const a=req.studentData??await studentData(req,event_id)
 const safeReceipt=(r:any)=>a.mode==='exam'?{version:r.version,event_id:r.event_id,step:r.step,ai_status:r.ai_status}:r
 if(a.prior)return a.request_hash===hash?safeReceipt(a.prior):conflict()
 if(a.version!==x.expected_version)conflict()
 const mode=a.mode,seq=a.version+1,version=seq
  if(a.status!=='in_progress')conflict()
 if(mode==='exam'&&['coach','intervene'].includes(kind))reject(403,'EXAM_STEP_LOCKED','考试模式下不可用')
 if(kind!=='submit'&&mode==='exam'&&a.deadline&&a.deadline.getTime()<=Date.now())locked()
 if(x.step!==undefined&&(x.step!==a.step||a.step>=2))locked()
 if(kind==='operation'&&(!Object.hasOwn(devices,x.tag)||(a.role!=='operator'&&x.action!=='radio')))reject()
 if(kind==='evidence'){
 if(!Object.hasOwn(devices,x.source_id))invalid()
 if(a.role==='safety'&&x.inspection_method==='dcs_trend'||a.role==='operator'&&x.inspection_method==='instrument_check')reject()
 if(x.object_key&&(!x.object_key.startsWith('evidence/'+a.id+'/')||!/^evidence\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(x.object_key)))reject()
 }
 const events=a.events,base=scenario(a)
 const t=elapsed(a),time=x.signal_time??t
 if(time>t+2||time<(events.at(-1)?.signal_time??0))invalid()
 const step=kind==='step'?a.step+1:a.step
 let extra:any={}
 if(kind==='step'&&a.step===0&&mode==='train'){x.receipt=base.feedback[branch(base,events)];extra.feedback=x.receipt}

 if(kind==='intervene'){
  const prior=events.filter(e=>e.op_type==='intervene')
 const ready=x.kind==='stall_detected'?time-(events.filter(e=>e.op_type==='step').at(-1)?.signal_time??0)>=60&&!events.some(e=>e.op_type==='evidence'&&e.step===a.step):!verified(events)
 if(!ready||prior.some(e=>e.payload.kind===x.kind||time-e.signal_time<90))return {show:false,version:a.version}

 extra.show=true
 }
 const result=kind==='submit'?evaluateRules(base,events):undefined
 const job=result?{id:id(),kind:'grade',body:{attempt_id:a.id}}:undefined
 if(result)extra={ai_status:'pending',...(mode==='train'?{rule_score:result.rule_score,redline_hits:result.redline_hits}:{})}
 const body={version,event_id,step:result?2:step,...extra,previous:a.step}
 const stored=await commitStudent({id:a.id,actor,event:event_id,seq,step:body.step,op:kind,kind,payload:x,body,hash,stamp:time,snap:kind==='evidence'?getSignalsAt(base,a.step,time,events):undefined,score:result?.rule_score,hits:result?!!result.redline_hits.length:undefined,items:result?.verdicts,job:job?.id})
 const receipt=stored??await one('select request_hash,body from receipts where actor=$1 and event_id=$2',[actor,event_id])
 if(receipt?.request_hash!==hash)conflict()
 if(job&&stored)await grades(job).catch(()=>{setTimeout(()=>deliver(job).catch(()=>console.error('QUEUE_DELIVERY_FAILED',job.id)),2000).unref()})
 return safeReceipt(receipt.body)
}
const schemas={evidence,step:decision,operation,intervene:change.extend({kind:z.enum(['stall_detected','skip','coach_unavailable'])}),coach:change.extend({question:text.max(500).optional()}),submit:change,appeals:change.extend({reason:z.string().trim().min(2).max(1500)})}
for(const [kind,schema] of Object.entries(schemas))app.post(path+'/'+kind,student,async(req:any,reply)=>{
 if(['coach','intervene'].includes(kind)){
 req.studentData=await studentData(req,req.body?.event_id??'_')
 if(req.studentData.mode==='exam')reject(403,'EXAM_STEP_LOCKED','考试模式下不可用')
 }
 const x:any=schema.parse(req.body)
 if(kind==='coach')reply.code(202)
 const simple=['step','evidence','operation','submit'].includes(kind)||kind==='intervene'&&x.kind!=='coach_unavailable'
 if(simple)return writeEvent(req,kind,x)
 return mutate(req,kind,x,async(a,c)=>{
 const mode=a.mode,seq=a.version+1,version=seq,event_id=x.event_id
 if(kind==='appeals'){
 if(a.status==='in_progress'||!allowed(a))reject()
 await c.query("insert into appeals(attempt_id,user_id,reason) values($1,$2,$3)",[a.id,req.claims.sub,x.reason])
 await c.query('update attempts set version=version+1,needs_review=true where id=$1',[a.id])
 return {body:{version,ok:true}}
 }
 if(a.status!=='in_progress')conflict()
 if(mode==='exam'&&['coach','intervene'].includes(kind))reject(403,'EXAM_STEP_LOCKED','考试模式下不可用')
 if(kind!=='submit'&&mode==='exam'&&a.deadline&&a.deadline.getTime()<=Date.now())locked()
 if(x.step!==undefined&&(x.step!==a.step||a.step>=2))locked()
 if(kind==='operation'&&(!Object.hasOwn(devices,x.tag)||(a.role!=='operator'&&x.action!=='radio')))reject()
 if(kind==='evidence'){
 if(!Object.hasOwn(devices,x.source_id))invalid()
 if(a.role==='safety'&&x.inspection_method==='dcs_trend'||a.role==='operator'&&x.inspection_method==='instrument_check')reject()
 if(x.object_key&&(!x.object_key.startsWith('evidence/'+a.id+'/')||!/^evidence\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(x.object_key)))reject()
 }
 const events=await timeline(a.id,c),base=scenario(a)
 const t=elapsed(a),time=x.signal_time??t
 if(time>t+2||time<(events.at(-1)?.signal_time??0))invalid()
 const step=kind==='step'?a.step+1:a.step
 let job:any,extra:any={},op=kind
 if(kind==='step'&&a.step===0&&mode==='train'){x.receipt=base.feedback[branch(base,events)];extra.feedback=x.receipt}
 if(kind==='coach'){
 const config=(await one('select config from settings where id=1',[],c)).config
 const hour=new Date().toISOString().slice(0,13)
 const permit=await consume(c,'coach:'+a.user_id,hour,1,config.coach_per_hour)
 if(!permit){
 await c.query("update attempts set needs_review=true,budget_block='COACH_RATE_LIMIT',version=$2 where id=$1",[a.id,version])
 await c.query("insert into inbox(attempt_id,kind,body) values($1,'error',$2)",[a.id,{event_id,error_code:'COACH_RATE_LIMIT'}])
 return {body:{version,event_id,error_code:'COACH_RATE_LIMIT'},job:await audit(req,'COACH_RATE_LIMIT','attempt',a.id,{},c)}
 }
 const prior=events.filter(e=>e.op_type==='coach').length
 const done=await one("select count(*) n,count(*) filter(where kind='done') ok from inbox where attempt_id=$1 and kind in ('done','error')",[a.id],c)
 if(prior>Number(done.n)||Number(done.ok)>=2||Number(done.ok)>0&&verified(events)||prior>=4||events.some(e=>e.op_type==='coach_unavailable'))conflict()
 job=await dispatch(c,'coach',{attempt_id:a.id,event_id,seq});extra.job_id='send_'+job.id
 }
 if(kind==='intervene'){
 if(x.kind==='coach_unavailable'){
 const last=await rows("select kind from inbox where attempt_id=$1 and kind in ('error','done') order by id desc limit 2",[a.id],c)
 if(last.length<2||last.some(l=>l.kind!=='error'))reject()
 op=x.kind
 }
 }
  await c.query('insert into attempt_events(attempt_id,event_id,seq,step,op_type,signal_time,payload) values($1,$2,$3,$4,$5,$6,$7)',[a.id,event_id,seq,a.step,op,time,x])
await c.query('update attempts set version=$2,step=$3 where id=$1',[a.id,version,step])
 return {body:{version,event_id,step,...extra},job}
 })
})
app.get(path+'/report',student,async(req:any)=>{
 const a=await attempt(req)
 if(a.status==='in_progress')reject()
 const result={id:a.id,status:a.status,version:a.version,role:a.role,mode:a.mode,ai_status:a.ai_status,release:allowed(a)}
 if(!result.release)return result
 if(a.mode==='exam')return {...result,rule_score:a.rule_score,final_score:a.final_score,needs_review:a.needs_review}
 const evidence=await rows("select source_id,object_key from evidence_items where attempt_id=$1 and object_key is not null order by created_at",[a.id])
 const photos=await Promise.all(evidence.map(async e=>({tag:e.source_id,url:await picture(e.object_key)})))
 const [assessments,events]=await Promise.all([rows('select layer,rubric_item_id,quote_text,confidence,verdict,reason,score from assessments where attempt_id=$1 order by created_at',[a.id]),timeline(a.id)])
 const c=scenario(a)
 return {...result,photos,budget_block:a.budget_block,task_id:a.task_id,needs_review:a.needs_review,rule_score:a.rule_score,final_score:a.final_score,redline_hits:evaluateRules(c,events).redline_hits,assessments,signal:getSignalsAt(c,events.at(-1)?.step??0,events.at(-1)?.signal_time??0,events),materials:texture(c.flags)}
})
app.get(home+'profile',student,async(req:any)=>rows("select a.id,t.title,a.role,a.submitted_at,a.final_score,a.rule_score,case when t.mode='train' then a.redline_failed end redline_failed,a.ai_status,a.needs_review,t.mode,case when t.mode='train' then array(select distinct rubric_item_id from assessments s where s.attempt_id=a.id and verdict='hit') end hits from attempts a join tasks t on t.id=a.task_id"+mine+"where a.user_id=$1 and a.status<>'in_progress' and (t.mode='train' or t.config_json->>'release'='true') order by submitted_at desc",[req.claims.sub]))
redis.on('error',()=>console.error('REDIS_UNAVAILABLE'))

