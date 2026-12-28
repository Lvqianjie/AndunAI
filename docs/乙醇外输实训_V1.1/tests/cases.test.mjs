import { test } from 'node:test'
import assert from 'node:assert/strict'
import { titles,state,client,mutate,assess } from '../engine.mjs'
const begin=(role='field',code='A',mode='train')=>({role,code,mode,step:0,answers:[],marks:[],log:[],safe:false})
const step=(a,choice=0,text='当班记录需进一步核实，先通报。',photo=null)=>mutate(a,{op:'advance',step:a.step,choice,text,photo})
const mark=(a,item)=>mutate(a,{op:'mark',step:a.step,item})
const photo={shot:'data:image/jpeg;base64,YWJj',sample:'08:43',pose:{x:-3,z:8,first:true,zoom:1}}
for(const code in titles)for(const role of ['field','desk']){
 test(code+' / '+role+' 仅返回本岗信息，四个节点均能完成',()=>{
  const a=begin(role,code)
  for(const [i,time] of ['08:43','08:44','08:45','08:45'].entries()){
   const s=state(a)
   assert.equal(s.time,time)
   if(role==='field'){ assert.deepEqual(s.rows,[]);assert.deepEqual(s.alarms,[]) }
   else{
    assert.equal(s.rows.at(-1).time,time)
    assert.equal(s.alarms.length,i&&code!=='B'?1:0)
    if(code==='D')assert.equal(s.rows.at(-1).g1,null)
   }
   step(a)
  }
  assert.equal(state(a),null);assert.equal(assess(a).flags.length,0)
  assert.throws(()=>step(a),/已经提交/)
 })
}
test('点击与框选按位置合并，补标不得发回新帧',()=>{
 const a=begin()
 const evidence={...photo,name:'泵座',point:[-1.8,0,3.2],u:.45,v:.61,area:[.1,.06]}
 mark(a,evidence);mark(a,evidence)
 assert.throws(()=>mark(a,{...evidence,area:[.5,.6]}))
 assert.deepEqual(a.marks[0].area,[.1,.06])
 step(a,1,'',photo)
 assert.ok(state(a).retired)
 assert.throws(()=>mark(a,{...evidence,shot:'data:image/jpeg;base64,bm90cmVhbA=='}),/留存/)
 mark(a,{...evidence,sample:'08:44'})
 assert.deepEqual(a.marks.at(-1).point,[]);assert.equal(a.marks.at(-1).time,'08:43')
 assert.throws(()=>mutate(a,{op:'remove',markId:1,step:1}),/归档/)
 step(a);step(a);step(a)
 assert(assess(a).pending);assert.equal(assess(a).total,null)
})
test('考试屏蔽提示、答案和未发布成绩，关键安全选择单列',()=>{
 const a=begin('desk','A','exam')
 assert.throws(()=>mutate(a,{op:'hint',step:0}))
 assert.equal(client(a).code,null);assert(!('check' in client(a).state))
 assert.equal(client(a).state.rows.length,3)
 step(a);assert.equal(state(a).alarms[0].ack,false)
 mutate(a,{op:'ack',step:1,desc:'知悉'})
 assert(state(a).alarms[0].ack)
 step(a,2);step(a);step(a)
 assert.equal(client(a).result,null);assert.equal(client(a,true).result.flags.length,1)
 a.review={release:false,comment:'尚未发布',total:40}
 assert.equal(client(a).review,null)
 a.review.release=true;assert.equal(client(a).review.total,40)
})
test('两种证据不同，时间对齐。过期节点不能覆盖已提交答卷',()=>{
 const f=begin(), d=begin('desk')
 assert.equal(state(f).marking,true)
 assert.deepEqual(state(d).rows.map(r=>r.g1),[0,4,12])
 step(f);step(d);assert.equal(state(f).beacon,1);assert.equal(state(d).rows.at(-1).g1,26)
 assert.throws(()=>mutate(f,{op:'advance',step:0,choice:0,text:'覆盖'}),/进度/)
 step(d,1);step(f);assert.equal(state(d).rows.at(-1).g1,32)
 assert.match(state(f).feedback,/接报/);assert.match(state(d).feedback,/没有收到/)
})
test('地面、柜前、东侧及无效值的案例差异',()=>{
 const r=begin('field','B');assert(!state(r).crate);assert(state(r).rain)
 step(r);assert(state(r).crate);assert(!state(r).evacuate)
 const c=begin('field','C');step(c);assert.equal(state(c).beacon,2)
 const d=begin('desk','D');assert(state(d).offline);assert.equal(state(d).activePump,'B')
 assert.throws(()=>mark(d,{...photo,name:'V1 监控'}),/离线/)
})
