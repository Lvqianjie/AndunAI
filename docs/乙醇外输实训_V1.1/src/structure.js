import {sign} from './parts.js'
import {spans,tanks} from './access.js'
const {atan2,cos,sin,hypot,PI}=Math
function rail(k,a,b,base=true){
 const [x,y,z]=a
 k.cyl('gold2',x,y+.553,z,.029,1.122,'y',8)
 k.box('iron',x,y+.024,z,.097,.052,.096)
 for(const h of [.57,1.13])k.rod('gold2',[x,y+h,z],[b[0],b[1]+h,b[2]],.027,10)
 if(base)for(let i=0;i<2;i++)k.bar('gold',[x,y+.036+i*.066,z],[b[0],b[1]+.036+i*.066,b[2]],.066,.036)
}
function fence(k,x,y,z,X,Z){
 const n=Math.ceil(hypot(X-x,Z-z)/1.32)
 const pos=i=>[x+(X-x)*i/n,y,z+(Z-z)*i/n]
 for(let i=0;i<n;i++)rail(k,pos(i),pos(i+1))
 k.cyl('gold2',X,y+.55,Z,.03,1.13)
}
function platform(k,x,z,w,d,y){
 k.box('beam',x,y-.083,z,w,.116,d)
 k.box('galv',x,y-.016,z,w,.032,d)
 const horizontal=w>d,n=Math.floor(Math.max(d,w)/.069)
 for(let i=0;i<n;i++){
  const f=(i+.5)/n-.5
  k.box('iron',x+(horizontal?f*w:0),y+.001,z+(horizontal?0:f*d),horizontal?.02:w-.12,.003,horizontal?d-.12:.02)
 }
}
function stair(k,path,tank){
 const last=path.length-1
 const edge=(i,side,h=0)=>{
  const a=path[i],b=path[i===last?0:last],theta=tank?a.a:atan2(b.x-a.x,b.z-a.z)+(i===last?PI:0)
  return [a.x+.615*side*(tank?sin(theta):cos(theta)),a.y+h,a.z+.615*side*(tank?cos(theta):-sin(theta))]
 }
 for(let i=0;i<last;i++){
  const a=path[i],b=path[i+1],x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=Math.max(a.y,b.y)
  const angle=atan2(b.x-a.x,b.z-a.z),length=hypot(b.x-a.x,b.z-a.z),rot=[0,angle,0]
  k.box('galv',x,y-.034,z,1.24,.068,length+(tank?.039:.002),rot)
  const down=b.y<a.y?1:-1
  const strip=(offset,w,material,h)=>k.box(material,x+offset*sin(angle),y+h,z+offset*cos(angle),1.16,.005,w,rot)
  strip(down*(length/2-.026),.043,'stripe',.002)
  for(let j=0;j<3;j++)strip(down*length*(j*.18-.32),.019,'beam',.001)
  if(i%4===0&&tank&&a.y>.4){
   const inner=[tank.x+tank.r*sin(a.a),a.y-.14,tank.z+tank.r*cos(a.a)]
   k.bar('beam',inner,edge(i,1,-.14),.114,.097)
   k.bar('beam',[inner[0],Math.max(0,a.y-.97),inner[2]],edge(i,1,-.2),.086)
  }
  for(const side of [-1,1]){
   k.bar('iron',edge(i,side,-.049),edge(i+1,side,-.049),.153,.087)
   if(i%3===0||a.y===b.y||i===last-1||path[i-1].y===a.y){
    const end=Math.min(i+(a.y===b.y?1:3),last)
    let n=i+1
    while(n<end&&n%3!==0&&path[n+1].y!==path[n].y)n++
    rail(k,edge(i,side),edge(n,side),false)
   }
   if(!tank&&a.y!==0&&(a.y===b.y&&(length>.5||path[i-1]?.y!==a.y)||a.y!==b.y&&path[i-1]?.y===a.y)){
    const [xx,yy,zz]=edge(i,side,-.11)
    k.box('beam',xx,yy*.5,zz,.122,yy,.122);k.box('precast',xx,.088,zz,.36,.176,.36)
   }
  }
 }
 for(const side of [-1,1])k.cyl('gold2',...edge(last,side,.53),.029,1.2)
}
export function accessSteel(k){
 for(const [i,path] of spans.entries()){
  k.tag=['越堤梯','跨管步桥','管廊钢梯'][i]
  stair(k,path)
 }
 for(const t of tanks){
  const {id,x,z,r,R,H,arc}=t
  k.tag=id+' 盘梯'
  stair(k,arc,t)
  const Z=z-R
  k.tag=id+' 罐顶检查平台'
  platform(k,x,Z,1.51,1.42,H)
  platform(k,x,(Z+.71+z-1.02)/2,1.51,R-1.73,H)
  // 平台接入盘梯一侧留口，末端护栏封闭。
  fence(k,x-.72,H,Z-.674,x+.74,Z-.674)
  fence(k,x-.72,H,Z-.674,x-.72,z-1.1)
  fence(k,x+.72,H,Z+.63,x+.72,z-1.1)
  fence(k,x-.72,H,z-1.1,x+.72,z-1.1)
  for(let d=1.24;d<R;d+=1.31)for(const s of [-1,1]){
   const y=H-.33-.105*d
   k.box('iron',x+.58*s,(y+H)/2-.06,z-d,.1,H-y-.07,.1)
   k.box('alum',x+.58*s,y,z-d,.28,.057,.27)
  }
  for(const s of [-1,1])k.bar('beam',[x+s*.56,H-1.43,z-r+.01],[x+s*.56,H-.14,Z-.46],.1)
  k.plane(sign(id+'   罐顶巡检','#005653','#ffffff',5),x,H+.825,z-1.14,1.16,.23,[0,PI,0])
  // 每层罐壁拼缝及检查标尺
  for(let y=1.94;y<H-1;y+=1.6)k.ring('light',x,y,z,r+.003,.011,'y',144)
  for(let i=0;i<50;i++){
   k.box('iron',x-r-.016,.43+i*.192,z,.023,.018,i%5?.12:.27)
   if(!(i%5))k.plane(sign(i/5+' m','#204559','#ffffff',2.5),x-r-.026,.43+i*.192,z-.32,.32,.13,[0,-PI/2,0])
  }
 }
 k.tag='管廊检修通道'
 const y=5.04
 platform(k,21.16,5.64,1.82,1.39,y)
 platform(k,21.16,4.154,1.56,1.58,y)
 platform(k,15.95,2.69,11.98,1.36,y)
 for(const [x,z,X,Z] of [[20.27,6.28,21.88,6.28],[21.88,6.28,21.88,2.07],[21.88,2.07,10.02,2.07],[10.02,2.07,10.02,3.31],[10.02,3.31,20.46,3.31],[20.46,3.31,20.46,5],[20.46,5,20.25,5]])fence(k,x,y,z,X,Z)
 for(let x of [10.24,14.2,18.8,21.38]){
  for(let z of (x>21?[2.21,5.98]:[2.84])){
   k.box('plinth',x,.137,z,.546,.274,.562)
   k.box('beam',x,2.56,z,.184,4.67,.18)
   k.box('iron',x,.305,z,.403,.06,.38)
   k.box('beam',x,4.81,z,.133,.18,2.06)
   for(let s of [-1,1])k.bar('beam',[x,3.91,z],[x,4.71,z+s*.69],.091)
  }
 }
 for(let z of [2.14,3.18])k.box('beam',15.95,4.809,z,11.94,.22,.132)
 k.plane(sign('PR-01   管廊巡检道','#143c55','#ffffff',5),12.35,5.82,3.349,2.05,.417)
 for(const [x,z,txt] of [[-14.39,1.67,'↑   罐组检查通道'],[9.16,5.62,'管廊  →'],[-12.46,-7.03,'T-101    /    T-102   →']]){
   k.plane(sign(txt,'#095c5a','#ffffff',4.5),x,.019,z,1.84,.43,[-PI/2,0,0])
 }
}
