import test from 'node:test'
import assert from 'node:assert/strict'
import {state,mutate} from '../engine.mjs'
import {Walk,routes,pointAt,tanks,spans,stations} from '../src/access.js'
import {sample,channels,fmt} from '../src/signals.js'
const init=(role,code='A',step=0)=>({role,step,code,mode:'train',answers:[],marks:[],log:[],safe:false})
test('五段通道往返连续，无垂直跳跃或越界，分段停步可从原进度续行',()=>{
 const walk=new Walk(),p={...stations.start,az:0,el:0}
 for(const id of ['A','T-101','T-102','yard','rack','T-102','B','meter','start']){
  walk.go(p,id)
  for(let i=0;i<5500&&walk.dest;i++){
   if(i===481){walk.stop();walk.go(p,id)}
   const q={...p}
   walk.move(p,.04,0,0,false)
   assert(Math.hypot(p.x-q.x,p.z-q.z)<.07)
   assert(Math.abs(p.y-q.y)<.021&&p.y>=0)
   if(p.track){
    const t=pointAt(routes[p.track],p.u)
    assert(Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z)<.001)
   }
  }
  assert.equal(walk.dest,null)
  assert(Math.hypot(p.x-stations[id].x,p.z-stations[id].z,p.y-stations[id].y)<.01,id)
 }
})
test('踏步与休息平台同源，屋面及廊道均可手动上行和退回',()=>{
 for(const path of [...spans,...tanks.map(t=>t.arc)]){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i]
   assert(Math.abs(a.y-b.y)<.19)
   assert(Math.hypot(a.x-b.x,a.z-b.z)>.28)
  }
 }
 for(const r of Object.values(routes)){
  const p={...r.path[0],az:pointAt(r,0).yaw,el:0,track:r.id},w=new Walk()
  for(let i=0;i<2000&&p.u<r.total;i++)w.move(p,.04,1,0,false)
  assert.equal(p.u,r.total,r.id)
  w.move(p,.04,0,0,false)
  for(let i=0;i<2000&&p.track===r.id;i++)w.move(p,.04,-1,0,false)
  assert.equal(p.track,r.from,r.id)
 }
})
test('同一秒双岗位、运行泵与总管信号一致，独立失效状态保留，历史样本固定',()=>{
 for(const c of 'ABCD')for(let stage=0;stage<4;stage++){
  const f=state(init('field',c,stage)),d=state(init('desk',c,stage)),base=d.rows.at(-1)
  const read=new Set()
  for(let t=90;t<120;t++){
   const field=sample(f,t),desk=sample(d,t)
   for(const k of ['g1','g2','flow','pressure','pa','pb','level','reserve'])assert.equal(fmt(field,k),fmt(desk,k))
   assert.equal(field.pump==='A'?field.pa:field.pb,field.pressure)
   assert(Math.abs(field.pressure-base.pressure)<.0041)
   assert.equal(field.g1,base.g1)
   if(c==='D')assert.equal(fmt(field,'g1'),'失效')
   read.add(field.pressure)
  }
  assert(read.size>3)
  if(!stage){
   assert.deepEqual(sample(f,93,true),sample(f,96,true))
   assert.equal(sample(f,93,true).time,'08:42')
  }
 }
})
test('固定机位编号独立，全部可引用静帧，离线机位禁止写入画面',()=>{
 assert.equal(new Set(channels.map(({eye})=>eye.join('/'))).size,8)
 const a=init('desk'),d=init('desk','D')
 for(const {id} of channels){
  const command={op:'mark',step:0,item:{name:'V'+id+' 监控',sample:'08:43',shot:'data:image/jpeg;base64,YWJj'}}
  mutate(a,command)
  assert.equal(a.marks.at(-1).shot,command.item.shot)
  if(id===1)assert.throws(()=>mutate(d,command),/离线/)
  else mutate(d,command)
 }
})
