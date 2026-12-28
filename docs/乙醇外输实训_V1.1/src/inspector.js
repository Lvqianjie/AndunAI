import * as T from 'three'
import {mat,solid,PI,Kit,sign} from './parts.js'
const pos=(p,x=0,y=0,z=0)=>{const a=new T.Group();p.add(a);a.position.set(x,y,z);return a}
const oval=(p,c,x,y,z,a,b,d)=>{
 let m=solid(p,new T.SphereGeometry(1,24,16),c,x,y,z);m.scale.set(a,b,d);return m
}
// Rings are [height, half width, half depth, front/back offset].
function tailored(group,cloth,rings,n=32){
 const points=[],indices=[],uv=[]
 for(let j=0;j<rings.length;j++){
  const [y,a,b,z=0]=rings[j]
  for(let i=0;i<=n;i++){
   const t=2*PI*i/n
   points.push(a*Math.sin(t),y,z+b*Math.cos(t));uv.push(i/n,j/(rings.length-1))
   if(j&&i){const b0=j*(n+1)+i;indices.push(b0-n-2,b0-n-1,b0,b0-n-2,b0,b0-1)}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
 return solid(group,g,cloth,0,0,0)
}
export function inspector(scene,m,back='安 全 巡 检'){
 const root=pos(scene), hips=pos(root,0,.963), body=pos(hips), head=pos(body,0,.585,-.009)
 root.name='巡检员';root.userData.person=true
 const suit=mat(0x173050,.04,.83), dark=mat(0x112237,.06,.84), edge=mat(0x344967,.12,.74),stripe=mat(0xc2ced2,.31,.31),skin=mat(0xc7855d,0,.7),white=mat(0xfafbf8,.14,.25)
 const b=new Kit(body,'制服',m)
 tailored(body,suit,[[-.13,.13,.09],[-.07,.177,.129],[.025,.161,.117],[.062,.18,.14],[.08,.16,.13],[.14,.17,.126],[.268,.194,.139],[.385,.201,.139],[.444,.219,.124],[.493,.196,.096],[.539,.076,.074]])
 tailored(body,dark,[[0,.168,.127],[.041,.167,.125]])
 tailored(body,edge,[[.485,.112,.1],[.553,.091,.092]])
 tailored(body,stripe,[[.304,.204,.144],[.344,.205,.144]])
 b.plane(sign(back,'#1b3047','#f3f3ed',4.6,'',false),0,.417,.137,.235,.058)
 b.box('dark',0,.021,.128,.07,.052,.018)
 for(const s of [-1,1]){
  b.box(dark,s*.132,.154,.084,.064,.114,.024,[0,s*.77,0])
  b.box(edge,s*.132,.204,.085,.076,.03,.029,[0,s*.77,0])
 }
 b.end()
 oval(head,skin,0,.068,-.013,.091,.133,.102)
 oval(head,skin,0,-.042,.001,.067,.106,.072)
 oval(head,m.black,0,.104,.016,.099,.117,.099)
 const hard=new Kit(head,'安全帽',m)
 tailored(head,white,[[.099,.104,.123],[.11,.124,.142],[.175,.116,.133],[.204,.098,.117],[.223,.071,.09],[.232,.035,.05],[.236,0,0]],48)
 hard.ball(white,0,.113,-.022,.141,.012,.18)
 hard.box(white,0,.224,.005,.046,.027,.182)
 hard.box(dark,0,.077,.108,.108,.022,.018)
 hard.cyl(m.alum,0,.077,.125,.014,.012,'z')
 for(let s of [-1,1]){
  hard.ball(skin,s*.094,.048,.009,.018,.032,.021)
  hard.box(dark,s*.098,.075,-.05,.009,.016,.112)
  hard.rod(dark,[s*.096,.11,.044],[s*.077,-.038,-.014],.008)
 }
 hard.ball(mat(0x617b88,.12,.21),0,.067,-.1,.106,.038,.023)
 hard.end()
 const limbs=[]
 for(const s of [-1,1]){
  const arm=pos(body,s*.218,.418),elbow=pos(arm,0,-.294),leg=pos(hips,s*.097,-.052),knee=pos(leg,0,-.414),foot=pos(knee,0,-.402)
  arm.rotation.z=s*.105;leg.rotation.z=s*.031;knee.rotation.z=-s*.017
  oval(arm,suit,0,-.029,0,.077,.107,.094)
  tailored(arm,suit,[[-.33,.061,.073],[-.267,.069,.072],[-.215,.072,.078],[-.087,.081,.087],[.016,.068,.082]])
  tailored(arm,stripe,[[-.2,.076,.083],[-.168,.078,.085]])
  tailored(elbow,suit,[[-.248,.044,.043],[-.21,.059,.055],[-.17,.056,.053],[-.071,.068,.068],[0,.065,.074],[.014,.055,.067]])
  tailored(elbow,dark,[[-.278,.039,.042],[-.241,.046,.047]])
  oval(elbow,dark,0,-.332,0,.043,.089,.052)
  oval(elbow,edge,-s*.032,-.316,-.022,.021,.05,.02)
  tailored(leg,suit,[[-.447,.071,.072],[-.401,.082,.081],[-.318,.077,.089],[-.12,.09,.112],[.004,.098,.116],[.088,.074,.089]])
  const pocket=new Kit(leg,'工具袋',m)
  pocket.box(dark,s*.083,-.214,.003,.029,.16,.127);pocket.box(suit,s*.092,-.156,0,.029,.056,.131);pocket.end()
  tailored(knee,dark,[[-.369,.07,.071],[-.328,.076,.078],[-.3,.064,.076],[-.18,.081,.09,.012],[-.094,.08,.079,.008],[-.055,.082,.082],[0,.08,.08],[.036,.07,.073]])
  tailored(knee,stripe,[[-.265,.079,.085],[-.23,.081,.087]])
  oval(foot,m.black,0,.004,-.052,.077,.079,.148)
  oval(foot,m.rubber,0,-.058,-.05,.082,.034,.155)
  tailored(foot,m.black,[[0,.08,.089],[.154,.073,.079]])
  limbs.push({s,arm,elbow,leg,knee,foot})
 }
 const sh=new Kit(root,'落影',m);sh.shade(0,0,1,.85,.025);sh.end()
 let phase=0,weight=0
 return {root,animate(dt,v,dir,t,pitch,stairs){
  phase+=dt*v*5.34;weight=T.MathUtils.damp(weight,Math.min(1,v*.89),12,dt)
  body.rotation.z=weight*.023*Math.sin(phase)
  body.rotation.x=-(stairs?.145:.068)*weight+Math.sin(t*1.64)*.005
  head.rotation.x=T.MathUtils.clamp(pitch,-.43,.34)
  // 双连杆求逆运动学。支撑足固定于踏面，摆动足跨越下一阶，鞋底保持水平。
  const feet=limbs.map(({s})=>{
   if(stairs){
    const {step,ratio,index,slope}=stairs,rise=step*slope
    const swing=v>.01&&(index%2===0)===(s===1),u=ratio*ratio*(3-2*ratio)
    const reach=(.5-ratio+(swing?2*u-1:0))*step
    const ground=Math.max(0,rise)-rise*ratio
    const lift=swing?.112*Math.sin(PI*ratio):0
    return {reach:reach*stairs.face-.036,lift:ground+(swing?(2*u-1)*rise+lift:0)}
   }
   const f=(phase/(PI*2)+(s<0?.5:0))%1,swing=f>.5,u=(f-.5)*2
   return {reach:dir*weight*.275*(swing?2*u*u*(3-2*u)-1:1-4*f),lift:swing?weight*.104*Math.sin(PI*u):0}
  })
  hips.position.y=Math.min(.956,...feet.map(({reach,lift})=>.144+lift+Math.sqrt(.808**2-reach**2)))
  for(const [i,{arm,elbow,leg,knee,foot}] of limbs.entries()){
   const {reach,lift}=feet[i],a=.414,b=.402
   const drop=hips.position.y-.144-lift,d=Math.hypot(reach,drop)
   const acos=x=>Math.acos(T.MathUtils.clamp(x,-1,1))
   leg.rotation.x=Math.atan2(reach,drop)+acos((a*a+d*d-b*b)/(2*a*d))
   knee.rotation.x=acos((a*a+b*b-d*d)/(2*a*b))-PI
   foot.rotation.x=-leg.rotation.x-knee.rotation.x
   arm.rotation.x=-reach*1.21-.062;elbow.rotation.x=.18+.17*weight
  }
 }}
}
