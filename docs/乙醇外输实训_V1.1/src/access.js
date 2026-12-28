// 坐标单位为米。几何绘制、步高、停步点和路线均从本表生成。
const {sin,cos,hypot,atan2,PI}=Math
const pt=(x,y,z)=>({x,y,z}),flat=(x,z)=>pt(x,0,z)
export const tanks=[{x:-6.65,z:-15.92,r:4.88,h:10.1,id:'T-101',n:63},{x:6.65,z:-15.92,r:4.61,h:9.73,id:'T-102',n:60}]
export const spans=[],routes={},stations={}
function straight(a,b,count=1){
 const list=[a]
 for(let i=1;i<=count;i++)list.push(pt(a.x+(b.x-a.x)*i/count,a.y+(b.y-a.y)*i/count,a.z+(b.z-a.z)*i/count))
 return list
}
function bridge(x,z,dx,dz,n,h){
 const node=(u,v)=>pt(x+dx*u,v,z+dz*u)
 const a=node(-n*.298-.87,0),b=node(-.87,h),c=node(.87,h),d=node(n*.298+.87,0)
 const path=[...straight(a,b,n),...straight(b,c,3).slice(1),...straight(c,d,n).slice(1)]
 spans.push(path);return path
}
function link(id,name,path,from,end,face,tilt=0){
 let total=0
 path.forEach((q,i)=>{if(i)total+=hypot(q.x-path[i-1].x,q.z-path[i-1].z);path[i]={...q,u:total}})
 routes[id]={id,name,path,total,from,end}
 if(end)stations[end]={...path.at(-1),name,face,tilt,id}
}
const west=bridge(-14.38,-5.066,0,-1,11,1.96)
const split=flat(-12.48,-8.03)
link('west','越堤梯', [flat(-14.38,4.72),...west,flat(-14.38,-9.76),flat(-13.17,-9.76),flat(-13.17,-8.03),split],null,'yard',0)
const cross=bridge(-5.6,-7.12,1,0,10,1.72)
link('cross','跨管步桥',[split,flat(-11.1,-7.12),...cross,flat(.95,-7.12),flat(.95,-8.03)],'west','east',0)
for(const t of tanks){
 const {x,z,r,h,n,id}=t,R=r+.88,H=h+1.14
 const off=(n*.32+2*1.34+.7)/R
 let a=PI-off
 const node=(dy)=>({...pt(x+R*sin(a),dy,z+R*cos(a)),a})
 const arc=[node(0)]
 for(let i=1;i<=n;i++){
  a+=.32/R;arc.push(node(H*i/n))
  if(i===n/3||i===n*2/3)for(let j=0;j<4;j++){a+=.335/R;arc.push(node(H*i/n))}
 }
 const top=node(H)
 Object.assign(t,{arc,H,R,top})
 const parent=id==='T-101'?'west':'cross',first=arc[0]
 const approach=flat(first.x-cos(first.a)*1.1,first.z+sin(first.a)*1.1)
 const lane=x-6.51
 link(id,id+' 罐顶',[routes[parent].path.at(-1),flat(lane,-10.36),flat(lane,approach.z-.42),flat(approach.x-.4,approach.z-.42),approach,...arc,pt(x,H,z-R),pt(x,H,z-1.64)],parent,id,-1.98,-.256)
}
const flight=[...straight(flat(10.55,5.64),pt(14.75,2.52,5.64),14),pt(16.05,2.52,5.64),...straight(pt(16.05,2.52,5.64),pt(20.25,5.04,5.64),14).slice(1)]
spans.push(flight)
link('rack','管廊廊道',[flat(9.88,5.64),...flight,pt(21.16,5.04,5.64),pt(21.16,5.04,2.69),pt(10.6,5.04,2.69)],null,'rack',-.95,-.357)
const ground={start:[-8.54,8.37,-.575,-.107,'南侧入口'],A:[-1.58,4.89,0,.331,'A 泵表前'],B:[4.92,4.89,0,.331,'B 泵表前'],meter:[7.12,4.94,0,.34,'总管计量']}
for(const [id,[x,z,face,tilt,name]] of Object.entries(ground))stations[id]={x,y:0,z,face,tilt,name}
export const stops=['start','A','B','meter','yard','T-101','T-102','rack']
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const angle=v=>atan2(sin(v),cos(v))
export function pointAt(r,u){
 const j=r.path.findIndex((q,i)=>i&&q.u>=u-.000001)
 const i=j===-1?r.path.length-1:j,b=r.path[i],a=r.path[i-1],d=b.u-a.u,f=clamp((u-a.u)/d,0,1)
 return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,
  yaw:atan2(a.x-b.x,a.z-b.z),slope:(b.y-a.y)/d,step:d,ratio:f,level:Math.max(a.y,b.y),index:i}
}
// 入口以外限于有护栏的路径。沿路走回岔道后才能换线。
function lineage(r){return r?[...lineage(routes[r.from]),r.id]:[]}
function face(p,a,e,dt){
 const f=1-Math.exp(-5.6*dt)
 p.az+=angle(a-p.az)*f;p.el+=(e-p.el)*f
}
// 地面自由漫游区。南侧巡检通道与泵组前的观察带相连，人物可以用
// WASD 在这些区域连续行走。设备本体、消防柜和灯杆保留安全间距，
// 不能靠自由移动穿入设备或穿过边界。楼梯、罐顶和管廊仍由上面的
// route 几何提供步行面，避免把跳跃或平地移动当成登高许可。
const roamZones=[
 {x0:-16.95,x1:16.98,z0:4.49,z1:11.49},
 {x0:-16.95,x1:16.98,z0:3.18,z1:4.49}
]
const keepOut=[
 // P-101A / P-101B 泵座及电机前后的设备维护范围
 [-5.45,-.55,1.19,3.32],
 [-1.25,1.75,1.19,3.32],
 [.98,6.05,1.19,3.32],
 // F-01 消防器材柜和柜门前的操作面
 [-9.05,-6.95,1.82,3.54],
 // 两只气体探测器、地上式消防栓及其基础
 [.40,.98,2.42,3.04],
 [7.70,8.30,2.48,3.10],
 [-12.78,-11.62,1.78,2.92],
 [11.62,12.78,1.78,2.92],
 // 南侧灯杆基础
 [-15.58,-14.42,8.64,9.80],
 [13.42,14.58,8.64,9.80],
 // 南侧通道标线上的防撞柱
 [-10.55,-9.71,3.04,3.84],
 [-7.28,-6.44,3.04,3.84],
 [6.38,7.22,3.04,3.84],
 [8.97,9.81,3.04,3.84]
]
function clearGround(x,z){
 const zone=roamZones.some(q=>x>=q.x0&&x<=q.x1&&z>=q.z0&&z<=q.z1)
 if(!zone||x>9.99&&z<6.69)return false
 if(keepOut.some(([x0,x1,z0,z1])=>x>=x0&&x<=x1&&z>=z0&&z<=z1))return false
 return !([-15,14].some(u=>hypot(x-u,z-9.22)<.53))
}
const distance=(p,q)=>hypot(q.x-p.x,q.z-p.z)
// 场地通行图。避开灯杆、楼梯基础，不将两点间直线当作可通路。
function groundPath(src,dst){
 const nodes=[src,dst,...[-16,-14,9.52,13.08,15.03,16].flatMap(x=>[7.29,10.47].map(z=>flat(x,z)))]
 const d=nodes.map(()=>Infinity),prev=[],seen=new Set();d[0]=0
 for(;;){
  let i=-1
  for(let j=0;j<d.length;j++)if(!seen.has(j)&&d[j]<Infinity&&(i<0||d[j]<d[i]))i=j
  if(i<0)return []
  if(i===1)break
  seen.add(i);const a=nodes[i]
  nodes.forEach((b,j)=>{
   const length=distance(a,b)
   if(d[j]>d[i]+length&&straight(a,b,Math.ceil(length/.065)).every(q=>clearGround(q.x,q.z))){
    d[j]=d[i]+length;prev[j]=i
   }
  })
 }
 const list=[]
 for(let i=1;i!==0;i=prev[i])list.unshift(nodes[i])
 return list
}
export class Walk {
 stop(){this.dest=null;this.queue=[];this.turning=0}
 canJump(p){return !p.track&&!this.dest&&Math.abs(p.y||0)<.02&&clearGround(p.x,p.z)}
 go(p,id){
  this.stop()
  const dst=stations[id];if(!dst)return
  const a=lineage(routes[p.track]),b=lineage(routes[dst.id])
  let common=0
  while(common<a.length&&a[common]===b[common])common++
  for(let i=a.length-1;i>=common;i--)this.queue.push({track:a[i],dir:-1})
  if(!common){
   const start=a.length?routes[a[0]].path[0]:p,end=b.length?routes[b[0]].path[0]:dst
   const path=groundPath(start,end)
   if(!path.length)return this.stop()
   this.queue.push(...path.map(q=>({ground:q})))
  }else if(a.length===common&&p.u<routes[p.track].total-.001)this.queue.push({track:p.track,dir:1})
  for(let i=common;i<b.length;i++)this.queue.push({track:b[i],dir:1})
  this.dest=dst
 }
 move(p,dt,w,a,look,speedOnGround=1.65,inFlight=false){
  p.y=p.y||0
  const old={...p},manual=Math.hypot(w,a)>.01
  if(manual||look)this.stop()
  if(!manual||look||a||Math.sign(w)!==this.key)this.direction=null
  this.key=Math.sign(w)
  const task=this.queue?.[0],r=routes[p.track]
  if(this.dest&&!task){
   face(p,this.dest.face,this.dest.tilt,dt)
   if(Math.abs(angle(p.az-this.dest.face))<.02&&Math.abs(p.el-this.dest.tilt)<.015)this.stop()
  }else if(task?.ground){
   const target=task.ground,d=distance(p,target),dx=target.x-p.x,dz=target.z-p.z
   if(d<.004)this.queue.shift()
   else{
    const yaw=atan2(-dx,-dz),f=Math.min(1,dt*1.58/d)
    face(p,yaw,-.115,dt)
    if(Math.abs(angle(yaw-p.az))<1.01){p.x+=dx*f;p.z+=dz*f}
   }
  }else if(r||task?.track){
   let route=task?routes[task.track]:r
   if(route!==r){p.track=route.id;p.u=task.dir===1?0:route.total}
   let q=pointAt(route,p.u)
   let dir=task?.dir
   if(!task&&manual){
    const desired=p.az-atan2(a,w)
    if(p.u>=route.total-.001&&this.direction!==-1){
     const next=Object.values(routes).filter(v=>v.from===route.id).map(v=>({v,f:cos(pointAt(v,0).yaw-desired)})).sort((x,y)=>y.f-x.f)[0]
     if(next&&(next.f>Math.max(.35,-cos(q.yaw-desired))||this.direction===1&&Object.values(routes).filter(v=>v.from===route.id).length===1)){route=next.v;p.track=route.id;p.u=0;q=pointAt(route,0)}
    }
    // 持续按住 W 或 S 时保持原行进方向，不在折返梯拐角误判为反向。
    dir=this.direction??(cos(q.yaw-desired)>=0?1:-1)
    if(!this.direction&&Math.abs(cos(q.yaw-desired))<.18)dir=0
    if(w&&!a&&dir)this.direction=dir
   }
   if(dir){
    const next=pointAt(route,p.u+.001*dir),limit=dir>0?route.total:0
    const view=next.yaw+(dir<0?PI:0)
    if(task||Math.abs(w)>.5&&!a)face(p,view+(!task&&w<0?PI:0),Math.atan(next.slope*dir*(w<0?-1:1))*.74-.14,dt)
    if(!task||Math.abs(angle(p.az-view))<1.04){
     const speed=Math.abs(next.slope)>.05?.645:1.32
     const u=clamp(p.u+dir*speed*dt,0,route.total)
     const after=pointAt(route,u)
     const edge=route.path[next.index-(dir<0?1:0)].u
     // 进入梯段时把余下的时间按爬梯速度积分，避免平地步速带入第一阶。
     const fraction=Math.min(1,Math.abs(edge-p.u)/speed/Math.max(dt,1e-6))
     p.u=Math.abs(next.slope)<.05&&Math.abs(after.slope)>.05&&fraction<1
       ?clamp(edge+dir*.645*dt*(1-fraction),0,route.total):u
     const pt=pointAt(route,p.u)
     Object.assign(p,{x:pt.x,y:pt.y,z:pt.z})
     if(Math.abs(p.u-limit)<1e-5){
      if(task)this.queue.shift()
      if(dir<0){p.track=route.from;p.u=routes[p.track]?.total||0}
     }
    }
   }
  }else if(manual){
   const l=Math.max(1,hypot(w,a)),dx=(a*cos(p.az)-w*sin(p.az))/l,dz=(-a*sin(p.az)-w*cos(p.az))/l
   const enter=!inFlight&&['west','rack'].map(id=>routes[id]).find(r=>distance(p,r.path[0])<.54&&cos(pointAt(r,0).yaw-atan2(-dx,-dz))>.55)
   if(enter){
    const start=enter.path[0],d=distance(p,start),f=Math.min(1,dt*1.55/(d||1))
    p.x+=(start.x-p.x)*f;p.z+=(start.z-p.z)*f
    if(d<.006){p.u=0;p.track=enter.id}
   }else{
    const travel=dt*speedOnGround,n=Math.max(1,Math.ceil(travel/.06))
    for(let i=0;i<n;i++){
     const x=p.x+dx*travel/n,z=p.z+dz*travel/n
     if(clearGround(x,p.z))p.x=x
     if(clearGround(p.x,z))p.z=z
    }
   }
  }
  const travel=distance(old,p),q=p.track&&pointAt(routes[p.track],p.u)
  const yaw=travel>.00001?atan2(old.x-p.x,old.z-p.z):p.az
  if(q)q.face=cos(q.yaw-yaw)*(cos(yaw-p.az)<0?-1:1)<0?-1:1
  return {travel,yaw,speed:travel/Math.max(dt,.001),stairs:q&&Math.abs(q.slope)>.01?q:null,dir:cos(yaw-p.az)<0?-1:1}
 }
}

