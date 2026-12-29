import {rows,tx,pool} from '../../../packages/runtime/src/db'

type Request={value:any,resolve:(result:any)=>void,reject:(e:any)=>void}
export function batch(fn:(values:any[])=>Promise<any[]>){
 let group:Request[]=[]
 async function flush(){
 const pending=group
 group=[]
 try{
 const result=await fn(pending.map(x=>x.value))
 pending.forEach((x,i)=>x.resolve(result[i]))
 }catch(e){pending.forEach(x=>x.reject(e))}
 }
 return (value:any)=>new Promise<any>((resolve,reject)=>{
 group.push({value,resolve,reject})
 if(group.length===1)setImmediate(flush)
 })
}
export const active=batch(async list=>{
 const data=await rows("select id,role from users where id=any($1::uuid[]) and is_active",[list.map(x=>x.sub)])
 const found=new Set(data.map(x=>x.id+x.role))
 return list.map(x=>found.has(x.sub+x.role))
})
const readStudent=batch(async list=>{
 const data=await rows(`with permitted as materialized (
 select k.n,k.detail,k.event,a.id,a.task_id,a.user_id,a.version,a.step,a.status,a.role,a.started_at,a.submitted_at,a.deadline,a.variant_patch_id,coalesce(a.case_version_id,t.case_version_id) v_id,t.title,t.mode,t.config_json
 from jsonb_to_recordset($1::jsonb) k(n int, actor uuid, id uuid, event text, detail boolean)
 join attempts a on a.id=k.id and a.user_id=k.actor
 join tasks t on t.id=a.task_id
 join class_members m on m.class_id=t.class_id and m.user_id=k.actor and m.role='student'
 join users u on u.id=k.actor and u.is_active and u.role='student'
 ) select a.*,case when row_number() over(partition by a.v_id)=1 then v.schema_json end schema_json,p.override_json,r.request_hash,r.body prior,
 coalesce((select json_agg(json_build_object('event_id',e.event_id,'op_type',e.op_type,'payload',e.payload,'step',e.step,'signal_time',e.signal_time,'seq',e.seq) order by seq) from attempt_events e where e.attempt_id=a.id),'[]') events,
 case when a.detail then coalesce((select json_agg(json_build_object('source_id',s.source_id,'note',s.note,'camera_or_tag',s.camera_or_tag,'inspection_method',s.inspection_method,'hazard_category',s.hazard_category,'event_id',s.event_id,'signal_snapshot',s.signal_snapshot,'step',s.step) order by created_at) from evidence_items s where s.attempt_id=a.id),'[]') end evidence,
 case when a.mode='train' and a.detail then (select json_agg(q) from (select kind,body from inbox where attempt_id=a.id and kind in ('done','error') order by id desc limit 2) q) end messages
 from permitted a join case_versions v on v.id=a.v_id
 left join variant_patches p on p.id=a.variant_patch_id and p.base_case_version_id=v.id
 left join receipts r on r.actor=a.user_id and r.event_id=a.event`,[JSON.stringify(list.map((x,n)=>({...x,n})))])
 const schemas=new Map(data.filter(x=>x.schema_json).map(x=>[x.v_id,x.schema_json]))
 for(const x of data)x.schema_json=schemas.get(x.v_id)
 const found=new Map(data.map(x=>[x.n,x]))
 return list.map((_,n)=>found.get(n))
})
export const commitStudent=batch(async list=>{
 const seen=new Set<string>()
 const unique=list.filter(x=>{
 const key=x.actor+x.event
 if(seen.has(x.id)||seen.has(key))return false
 seen.add(x.id);seen.add(key)
 return true
 })
 const data=await rows(`with changes as (
 select * from jsonb_to_recordset($1::jsonb) i(id uuid, actor uuid,event text,seq int,step int,op text,kind text,payload jsonb,body jsonb,hash text,stamp int,snap jsonb,score int,hits bool,items jsonb,job uuid)
 ), changed as (
 update attempts a set version=i.seq,step=i.step,status=case when i.op='submit' then 'submitted' else a.status end,
 submitted_at=case when i.op='submit' then now() else a.submitted_at end,
 rule_score=coalesce(i.score,a.rule_score),redline_failed=coalesce(i.hits,a.redline_failed),needs_review=coalesce(i.hits,a.needs_review) or a.budget_block is not null
 from changes i join users u on u.id=i.actor and u.is_active and u.role='student'
 where a.id=i.id and a.user_id=i.actor and a.status='in_progress' and a.version=i.seq-1 and exists(select 1 from tasks t join class_members m on t.class_id=m.class_id where t.id=a.task_id and m.user_id=i.actor and m.role='student' and (i.op='submit' or t.mode='train' or a.deadline is null or a.deadline>now()))
 returning i.*
 ), ev as (
 insert into attempt_events(attempt_id,event_id,seq,step,op_type,signal_time,payload) select id,event,seq,(payload->>'step')::int,op,stamp,payload from changed where op in ('evidence','step','operation')
 ), others as (
 insert into attempt_events(attempt_id,event_id,seq,step,op_type,signal_time,payload) select id,event,seq,(body->>'previous')::int,op,stamp,payload from changed where op in ('submit','intervene')
 ), evidence as (
 insert into evidence_items(attempt_id,event_id,source_id,inspection_method,hazard_category,note,signal_snapshot,step,camera_or_tag,object_key)
 select id,event,payload->>'source_id',payload->>'inspection_method',payload->>'hazard_category',payload->>'note',snap,step,payload->>'camera_or_tag',payload->>'object_key' from changed where op='evidence'
 ), scores as (
 insert into assessments(attempt_id,layer,rubric_item_id,verdict,reason)
 select id,'rule',s.rubric_item_id,s.verdict,s.reason from changed cross join lateral jsonb_to_recordset(items) s(rubric_item_id text,verdict text,reason text)
 ), jobs as (
 insert into delivery(id,kind,body) select job,'grade',jsonb_build_object('attempt_id',id) from changed where job is not null
 ), saved as (
 insert into receipts(actor,event_id,scope,request_hash,body) select actor,event,kind,hash,body-'previous' from changed returning actor,event_id,request_hash,body
 ) select * from saved`,[JSON.stringify(unique)])
 const saved=new Map(data.map(r=>[r.actor+r.event_id,r]))
 return list.map(x=>saved.get(x.actor+x.event))
})

export const openStudent=batch(async input=>tx(async c=>{
 const key=(x:any)=>x.actor+x.task+x.role
 const list=[...new Map(input.map(x=>[key(x),x])).values()]
 const keys=list.map(key)
 await c.query('select pg_advisory_xact_lock(h) from (select distinct hashtext(k) h from unnest($1::text[]) k order by 1) q',[keys])
 const opened=await rows(`with requests as (
 select * from jsonb_to_recordset($1::jsonb) q(actor uuid,task uuid,role text,variant boolean)
 ), eligible as (
 select q.*,t.mode,t.case_version_id,t.end_at,(t.config_json->>'duration')::integer duration,
 coalesce((t.config_json->>'variant')::boolean,false) or q.variant as use_patch,p.id winter,
 prev.id,prev.status,prev.version
 from requests q join users u on u.id=q.actor and u.role='student' and u.is_active
 join tasks t on t.id=q.task and (t.start_at is null or t.start_at<=now()) and (t.end_at is null or t.end_at>now())
 join class_members m on m.class_id=t.class_id and m.user_id=q.actor and m.role='student'
 left join variant_patches p on p.base_case_version_id=t.case_version_id and p.patch_code='winter' and p.status='published'
 left join lateral (select id,status,version from attempts where user_id=q.actor and task_id=t.id and role=q.role order by started_at desc limit 1) prev on true
 for share of t
 ), created as (
 insert into attempts(task_id,user_id,role,variant_patch_id,case_version_id,status,kb_version_id,deadline)
 select task,actor,role,case when use_patch then winter end,case_version_id,'in_progress',(select id from kb_versions where status='published'),least(now()+make_interval(mins=>coalesce(duration,45)),end_at)
 from eligible where status is distinct from 'in_progress' and (mode='train' or (id is null and not variant)) and (not use_patch or winter is not null)
 returning id,task_id,user_id,role,status,version
 ), events as (
 insert into attempt_events(attempt_id,event_id,seq,step,op_type,signal_time,payload)
 select id,gen_random_uuid()::text,0,0,'open',0,jsonb_build_object('role',role) from created
 )
 select e.actor,e.task,e.role,coalesce(a.id,e.id) id,coalesce(a.status,e.status) status,coalesce(a.version,e.version) version,e.mode
 from eligible e left join created a on a.task_id=e.task and a.user_id=e.actor and a.role=e.role`,[JSON.stringify(list)],c)
 const found=new Map(opened.map(x=>[key(x),x]))
 return input.map(x=>found.get(key(x)))
}))

const recent=new Map<string,any>()
const checkAccess=batch(async list=>{
 const result=await pool.query({name:'read_current_attempt',text:`with current as materialized (
 select a.id,a.task_id,a.user_id,a.version,a.status,a.deadline from attempts a where a.id=any($1::uuid[])
 ) select a.id,a.user_id,a.version,a.status,a.deadline,t.title,t.mode,t.config_json,
 case when $2::boolean and t.mode='train' then (select json_agg(q) from (select kind,body from inbox where attempt_id=a.id and kind in ('done','error') order by id desc limit 2) q) end messages
 from current a join tasks t on t.id=a.task_id
 join class_members m on m.user_id=a.user_id and m.class_id=t.class_id and m.role='student'
 join users u on u.id=a.user_id and u.is_active and u.role='student'`,values:[list.map(x=>x.id),list.some(x=>x.coach)]})
 const match=new Map(result.rows.map(x=>[x.id,x]))
 return list.map(x=>match.get(x.id))
})
export async function fetchStudent(request:any){
 if(!request.detail)return readStudent(request)
 const frozen=recent.get(request.id)
 if(frozen&&frozen.user_id===request.actor){
 const current=await checkAccess({id:request.id,coach:frozen.events.some(e=>e.op_type==='coach')})
 if(!current||current.user_id!==request.actor)return
 if(frozen.version===current.version&&frozen.status===current.status&&current.mode===frozen.mode)return {...frozen,...current}
 }
 const data=await readStudent(request)
 if(data&&data.events.length<100&&data.evidence.length<64){
 if(recent.size>=160)recent.delete(recent.keys().next().value!)
 recent.set(data.id,data)
 }
 return data
}
