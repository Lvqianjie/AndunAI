import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {seedKnowledge} from '../packages/runtime/src/knowledge'
import {Client} from 'pg'
import {path,env} from '../packages/runtime/src/env'
import {pool,tx,one} from '../packages/runtime/src/db'
import {ethanol,winter,criteria} from '../packages/sim-engine/src/case'
const url=new URL(env.DATABASE_URL)
const name=url.pathname.slice(1)
if(!/^andun_[a-z0-9_]+$/.test(name))throw Error('Dedicated andun database required')
const upgrade=process.argv[2]==='upgrade-public'
if(upgrade&&!/^andun_public_[a-f0-9]{12}$/.test(name))throw Error('Public database required')
if(!upgrade){
url.pathname='/postgres'
const admin=new Client({connectionString:url.href})
await admin.connect()
try{if(!(await admin.query('select 1 from pg_database where datname=$1',[name])).rowCount)await admin.query('create database "'+name+'"')}finally{await admin.end()}
}
const ddl=await readFile(path('docs/codex/02_DATABASE.sql'),'utf8')
const hash=createHash('sha256').update(ddl).digest('hex')
await tx(async c=>{
 const get=(s:string,p:any[]=[])=>one(s,p,c)
 await c.query("select pg_advisory_xact_lock(62711)")
 await c.query('create table if not exists migrations(id text primary key,digest text not null)')
 const prev=await get("select digest from migrations where id='02'")
 if(upgrade&&!prev)throw Error('Existing deployment required')
 if(!prev){await c.query(ddl);await c.query("insert into migrations values('02',$1)",[hash])}
 else if(prev.digest!==hash){
 if(prev.digest!=='77324d1475a8d95d0a2b1af26dec4574875603ec2eb0f285af0aac056e9b2231'||!ddl.includes('CREATE TABLE kb_versions'))throw Error('DDL digest mismatch')
 await c.query(ddl.slice(ddl.indexOf('CREATE TABLE kb_versions')))
 await c.query("update migrations set digest=$1 where id='02'",[hash])
 }
 await c.query(`
 create unique index if not exists single_kb on kb_versions(status) where status='published';
 alter table kb_versions add column if not exists revision int not null default 0;
 alter table kb_versions add column if not exists base_id uuid references kb_versions;
 alter table attempts add column if not exists kb_version_id uuid references kb_versions;
 alter table attempts add column if not exists budget_block text;
 create table if not exists token_ledger(scope text, period text, used bigint not null, primary key(scope,period));
 create or replace function enforce_snapshot() returns trigger language plpgsql as $body$
 begin
 if tg_table_name='kb_versions' then
 if tg_op='DELETE' and old.status='draft' then return old; end if;
 if old.status='draft' or (tg_op='UPDATE' and old.status='published' and new.status='archived' and (to_jsonb(old)-'status')=(to_jsonb(new)-'status')) then return new; end if;
 else
 if tg_op='UPDATE' and old.kb_version_id<>new.kb_version_id then raise exception 'KB_IMMUTABLE'; end if;
 if exists(select 1 from kb_versions where id=case when tg_op='DELETE' then old.kb_version_id else new.kb_version_id end and status='draft' for update) then
 if tg_op='DELETE' then return old; end if;
 return new;
 end if;
 end if;
 raise exception 'KB_IMMUTABLE';
 end $body$;
 create or replace trigger frozen_kb before update or delete on kb_versions for each row execute function enforce_snapshot();
 create or replace trigger frozen_assets before insert or update or delete on kb_assets for each row execute function enforce_snapshot();
 create table if not exists receipts(actor uuid references users,event_id text,scope text,request_hash text,body jsonb,primary key(actor,event_id));
 create table if not exists settings(id int primary key,config jsonb not null,version int not null default 0);
 create table if not exists inbox(id bigint generated always as identity primary key,attempt_id uuid references attempts on delete cascade,kind text not null,body jsonb not null,created_at timestamptz default now());
 create index if not exists inbox_lookup on inbox(attempt_id,id);
 create table if not exists delivery(id uuid primary key default gen_random_uuid(),kind text not null,body jsonb not null,created_at timestamptz default now());
 create table if not exists case_owners(id uuid primary key references case_versions,owner uuid references users);
 create index if not exists event_lookup on attempt_events(attempt_id,op_type,seq);
 create index if not exists member_lookup on class_members(user_id,class_id);
 create index if not exists task_lookup on tasks(class_id);
 create index if not exists job_lookup on attempts(task_id);
 create unique index if not exists student_once on attempts(task_id,user_id,role) where status='in_progress';
 alter table users add column if not exists version int not null default 0;
 alter table case_versions add column if not exists revision int not null default 0;
 alter table assessments add column if not exists score numeric(5,2);
 alter table attempts add column if not exists deadline timestamptz;
 alter table ai_invocations add column if not exists usage_json jsonb;
 alter table attempts add column if not exists case_version_id uuid references case_versions;
 update attempts a set case_version_id=t.case_version_id from tasks t where t.id=a.task_id and a.case_version_id is null;
 create unique index if not exists ai_once on assessments(attempt_id,rubric_item_id) where layer='ai';
 create index if not exists attempt_latest on attempts(user_id,task_id,started_at desc);
 update tasks set task_code=case task_code when 'ETH101' then '361101' else '361102' end where task_code in ('ETH101','ETH102') and config_json->>'course'='化工安全生产';
 `)
 await c.query('insert into settings(id,config) values(1,$1) on conflict do nothing',[{model:env.DEEPSEEK_MODEL,coach_ms:env.COACH_TIMEOUT_MS,grader_ms:env.GRADER_TIMEOUT_MS,banned:['正确答案','你答错了','采分点','应该选'],skills:['coach','grader']}])
 await c.query(`update settings set config='{"daily_tokens":500000,"coach_per_hour":12}'::jsonb || config where id=1 and not (config ?& array['daily_tokens','coach_per_hour'])`)
 if(upgrade){
 const operator=await get("select id from users where role='admin' order by id limit 1")
 if(!operator)throw Error('Missing administrator')
 await seedKnowledge(c,operator.id)
 const role='andun_app_'+name.slice(-12)
 await c.query('grant select,insert,update,delete on kb_versions,kb_assets,token_ledger to '+role)
 await c.query("update attempts set kb_version_id=(select id from kb_versions where status='published') where kb_version_id is null")
 return
 }
 if(process.argv[2]!=='seed')return
 const ids:Record<string,string>={}
 for(const [role,label] of [['student','陈同学'],['teacher','周老师'],['admin','实训管理员']]){
 await c.query("insert into users(account,display_name,password_hash,role) values($1,$2,crypt($3,gen_salt('bf',10)),$1) on conflict do nothing",[role,label,process.env.SEED_PASSWORD||'Andun!2026'])
 ids[role]=(await get('select id from users where account=$1',[role])).id
 }
 await seedKnowledge(c,ids.admin)
 await c.query("insert into classes(code,name) values('C01','化工安全实训一班') on conflict do nothing")
 const cls=(await get("select id from classes where code='C01'")).id
 for(const r of ['student','teacher'])await c.query("insert into class_members values($1,$2,$3) on conflict do nothing",[cls,ids[r],r])
 await c.query("insert into case_versions(case_code,version,title,status,schema_json,rubric_json,created_by,approved_by,approved_at) values('ethanol_export',1,'乙醇外输泵区','published',$1,$2,$3,$3,now()) on conflict do nothing",[ethanol,JSON.stringify(criteria),ids.admin])
 const cv=(await get("select id from case_versions where case_code='ethanol_export' and version=1")).id
 await c.query("insert into variant_patches(base_case_version_id,patch_code,title,override_json,status) select $1,'winter','低温交接复查',$2,'published' where not exists(select 1 from variant_patches where base_case_version_id=$1 and patch_code='winter')",[cv,winter])
 for(const [mode,code,title] of [['train','361101','泵区巡检与复判'],['exam','361102','乙醇外输岗位考核']])await c.query('insert into tasks(class_id,case_version_id,mode,task_code,title,config_json,created_by) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing',[cls,cv,mode,code,title,{duration:45,release:false,course:'化工安全生产'},ids.teacher])
})
console.log(name,process.argv[2]||'migration',hash,(await one('select count(*) accounts from users')))
await pool.end()
