import {shutdownTransport} from '../../../packages/runtime/src/transport'
import {Worker} from 'bullmq'
import {connection,queues,redis,enqueue,attemptTopic} from '../../../packages/runtime/src/queue'
import {pool,tx,one} from '../../../packages/runtime/src/db'
import {context} from '../../../packages/runtime/src/context'
import {modelCall,errorCode,type Log} from '../../../packages/runtime/src/model'
import {runGrade,runCoach} from '../../../packages/skills-registry/src/pipeline'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {root} from '../../../packages/runtime/src/env'
import {reserve} from '../../../packages/runtime/src/quota'
const invoke=(id:string,config:any)=>modelCall(async log=>{await enqueue('audit',{id,log},randomUUID())},config)
const audit=async({id,log:l,logEntry}:{id:string,log:Log,logEntry?:any[]})=>{
 if(logEntry){await pool.query('insert into audit_logs(actor_id,actor_role,action,target_type,target_id,detail_json) values($1,$2,$3,$4,$5,$6)',logEntry);return}
 await pool.query('insert into ai_invocations(attempt_id,node_role,model_name,prompt_version,skill_refs,skill_content_hash,kb_version,kb_refs,kb_content_hash,latency_ms,status,error_code,raw_valid_json,usage_json) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',[id,l.node==='grader'?'grader':'coach',l.model,l.prompt_version,l.skill_refs,l.skill_content_hash,l.kb_version,l.kb_refs,l.kb_content_hash,l.latency_ms,l.status,l.error_code??null,l.result==null?null:JSON.stringify(l.result),{...l.usage,request_id:l.request_id,http:l.http,stage:l.node,try:l.try,item:l.item,ttft_ms:l.ttft_ms}])
}
async function publish(id:string,type:string,body:any,retain=true){
 const item=retain?await one('insert into inbox(attempt_id,kind,body) values($1,$2,$3) returning id',[id,type,body]):null
 await redis.publish(attemptTopic(id),JSON.stringify({type,id:item?.id,...body}))
}
async function grade(id:string){
 let status='failed',failure='LLM_UPSTREAM_ERROR'
 try{
 const {ctx,a,config}=await context(id)
 if(a.status!=='submitted'||a.ai_status!=='pending')return
 if(!config.skills.includes('grader')||!a.rubric_json.length)throw Error('GRADER_DISABLED')
 const result=await runGrade(ctx,a.rubric_json,invoke(id,{...config,reserve:reserve(a,config)}))
 if(result.blocked)failure='TOKEN_BUDGET_EXCEEDED'
 if(result.failed)throw Error('GRADER_FAILED')
 await tx(async c=>{
 const locked=await one("select status,ai_status from attempts where id=$1 for update",[id],c)
 if(locked.status!=='submitted'||locked.ai_status!=='pending')return
 for(const item of result.items)await c.query("insert into assessments(attempt_id,layer,rubric_item_id,verdict,quote_text,confidence,reason) values($1,'ai',$2,$3,$4,$5,$6)",[id,item.rubric_item_id,item.verdict,item.quote,item.confidence,item.reason])
 const extra=result.items.filter(x=>x.verdict==='hit').length*10
 await c.query("update attempts set ai_status='completed',needs_review=redline_failed or budget_block is not null or $2,final_score=rule_score+$3 where id=$1",[id,result.items.some(x=>x.verdict==='uncertain'),extra])
 })
 status='completed'
 }catch{
 await pool.query("update attempts set ai_status='failed',needs_review=true where id=$1 and ai_status='pending' and status='submitted'",[id])
 }
 await publish(id,'grade_'+status,{ai_status:status,...(status==='failed'?{error_code:failure}:{})})
 await enqueue('stats',{},randomUUID())
}
async function coach({attempt_id:id,event_id,seq}:any){
 try{
 const {ctx,a,config}=await context(id,seq)
 if(ctx.mode!=='train'||a.status!=='in_progress')return
 if(!config.skills.includes('coach'))throw Object.assign(Error(),{code:'COACH_GUARD_BLOCKED'})
 let chunks:string[]=[]
 const result=await runCoach(ctx,invoke(id,{...config,reserve:reserve(a,config),validatedChunks:(d:string[])=>{chunks=d}}))
 if(chunks.join('').trim()!==result.text)throw Error('INVALID_STREAM')
 const open=await one("select id from attempts where id=$1 and status='in_progress'",[id])
 if(!open)return
 for(const delta of chunks)await publish(id,'token',{delta,event_id},false)
 await publish(id,'done',{event_id,text:result.text,followup_id:result.a.selected_followup_id,evidence_gap_type:result.a.gap_type})
 }catch(e){
 const code=errorCode(e)
 await publish(id,'error',{event_id,error_code:code,cause:code})
 }
}
const evaluate=()=>new Promise<void>((resolve,reject)=>{
 const child=spawn(process.execPath,['--import','tsx','tools/agent-eval.ts'],{cwd:root,windowsHide:true,stdio:'inherit'})
 child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('EVAL_FAILED')))
})
export const workers=[
 new Worker('audit',job=>audit(job.data),{...connection,concurrency:4}),
 new Worker('coach',job=>coach(job.data),{...connection,concurrency:3}),
 new Worker('grade',job=>grade(job.data.attempt_id),{...connection,concurrency:2}),
 new Worker('stats',async()=>{await pool.query('refresh materialized view concurrently mv_class_task_stats')},connection),
 new Worker('evaluate',evaluate,connection)]
for(const w of workers)w.on('failed',(_,e)=>console.error(w.name,e.name,e.message.slice(0,100)))
export async function close(){await Promise.all(workers.map(w=>w.close()));await Promise.all(Object.values(queues).map(q=>q.close()));shutdownTransport();await pool.end();await redis.quit()}
process.once('SIGTERM',close)
process.once('SIGINT',close)
