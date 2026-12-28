import {sample,fmt} from './signals.js'
import * as T from 'three'
import {Kit,PI,canvasTex,print,mat,basic,lighting,sign,textureMat} from './parts.js'
const h=PI/2
function standby(){
 const t=canvasTex(1080,608,g=>{g.fillStyle='#081f30';g.fillRect(0,0,1080,608)})
 t.generateMipmaps=false;t.minFilter=T.LinearFilter
 return t
}
export function room(m,env,cctv){
 const scene=new T.Scene();scene.name='中控室'
 const sun=lighting(scene,env,true);sun.castShadow=false
 const k=new Kit(scene,'中控室',m)
 const anchors=[]
 const monitors=[standby(-1),standby(0),standby(1)]
 const wood=mat(0x95735a,.03,.62),grey=mat(0x818f9e),off=mat(0xdddeda),beige=mat(0xced0d2),chair=mat(0x233341,.05,.86)
 k.box(grey,0,-.05,0,15,.1,16)
 for(let i=-10;i<11;i++){
  k.box('iron',0,.001,i*.74,15,.001,.012)
  k.box('iron',i*.74,.001,0,.012,.001,15)
 }
 for(let x=-7;x<=7;x+=1)for(let y=0;y<6;y++)k.box(beige,x,y+.5,-4.05,.995,.993,.18)
 k.box('iron',0,3.32,-3.874,8.05,3.28,.131)
 k.plane(basic('#fff',{map:cctv}),0,3.32,-3.798,7.92,3.18)
 k.box('iron',0,5.05,0,15,.1,16)
 for(let i=-7;i<=7;i++)for(let j=-5;j<8;j++)k.box((i%3===0&&j%3===0)?'lightbox':'white',i,4.98,j,.982,.035,.988)
 for(const s of [-1,1]){
  for(let i=0;i<16;i++)k.box(wood,s*(4.16+i*.088),2.5,-3.76,.077,5,.23)
  k.box('wall',s*7.31,2.5,0,.16,5,16)
  k.box('iron',s*4.065,2.5,-3.82,.031,5,.13)
  k.box('white',s*5.4,.552,-2.34,2,1.1,1.22);k.box(wood,s*5.4,1.12,-2.34,2.12,.072,1.31)
  for(let j=0;j<23;j++)k.box(j%4?'beam':'blue',s*(4.61+j*.073),1.354,-2.42,.063,.41,.42)
  k.shade(s*5.4,-2.4,4.2,3.1)
 }
 k.box('iron',-7.18,3.34,.42,.08,2.31,9.33)
 for(let j=0;j<7;j++)k.box('lightbox',-7.127,3.34,-3.44+1.3*j,.02,2.18,1.237)
 k.box('dark',0,2.5,6,14,5,.3)
 k.box('dark',0,.75,0,5.46,.13,1.64)
 k.box(off,0,.821,0,5.51,.04,1.67)
 for(const s of [-1,1]){
  k.box('beam',s*2.3,.37,0,.49,.73,1.36)
  k.box('iron',s*2.3,.04,0,.54,.08,1.42)
 }
 k.shade(0,0,8,4)
 for(let i=-1;i<=1;i++){
  const X=i*1.283,Z=-.06+Math.abs(i)*.168,ry=-i*.26
  k.box('dark',X,.872,Z,.599,.036,.496,[0,ry,0])
  k.box('iron',X,1.081,Z-.095,.108,.403,.091)
  k.box('black',X,1.27,Z,1.298,.774,.089,[0,ry,0])
  // 提示锚点必须落在显示器平面的中心。之前使用桌面高度会让
  // 射线落到键盘或桌面，导致“点击屏幕”提示偶尔消失。
  const anchor=new T.Vector3(X+Math.sin(ry)*.046,1.28,Z+Math.cos(ry)*.046)
  if(i===0)anchors.unshift(anchor);else anchors.push(anchor)
  k.tag='监控席位 '+(i+2)
  k.plane(basic('#fff',{map:monitors[i+1]}),X+Math.sin(ry)*.046,1.28,Z+Math.cos(ry)*.046,1.2616,.7055,[0,ry,0])
  k.tag='显示器边框'
  k.box('lightbox',X+.45,.913,Z+.046+Math.sin(-ry)*.45,.016,.006,.006)
 }
 k.box('black',0,.849,.54,.695,.028,.216)
 for(let i=0;i<16;i++)for(let j=0;j<5;j++)k.box('beam',-.314+.042*i,.87,.453+j*.039,.038,.016,.034)
 k.box('iron',.613,.844,.55,.34,.009,.356);k.ball('black',.62,.864,.545,.074,.041,.115)
 k.box('dark',-1.35,.918,.54,.346,.133,.27,[-.26,0,0])
 k.box('black',-1.485,1,.54,.08,.08,.33,[-.26,0,0])
 for(let j=0;j<3;j++)for(let i=0;i<3;i++)k.box('wall',-1.36+.05*i,1.025-j*.015,.49+.05*j,.041,.023,.041)
 // chair away from the seated camera
 k.cyl('iron',-1.55,.32,1.57,.07,.57)
 k.box(chair,-1.55,.592,1.57,.64,.113,.53)
 k.box(chair,-1.55,1,1.826,.592,.786,.095,[.1,0,0])
 k.shade(-1.55,1.55,1.54,1.33)
 for(let i=0;i<5;i++){
  const a=i*PI*.4,x=-1.55+Math.sin(a)*.37,z=1.57+Math.cos(a)*.37
  k.bar('alum',[-1.55,.15,1.57],[x,.076,z],.052)
  k.ball('dark',x,.05,z,.056)
 }
 k.end()
 function update(state,row=sample(state)){
  const {time,activePump}=state
  const panel=(i,name)=>{
    const tex=monitors[i],g=tex.image.getContext('2d')
    g.fillStyle='#0a2030';g.fillRect(0,0,1080,608)
    g.fillStyle='#103b50';g.fillRect(0,0,1080,99)
    print(g,'0'+(i+1)+'   /   '+name,48,49,39,'#b1e2e9',600,'left')
    print(g,time+'     ·     '+row.clock,1032,49,31,'#9dccd5',500,'right')
    g.fillStyle='#1c4658';g.fillRect(45,508,990,2)
    tex.needsUpdate=true;return g
  }
  const g=panel(2,'气体监测   GDS')
  for(let i=0;i<2;i++){
   const y=197+i*172,v=i?row.g2:row.g1
   const color=v==null||state.alarms.some(a=>a.tag==='GD-10'+(i+1))?'#ffb760':'#4ee5c7'
   print(g,'GD-10'+(i+1),193,y,47,'#c6e8e9')
   for(let n=0;n<20;n++){g.fillStyle=v!=null&&n<v*.5?color:'#22506c';g.fillRect(361+n*21,y-32,16,65)}
   print(g,v==null?'失效':String(v),917,y,58,color)
  }
  print(g,row.quality||'泵区    /    管廊                              %LEL',539,557,33,row.quality?'#ffc379':'#a5c9d8',500)
  const p=panel(0,'乙醇外输   DCS')
  p.fillStyle='#1c4b63';p.beginPath();p.roundRect(60,151,321,300,32);p.fill()
  p.fillStyle='#12736d';p.fillRect(64,449-2.86*row.level,313,2.86*row.level)
  print(p,'T-101',220,217,51,'white');print(p,fmt(row,'level')+' %',220,366,54,'white')
  print(p,'P-101'+activePump+'    运行',714,204,53,'#78efcb')
  print(p,'FT-101   '+fmt(row,'flow')+' m³/h',724,317,43,'#d4f3ff')
  print(p,'PT-101   '+fmt(row,'pressure')+' MPa',724,424,43,'#d4f3ff')
  print(p,'T-102    '+fmt(row,'reserve')+' %       /       备用罐',540,554,35,'#9ecdd6')
  const c=panel(1,'运行趋势    /    事件')
  for(const [i,k,label,mi,range,color] of [[0,'pressure','PT-101',.29,.05,'#65dffc'],[1,'flow','FT-101',17.6,.9,'#5de7bb']]){
   const Y=129+i*187
   print(c,label,48,Y+32,36,'white',600,'left')
   print(c,fmt(row,k)+(i?' m³/h':' MPa'),48,Y+99,33,color,600,'left')
   c.fillStyle='#143348';c.fillRect(320,Y,713,144)
   c.fillStyle='#295066';for(let j=0;j<4;j++)c.fillRect(320,Y+j*47,713,2)
   const rows=[...state.rows.slice(0,-1),row]
   c.strokeStyle=color;c.lineWidth=6;c.beginPath()
   rows.forEach((v,j)=>{const x=337+675*(Number(v.time.slice(-2))-40)/Math.max(1,Number(row.time.slice(-2))-40),y=Y+139-130*(v[k]-mi)/range
    c.lineTo(x,y)})
   c.stroke()
  }
  const alarm=state.alarms.at(-1)
  print(c,alarm?alarm.tag+'  '+alarm.name+(alarm.ack?' · 已知悉':' · 待确认'):'当班监控     /     无活动报警',540,554,33,alarm?'#ffc477':'#9bcadd')
 }
 return {scene,sun,update,monitors,anchors}
}

