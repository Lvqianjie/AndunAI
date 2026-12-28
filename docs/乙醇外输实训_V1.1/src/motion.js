// 位置单位为米，时间单位为秒。起跳时保留水平速度，落地后恢复地面输入。
const gravity=9.81,impulse=2.82,duration=2*impulse/gravity
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
export class Motion{
 constructor(){this.clear()}
 clear(){
  this.release();this.jump=null;this.lift=0;this.settle=0
  this.air=0;this.vx=0;this.vz=0;this.groundSpeed=0
 }
 release(){
  this.tapped=-Infinity;this.fast=false;this.run=0
 }
 pressW(ms){
  this.fast=ms-this.tapped<=320
  this.tapped=this.fast?-Infinity:ms
 }
 upW(){this.fast=false}
 launch(){
  if(this.jump||this.settle>0)return false
  this.jump={age:0,x:this.vx,z:this.vz}
  return true
 }
 advance(dt,w,a,yaw,limited,room){
  const j=this.jump
  if(limited)this.release()
  const sprint=this.fast&&w>0&&!limited
  this.run=Math.max(0,Math.min(1,this.run+dt*(sprint?5:-7)))
  const speed=(room?1.32:1.65)+this.run*(room?1.63:2.06)
  this.settle=Math.max(0,this.settle-dt)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  if(j){
   j.age=Math.min(duration,j.age+dt)
   this.lift=Math.max(0,impulse*j.age-gravity*j.age*j.age/2)
   this.air=Math.sin(Math.PI*j.age/duration)
   if(j.age>=duration){
    this.jump=null;this.lift=0;this.air=0;this.settle=.16
   }
   const v=Math.hypot(j.x,j.z)
   return {w:(-j.x*s-j.z*c)/(v||1),a:(j.x*c-j.z*s)/(v||1),speed:v,inFlight:true}
  }
  return {w,a,speed,inFlight:false}
 }
 get landing(){return Math.sin(Math.PI*this.settle/.16)}
 velocity(dx,dz,dt){
  if(!dt)return
  this.vx=dx/dt;this.vz=dz/dt
  this.groundSpeed=Math.hypot(this.vx,this.vz)
 }
}
// 引导行走的方向独立于观察方向，便于转头看沿途表计。
export class ViewDirection{
 constructor(follow=true){this.follow=follow}
 align(p){this.az=p.az;this.el=p.el;this.facing=p.az;this.lateral=0}
 toggle(p){
  this.follow=!this.follow
  if(!this.follow)this.lateral=0
  else if(!p.track){p.az=this.az;p.el=this.el}
 }
 update(p,gait,dt,first){
  const moving=gait.travel>.00001,aim=moving?gait.yaw+(gait.dir<0?Math.PI:0):p.az
  if(this.follow||moving||first)this.facing=aim
  if(!this.follow)return
  // 用相对偏角跟随侧向移动。移动基准仍由角色控制，不会因为相机转动而绕圈。
  const off=!first&&moving&&!p.track?turn(aim-p.az):0
  this.lateral=first?0:this.lateral+turn(off-this.lateral)*(1-Math.exp(-7*dt))
  this.az=p.az+this.lateral;this.el=p.el
 }
}
