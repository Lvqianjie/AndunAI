import {randomUUID} from 'node:crypto'
import {QueueEvents} from 'bullmq'
export async function measureGrades(samples:any[]){
 const [{queues,connection},{pool,one}]=await Promise.all([import('../runtime/src/queue'),import('../runtime/src/db')])
 if(!connection.prefix?.startsWith('grade_eval_'))throw Error('Evaluation queue is not isolated')
 const events=new QueueEvents('grade',connection)
 const user=randomUUID()
 const results:{id:string,elapsed_ms:number,completed:boolean,items:number,tokens:number,trace_count:number}[]=[]
 try{
 await events.waitUntilReady()
 const task=await one("select id,case_version_id from tasks where task_code='361101' and mode='train'")
 await pool.query("insert into users(id,account,password_hash,display_name,role) values($1,$2,crypt(gen_random_uuid()::text,gen_salt('bf')),'评阅回归','student')",[user,'eval_'+user.slice(0,12)])
 for(const s of samples){
 const id=randomUUID()
 await pool.query("insert into attempts(id,user_id,task_id,case_version_id,role,status,step,rule_score,submitted_at) values($1,$2,$3,$4,$5,'submitted',2,0,now())",[id,user,task.id,task.case_version_id,s.role])
 await pool.query("insert into attempt_events(attempt_id,event_id,seq,step,op_type,signal_time,payload) values($1,$2,1,0,'evidence',57,$3)",[id,randomUUID(),{note:s.answer[0],source_id:s.tag,inspection_method:s.method,hazard_category:s.hazard}])
 const start=performance.now()
 const job=await queues.grade.add('grade_attempt',{attempt_id:id},{jobId:'grade_'+id})
 await job.waitUntilFinished(events,20000)
 const row=await one("select ai_status,(select count(*)::int from assessments s where s.attempt_id=a.id and layer='ai') n from attempts a where a.id=$1",[id])
 const elapsed_ms=Math.ceil(performance.now()-start)
 const check=new QueueEvents('audit',connection)
 try{
 await check.waitUntilReady()
 const pending=await queues.audit.getJobs(['waiting','active'])
 await Promise.all(pending.map(j=>j.waitUntilFinished(check,10000)))
 }finally{await check.close()}
 const trace=await one("select sum((usage_json->>'total_tokens')::int)::int tokens,count(*) filter(where status='ok' and kb_content_hash is not null and skill_content_hash is not null)::int n from ai_invocations where attempt_id=$1",[id])
 results.push({id:s.id,completed:row.ai_status==='completed',items:row.n,elapsed_ms,tokens:trace.tokens??0,trace_count:trace.n})
 }
 return results
 }finally{
 await events.close()
 await pool.query('delete from attempts where user_id=$1',[user])
 await pool.query('delete from users where id=$1',[user])
 }
}
