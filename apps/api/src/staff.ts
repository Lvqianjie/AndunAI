import {z} from 'zod'
import {randomInt} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {one,rows,tx,pool} from '../../../packages/runtime/src/db'
import {env,path} from '../../../packages/runtime/src/env'
import {scenario,timeline} from '../../../packages/runtime/src/context'
import {enqueue,queues} from '../../../packages/runtime/src/queue'
import {app,teacher,admin,attempt,mutate,shareRead,conflict,reject,invalid,audit,id,stream} from './core'
import {images,picture} from './storage'
import {mode,role,verdict,change,text} from '@andun/shared-schema'
import {criteria,validateCaseGraph,getSignalsAt} from '@andun/sim-engine'
import {preflight} from './knowledge'
import {eligible} from './eligibility'
import {texture} from './student'
const t='/api/teacher/',a='/api/admin/',member=" join class_members m on m.class_id=t.class_id and m.user_id=$1 and m.role='teacher' "
const classes=(user:string)=>rows("select c.* from classes c join class_members m on m.class_id=c.id where m.user_id=$1 and m.role='teacher'",[user])
app.get(t+'classes',teacher,async(req:any)=>classes(req.claims.sub))
app.get(t+'tasks',teacher,async(req:any)=>rows("select t.*,c.name,(select count(*) from attempts a where a.task_id=t.id and a.status<>'in_progress') completed from tasks t join classes c on c.id=t.class_id"+member+" order by created_at desc",[req.claims.sub]))
app.post(t+'tasks',teacher,async(req:any)=>{
 const x=z.object({title:text,class_id:z.string().uuid(),case_version_id:z.string().uuid(),mode,course:text,duration:z.number().int().min(1).max(720),variant:z.boolean(),release:z.boolean(),start_at:z.string().datetime().nullable(),end_at:z.string().datetime().nullable()}).parse(req.body)
 if(x.end_at&&Date.parse(x.end_at)<=Date.parse(x.start_at??new Date().toISOString()))invalid()
 if(!(await classes(req.claims.sub)).some(c=>c.id===x.class_id))reject()
 if(x.mode==='exam'&&!(await preflight()).ok)reject(409,'PREFLIGHT_FAILED','考前体检未通过，请联系管理员在工作流与评测中检查')
 return await one("insert into tasks(title,class_id,case_version_id,mode,task_code,config_json,created_by,start_at,end_at) select $1,$2,id,$4,$5,$6,$7,$8,$9 from case_versions where id=$3 and status='published' returning id,task_code",[x.title,x.class_id,x.case_version_id,x.mode,String(randomInt(100000,1000000)),{duration:x.duration,variant:x.variant,release:x.release,course:x.course},req.claims.sub,x.start_at,x.end_at])||invalid()
})
app.get(t+'reviews',teacher,async(req:any)=>{
 const filter=({failed:"a.ai_status='failed'",uncertain:"exists(select 1 from assessments where attempt_id=a.id and verdict='uncertain')",redline:'a.redline_failed',appeal:"exists(select 1 from appeals where attempt_id=a.id and status='open')",safe:eligible,all:'true'} as Record<string,string>)[req.query.filter]??'a.needs_review'
 return shareRead("reviews:"+req.claims.sub+":"+filter,()=>rows("select a.id,a.version,a.task_id,a.budget_block,a.role,exists(select 1 from appeals where attempt_id=a.id and status='open') appeal,exists(select 1 from assessments where attempt_id=a.id and verdict='uncertain') uncertain,("+eligible+") eligible,a.status,a.ai_status,a.needs_review,a.redline_failed,a.rule_score,a.final_score,t.title,u.display_name from attempts a join users u on u.id=a.user_id join tasks t on t.id=a.task_id"+member+"where a.status<>'in_progress' and "+filter+" order by a.redline_failed desc,appeal desc,uncertain desc,(a.ai_status='failed') desc,a.submitted_at desc limit 200",[req.claims.sub]))
})
const review=t+'attempts/:id/'
app.get(review+'images',teacher,images)
app.get(review+'replay/stream',teacher,stream)
app.get(review+'replay',teacher,async(req:any)=>{
 const info=await attempt(req),c=scenario(info)
 const [log,evidence,assessments,appeals,invocations]=await Promise.all([timeline(info.id),rows("select * from evidence_items where attempt_id=$1",[info.id]),rows("select * from assessments where attempt_id=$1 order by created_at",[info.id]),rows('select reason,status from appeals where attempt_id=$1',[info.id]),rows('select node_role,prompt_version,model_name,skill_content_hash,kb_version,kb_refs,kb_content_hash,latency_ms,status,error_code from ai_invocations where attempt_id=$1',[info.id])])
 const events=log.map((e,i)=>({...e,signal:getSignalsAt(c,e.step,e.signal_time,log.slice(0,i+1))}))
 const photos=await Promise.all(evidence.map(async e=>({...e,url:e.object_key?await picture(e.object_key):undefined})))
 return {version:info.version,role:info.role,limits:c.limits,mode:info.mode,rubric:info.rubric_json,materials:texture(c.flags),events,evidence:photos,assessments,appeals,invocations,ai_status:info.ai_status,final_score:info.final_score,rule_score:info.rule_score}
})
app.post(review+'review',teacher,async(req:any)=>{
 const x=change.extend({rubric_item_id:text,verdict,score:z.number().min(0).max(100),reason:text.min(2)}).parse(req.body)
 const res=await mutate(req,'review',x,async(info,c)=>{
 if(info.status==='in_progress'||info.ai_status==='pending')conflict()
 if(![...info.rubric_json.map(r=>r.id),'trace','verify','review','safety','visual','inquire','instrument_check','dcs_trend'].includes(x.rubric_item_id))invalid()
 await c.query("insert into assessments(attempt_id,layer,rubric_item_id,verdict,score,confidence,reason,reviewer_id) values($1,'teacher',$2,$3,$4,1,$5,$6)",[info.id,x.rubric_item_id,x.verdict,x.score,x.reason,req.claims.sub])
 await c.query("update attempts set status='reviewed',version=version+1,final_score=$1,needs_review=$2 where id=$3",[x.score,x.verdict==='uncertain',info.id])
 await c.query("update appeals set status='resolved' where attempt_id=$1",[info.id])
 return {body:{version:info.version+1},job:await audit(req,'review','attempt',info.id,x,c)}
 })
 await enqueue('stats',{},id())
 return res
})
app.get(t+'analytics',teacher,async(req:any)=>shareRead('analytics:'+req.claims.sub,()=>rows('select s.*,t.title from mv_class_task_stats s join tasks t on t.id=s.task_id'+member,[req.claims.sub])))
app.get(t+'exports/admission',teacher,async(req:any,reply)=>{
 const results=await rows("select u.display_name,t.title,a.role,a.final_score,a.redline_failed,a.needs_review,coalesce((select string_agg(reason,' / ') from assessments where attempt_id=a.id),'') reasons from attempts a join tasks t on t.id=a.task_id join users u on u.id=a.user_id"+member+" where a.status<>'in_progress'",[req.claims.sub])
 const csv=results.map(r=>Object.values(r).map(v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
 reply.header('Content-Disposition','attachment; filename="admission.csv"').type('text/csv;charset=utf-8')
 return '\ufeff学生,任务,岗位,成绩,触红线,待复核,评分依据\r\n'+csv
})
const caseSql="select c.id,c.version,c.status,c.title,c.schema_json,c.revision,p.override_json from case_versions c left join variant_patches p on p.base_case_version_id=c.id and p.patch_code='winter'"
app.get(t+'cases',teacher,async(req:any)=>rows(caseSql+" where c.status='published' or c.created_by=$1 order by version desc",[req.claims.sub]))
app.post(t+'cases',teacher,async(req:any)=>{
 const x=z.object({title:text,schema_json:z.record(z.unknown()),override_json:z.record(z.unknown())}).parse(req.body)
 if(!validateCaseGraph(x.schema_json,x.override_json).ok||!validateCaseGraph(x.schema_json).ok)reject(409,'CASE_GRAPH_INVALID','题本结构校验失败')
 return tx(async c=>{
 await c.query('select pg_advisory_xact_lock(91283)')
 const v=await one("insert into case_versions(case_code,version,title,status,schema_json,rubric_json,created_by) select 'ethanol_export',max(version)+1,$1,'draft',$2,$3,$4 from case_versions returning id,version",[x.title,x.schema_json,JSON.stringify(criteria),req.claims.sub],c)
 await c.query("insert into variant_patches(base_case_version_id,patch_code,title,override_json,status) values($1,'winter','低温交接复查',$2,'draft')",[v.id,x.override_json])
 return v
 })
})
app.get(a+'cases',admin,async()=>rows(caseSql+' order by version desc'))
for(const op of ['validate','publish','archive'])app.post(a+'cases/:id/'+op,admin,async(req:any)=>{
 const result=await tx(async c=>{
 await c.query('select pg_advisory_xact_lock(91283)')
 const v=await one(caseSql+' where c.id=$1 for update of c',[req.params.id],c)
 if(!v)reject(404,'NOT_FOUND','题本不存在')
 if(op==='archive'){
 if(v.status!=='draft')conflict()
 await c.query("update case_versions set status='archived',revision=revision+1 where id=$1",[v.id])
 return {ok:true,errors:[]}
 }
 const errors=[...validateCaseGraph(v.schema_json).errors,...validateCaseGraph(v.schema_json,v.override_json??{}).errors]
 if(op==='publish'){
 if(errors.length)reject(409,'CASE_GRAPH_INVALID','题本校验未通过')
 if(v.status!=='draft')conflict()
 await c.query("update case_versions set status='archived' where status='published' and case_code='ethanol_export'")
 await c.query("update case_versions set status='published',approved_at=now(),approved_by=$1,revision=revision+1 where id=$2",[req.claims.sub,v.id])
 await c.query("update variant_patches set status='published' where base_case_version_id=$1",[v.id])
 }
 return {ok:!errors.length,errors}
 })
 if(op!=='validate')await audit(req,op,'case',req.params.id,{})
 return result
})
app.get(a+'users',admin,async()=>({users:await rows('select id,account,display_name,role,is_active,version from users order by account'),classes:await rows('select id,name from classes')}))
const user=z.object({account:text.max(64),display_name:text.max(60),password:z.string().min(8).max(72),role,class_id:z.string().uuid().optional()})
app.post(a+'users',admin,async(req:any)=>{
 const list=z.array(user).min(1).max(100).parse(Array.isArray(req.body)?req.body:[req.body])
 const ids=await tx(async c=>{
 const out:string[]=[]
 for(const u of list){
 const r=await one("insert into users(account,display_name,password_hash,role) values($1,$2,crypt($3,gen_salt('bf',10)),$4) returning id",[u.account,u.display_name,u.password,u.role],c)
 if(u.class_id&&u.role!=='admin')await c.query("insert into class_members values($1,$2,$3)",[u.class_id,r.id,u.role])
 out.push(r.id)
 }
 return out
 })
 await audit(req,'create','users',ids[0],{ids})
 return {ids}
})
app.patch(a+'users',admin,async(req:any)=>{
 const u=z.object({id:z.string().uuid(),role,is_active:z.boolean(),class_id:z.string().uuid().optional(),version:z.number().int()}).parse(req.body)
 if(u.id===req.claims.sub)reject()
 await tx(async c=>{
 if(!await one('update users set role=$1,is_active=$2,version=version+1 where id=$3 and version=$4 returning id',[u.role,u.is_active,u.id,u.version],c))conflict()
 await c.query(u.role==='admin'?'delete from class_members where user_id=$1':'update class_members set role=$2 where user_id=$1',u.role==='admin'?[u.id]:[u.id,u.role])
 if(u.class_id&&u.role!=='admin')await c.query('insert into class_members values($1,$2,$3) on conflict(class_id,user_id) do update set role=excluded.role',[u.class_id,u.id,u.role])
 })
 await audit(req,'update','users',u.id,u)
 return {ok:true}
})
app.get(a+'ai-config',admin,async()=>({...await one('select version,config from settings where id=1'),offline_eval:process.env.ANDUN_PUBLIC!=='1',thinking:env.DEEPSEEK_THINKING,api_key_set:!!env.DEEPSEEK_API_KEY}))
app.patch(a+'ai-config',admin,async(req:any)=>{
 const x=z.object({version:z.number().int(),config:z.object({model:z.string().regex(/^deepseek-[a-z0-9.-]+$/),coach_ms:z.number().int().min(100).max(5000),grader_ms:z.number().int().min(100).max(15000),daily_tokens:z.number().int().min(0).max(100000000),coach_per_hour:z.number().int().min(0).max(500),banned:z.array(text),skills:z.array(z.enum(['coach','grader']))}).strict()}).parse(req.body)
 if(!await one('update settings set config=$1,version=version+1 where id=1 and version=$2 returning version',[x.config,x.version]))conflict()
 await audit(req,'update','ai-config','1',x)
 return {ok:true}
})
app.post(a+'eval-suite/run',admin,async(req:any,reply)=>{
 const job=await enqueue('evaluate',{},id())
 await audit(req,'run','eval',String(job.id),{})
 return reply.code(202).send({job_id:job.id})
})
app.get(a+'eval-suite/run',admin,async(req:any)=>{
 const job=req.query.id?await queues.evaluate.getJob(req.query.id):null
 const report=await readFile(path('metrics/eval-report.json'),'utf8').then(JSON.parse).catch(()=>null)
 return {status:await job?.getState(),report}
})
app.get(a+'audit',admin,async(req:any)=>{
 const [logs,invocations]=await Promise.all([rows('select * from audit_logs order by created_at desc limit 100'),rows('select * from ai_invocations where ($1::text is null or prompt_version=$1) and ($2::text is null or skill_content_hash=$2) and ($3::text is null or kb_version=$3) order by created_at desc limit 150',[req.query.prompt_version,req.query.skill_content_hash,req.query.kb_version])])
 const stats=await one(`select count(*) filter(where needs_review) pending,count(*) total from attempts where status<>'in_progress'`)
 const agreement=await one(`select round(avg((h.verdict=b.verdict)::int)*100,1) pct from assessments h join assessments b using(attempt_id,rubric_item_id) where h.layer='teacher' and b.layer='ai'`)
 return {logs,invocations,stats,agreement:agreement.pct}
})
