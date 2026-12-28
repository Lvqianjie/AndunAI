import * as T from 'three'
import {basic,canvasTex,sign,solid,print} from './parts.js'
import {sample,instruments,fmt,channels} from './signals.js'
import {tanks} from './access.js'
const {PI,cos,sin}=Math
const tau=2*PI
function face(g,w,h,id,r){
 const [key,unit]=instruments[id],v=r[key]
 g.fillStyle='#fbfaf1';g.fillRect(0,0,w,h)
 for(const [a,b,c] of [[0,.18,'#c23935'],[.18,.28,'#df9b21'],[.28,.35,'#168664'],[.35,.4,'#df9b21'],[.4,.5,'#c23935']]){g.beginPath();g.strokeStyle=c;g.lineWidth=12;g.arc(256,256,242,a*9.424-3.927,b*9.424-3.927);g.stroke()}
 for(let i=0;i<=50;i++){
  const a=-2.356+i*4.712/50
  g.save();g.translate(256,256);g.rotate(a)
  g.fillStyle='#0c1823';g.fillRect(-1.6,-232,i%5?3:6,i%5?18:33);g.restore()
  if(i%10===0)print(g,(i/100).toFixed(1),256+sin(a)*168,256-cos(a)*168,32,'#112538')
 }
 print(g,'MPa',256,156,27,'#152a38')
 print(g,id,256,345,27,'#152a38')
 g.fillStyle='#0e2831';g.fillRect(176,377,160,62)
 print(g,fmt(r,key),256,409,44,'#b7f5cf')
 if(v==null)return
 g.save();g.translate(256,256);g.rotate((v/.5-.5)*4.712)
 g.fillStyle='#bd2521';g.beginPath();g.moveTo(-3,-210);g.lineTo(3,-210);g.lineTo(9,58);g.lineTo(-9,58);g.fill()
 g.beginPath();g.arc(0,0,19,0,tau);g.fill();g.restore()
 print(g,'●',256,254,24,'#3d4a4b')
}
export function metering(scene,k){
 const list=[],lamps=[]
 const add=(id,x,y,z,dir=0,radius=.109)=>{
  const gauge=id.startsWith('PI')
  const tex=canvasTex(gauge?512:256,gauge?512:256,()=>{})
  tex.generateMipmaps=false;tex.minFilter=T.LinearFilter
  const tag=id+' 现场仪表'
  const plane=solid(scene,new T.CircleGeometry(radius,64),basic('#fff',{map:tex}),x,y,z,tag,[0,dir,0])
  const ctx=tex.image.getContext('2d')
  list.push({id,plane,tex,ctx,key:instruments[id][0],gauge})
 }
 for(let [x,s] of [[-3,'A'],[3.5,'B']]){
  const id='PI-101'+s,X=x+1.414,z=2.54,y=2.393
  k.tag=id+' 出口压力表'
  k.pipe('stainless',[[X-.35,y-.471,z-.36],[X,y-.471,z-.36],[X,y-.471,z],[X,y,z]],.021,.071)
  k.cyl('valve',X,1.985,z,.042,.084,'y',8)
  k.cyl('alum',X+.062,1.985,z,.016,.127,'x')
  k.cyl('red',X+.129,1.985,z,.012,.14,'z')
  k.cyl('bright',X,y-.215,z,.055,.096,'y',6)
  k.cyl('dark',X,y,z,.196,.133,'z',48);k.cyl('bright',X,y,z+.057,.195,.048,'z',48)
  k.ring('stainless',X,y,z+.088,.18,.012,'z')
  add(id,X,y,z+.089,0,.171)
  k.plane(sign(id,'#f2f0db','#24313e',3.8),X,y-.321,z+.045,.293,.074)
  k.tag='P-101'+s+' 运行指示'
  k.box('iron',x-.274,1.31,2.643,.34,.181,.147)
  k.plane(sign('RUN','#153243','#ffffff',2.2),x-.327,1.309,2.72,.183,.081)
  k.ring('bright',x-.16,1.31,2.72,.049,.009,'z')
  lamps.push(solid(scene,new T.SphereGeometry(.042,18,12),basic(0x44ff85),x-.16,1.31,2.721,k.tag))
  k.pipe('rubber',[[x-.274,1.31,2.58],[x-.274,1.31,2.45],[x-.575,1.25,2.45]],.022,.065)
 }
 add('GD-101',.69,.86,3.081,0,.104)
 add('GD-102',8,.86,3.141,0,.104)
 for(const t of tanks){
  const X=t.x+1.084,Z=t.z-1.74,Y=t.H+1.396,id=t.id.replace('T','LT')
  k.tag=id+' 液位计'
  k.cyl('stainless',X,Y-.99,Z,.096,1.77)
  for(let y of [Y-1.81,Y-1.745,Y-.265])k.cyl('galv',X,y,Z,.17,.041)
  for(let i=0;i<8;i++)k.cyl('bolt',X+.136*sin(i*PI/4),Y-1.776,Z+.136*cos(i*PI/4),.016,.161,'y',6)
  k.cyl('blue',X,Y,Z,.178,.286,'x')
  k.cyl('alum',X-.157,Y,Z,.159,.056,'x')
  add(id,X-.19,Y,Z,-PI/2,.145)
  k.plane(sign(id,'#18364a','white',3.6),X-.133,Y-.338,Z,.376,.106,[0,-PI/2,0])
 }
 for(let [X,id] of [[6.634,'FT-101'],[7.68,'PT-101']]){
  k.tag=id+' 外输计量'
  k.cyl('bright',X,3.235,-.72,.038,.54)
  k.cyl('valve',X,3.23,-.72,.081,.077,'y',8)
  k.cyl('aqua',X,3.561,-.72,.194,.295,'z')
  k.cyl('bright',X,3.561,-.562,.178,.058,'z')
  add(id,X,3.561,-.529,0,.154)
  k.plane(sign(id,'#123049','#ffffff',3.8),X,3.28,-.531,.51,.14)
 }
 for(const {eye,look,id} of channels){
  
  const dir=new T.Vector3(...look).sub(new T.Vector3(...eye)).normalize()
  const loc=d=>new T.Vector3(...eye).addScaledVector(dir,-d).toArray()
  const [x,y,z]=loc(.29),rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),dir)
  const px=id===6?-17.81:x,pz=eye[2]>7?21.65:id===6?5.41:eye[2]-1.68
  k.tag='V'+id+' 固定机位'
  k.cyl('galv',px,(y-.38)/2,pz,.097,y-.38)
  k.cyl('iron',px,.44,pz,.162,.88);k.box('plinth',px,.108,pz,.54,.216,.54)
  k.rod('beam',[px,y-.38,pz],[x,y-.38,z],.057)
  k.rod('galv',[px,y-1.43,pz],[(px+x)/2,y-.38,(z+pz)/2],.042)
  k.rod('iron',[x,y-.38,z],[x,y,z],.055)
  k.box('white',x,y,z,.267,.245,.437,rot)
  k.box('iron',...loc(.065),.213,.2,.027,rot)
  k.rod('black',loc(.054),loc(.021),.081)
  k.rod('windows',loc(.021),loc(.012),.062)
 }
 const windsock=new T.Group()
 windsock.position.set(-12.8,8.1,-2.59);scene.add(windsock)
 for(let i=0;i<6;i++){
  const m=solid(windsock,new T.CylinderGeometry(.29-.026*i,.264-.026*i,.334,24),i%2?k.m.white:k.m.red,.32*i,-i*.088,0,'风向标',[0,0,1.301])
  m.castShadow=false
 }
 function update(r,t){
  windsock.rotation.y=.12+.13*sin(t*.78)+.039*sin(t*2.16)
  windsock.rotation.z=.035*sin(t*1.36)
  lamps.forEach((m,i)=>m.material.color.set(r.pump==='AB'[i]?0x38ff9e:0x36454c))
  for(const m of list){
   const {id,ctx:g,key,tex,gauge}=m
   if(r[key]===m.last&&m.last!==undefined)continue
   m.last=r[key]
   if(gauge)face(g,512,512,id,r)
   else{
    g.fillStyle='#081e24';g.fillRect(0,0,256,256)
    print(g,id,128,66,28,'#cae6e3')
    print(g,fmt(r,key),128,129,fmt(r,key).length>4?62:74,r[key]==null?'#ffb87a':'#82ffd7')
    print(g,instruments[id][1],128,194,31,'#badbd8')
   }
   tex.needsUpdate=true
  }
 }

 return {list,update}
}
