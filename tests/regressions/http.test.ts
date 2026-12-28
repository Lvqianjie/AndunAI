import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pool,one,tx} from '../../packages/runtime/src/db'
import {sign} from '../../packages/runtime/src/auth'
import {redis,queues} from '../../packages/runtime/src/queue'
import {app} from '../../apps/api/src/server'
test('login, class and role isolation, sealed exam, concurrent receipts, stale events and replay',async t=>{
 const code='IT'+randomUUID().slice(0,9),user=randomUUID(),cls=randomUUID()
 const [teacher,student,task]=await Promise.all([one("select id from users where account='teacher'"),one("select id from users where account='student'"),one("select id,case_version_id from tasks where task_code='361102'")])
 await tx(async c=>{
 await c.query("insert into users(id,account,password_hash,display_name,role) values($1,$2,crypt($3,gen_salt('bf')),'集成验证','student')",[user,code,code])
 await c.query("insert into classes(id,name,code) values($1,'集成验证',$2)",[cls,code])
 await c.query("insert into class_members select class_id,$1,'student' from class_members where user_id=$2",[user,student.id])
 })
 t.after(async()=>{
 await tx(async c=>{
 await c.query("delete from receipts where actor=$1",[user])
 await c.query("delete from attempts where user_id=$1",[user])
 await c.query("delete from classes where id=$1",[cls])
 await c.query('delete from users where id=$1',[user])
 })
 await app.close();await Promise.all(Object.values(queues).map(q=>q.close()));await redis.quit();await pool.end()
 })
 const request=async(path:string,body?:any,token?:string)=>{
 const res=await app.inject({method:body?'POST':'GET',url:'/api/'+path,headers:token?{authorization:'Bearer '+token}:{},payload:body})
 return {code:res.statusCode,body:res.json()}
 }
 const auth=await request('auth/login',{account:code,password:code})
 assert.equal(auth.code,200)
 const call=(url:string,b?:any)=>request(url,b,auth.body.token)
 assert.equal((await call('admin/users')).code,403)
 assert.equal((await call('teacher/reviews')).code,403)
 assert.equal((await call('student/tasks/join',{task_code:'361102'})).code,200)
 const opened=await call('student/attempts',{task_id:task.id,role:'safety'})
 assert.equal(opened.code,200)
 const path='student/attempts/'+opened.body.id
 const act=(s:string,b?:any)=>call(path+s,b)
 const data=(await act('')).body
 assert(!/rubric|annotation|feedback|hazards|redlines|correct_answer|grader|coach_prompt/.test(JSON.stringify(data)))
 assert.equal((await act('/coach',{event_id:randomUUID(),expected_version:0})).code,403)
 assert.equal((await act('/intervene',{event_id:randomUUID(),expected_version:0})).code,403)
 assert.equal((await act('/report')).code,403)
 const body={event_id:randomUUID(),expected_version:0,step:0,signal_time:0,source_id:'GD-101',inspection_method:'visual',hazard_category:'safety_accessory',note:'查看表头'}
 const two=await Promise.all([act('/evidence',body),act('/evidence',body)])
 assert.equal(two[0].code,200)
 assert.deepEqual(two[0],two[1])
 assert.equal((await act('')).body.evidence.length,1)
 assert.equal((await act('/evidence',{...body,event_id:randomUUID()})).code,409)
 assert.equal((await act('/step',{event_id:randomUUID(),expected_version:1,step:0,judgment:'',reason:'',action:''})).code,200)
 assert.equal((await act('/evidence',{...body,event_id:randomUUID(),expected_version:2})).code,409)
 const token=sign({sub:teacher.id,role:'teacher',class_ids:[cls]})
 await pool.query('delete from class_members where user_id=$1',[user])
 assert.equal((await act('')).code,403)
 const other=await one("insert into tasks(class_id,case_version_id,mode,task_code,title,created_by) values($1,$2,'exam',$3,'隔离测试',$4) returning id",[cls,task.case_version_id,code.slice(2,8),teacher.id])
 const foreign=await one("insert into attempts(task_id,user_id,role,status) values($1,$2,'operator','in_progress') returning id",[other.id,user])
 assert.equal((await request('teacher/attempts/'+foreign.id+'/replay',undefined,token)).code,403)
})
