import test from 'node:test'
import assert from 'node:assert/strict'
import {Motion,ViewDirection} from '../src/motion.js'
import {Walk} from '../src/access.js'

test('双击 W 在阈值内触发平滑奔跑，松键后退出',()=>{
 const m=new Motion()
 m.pressW(0);m.advance(.08,1,0,0,false,false)
 assert.equal(m.run,0)
 m.upW();m.pressW(180);m.advance(.08,1,0,0,false,false)
 assert(m.run>.35)
 m.upW();m.advance(.08,1,0,0,false,false)
 assert(m.run<m.fast+1)
})

test('跳跃使用连续抛物线，水平速度保留，落地回到地面',()=>{
 const m=new Motion();m.vx=1.1;m.vz=-.25
 assert(m.launch());assert.equal(m.launch(),false)
 const h=[]
 for(let i=0;i<24;i++){m.advance(.025,0,0,0,false,false);h.push(m.lift)}
 assert(Math.max(...h)>.35)
 assert(h.some((v,i)=>i&&v>h[i-1]))
 assert(h.some((v,i)=>i&&v<h[i-1]))
 assert.equal(m.jump,null);assert.equal(m.lift,0)
 assert(Math.abs(Math.hypot(m.vx,m.vz)-Math.hypot(1.1,-.25))<.0001)
})

test('跳跃限于地面漫游区，不可在登高通道、路线带路或设备区起跳',()=>{
 const w=new Walk()
 assert.equal(w.canJump({x:-8.54,y:0,z:8.37}),true)
 assert.equal(w.canJump({x:-8.54,y:1.96,z:0,track:'west'}),false)
 assert.equal(w.canJump({x:-3,y:0,z:2.5}),false)
 const p={x:-8.54,y:0,z:8.37,az:0,el:0};w.go(p,'A')
 assert.equal(w.canJump(p),false)
})

test('人物可从南侧通道漫游至泵组前观察带，且不穿入泵体维护区',()=>{
 const w=new Walk(),p={x:-6.6,y:0,z:4.8,az:0,el:0}
 let minZ=p.z
 for(let i=0;i<180;i++){
  w.move(p,.04,1,0,false)
  minZ=Math.min(minZ,p.z)
 }
 assert(minZ<3.9,'未能从南侧巡检通道进入泵组前观察带')
 assert.equal(w.canJump({x:-3,y:0,z:2.5}),false,'泵组设备安全距离内不应允许起跳')
})

test('跟随视角转向随角色移动，自由观察保留独立视线',()=>{
 const p={x:0,y:0,z:0,az:0,el:0},v=new ViewDirection(true)
 v.align(p);v.update(p,{travel:1,yaw:Math.PI/2,dir:1},.2,false)
 assert(Math.abs(v.facing-Math.PI/2)<.001)
 v.toggle(p);const before=v.az
 v.update(p,{travel:1,yaw:0,dir:1},.2,false)
 assert.equal(v.az,before)
})
