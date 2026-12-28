import {accessSteel} from './structure.js'
import {tanks as vessels} from './access.js'
import {metering} from './meters.js'
import * as T from 'three'
import {Kit,mat,basic,solid,sign,print,canvasTex,textureMat,rng,vec,PI} from './parts.js'
const tau=2*PI,h=PI/2,s=Math.sin,c=Math.cos
const ground=[-h,0,0]
const arc=(x,z,r,t,y)=>[x+r*s(t),y,z+r*c(t)]
const steel=0xf2f4f4

function sky(scene,quality){
 const geo=new T.SphereGeometry(330,32,24)
 const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:quality==='high'?`varying vec3 p;
 float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){vec2 a=floor(p);vec2 b=fract(p);b=b*b*(3.-2.*b);return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
 float fbm(vec2 p){float v=0.;float a=.54;for(int i=0;i<7;i++){v+=a*noise(p);p=mat2(1.62,-1.36,1.36,1.62)*p+3.13;a*=.495;}return v;}
 void main(){
 vec3 d=normalize(p);float y=max(0.,d.y);
 float sun=pow(max(0.,dot(d,normalize(vec3(-.65,.62,.4)))),12.);
 vec3 low=vec3(.68,.843,.982), high=vec3(.066,.34,.69);
 vec3 color=mix(low,high,smoothstep(-.07,.51,pow(y,.78)));
 vec2 uv=2.65*d.xz/(y+.07);
 float cover=fbm(uv*.3+vec2(3.4,-2.25));
 float cloud=fbm(uv+cover*1.2)*.7+cover*.3;
 color=mix(color,mix(vec3(.78,.86,.93),vec3(1.),smoothstep(.55,.79,cloud)),smoothstep(.49,.68,cloud)*smoothstep(.015,.15,y)*.95);
 color+=vec3(.18,.135,.09)*sun;
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`:`varying vec3 p;
 void main(){
 vec3 d=normalize(p);float y=max(0.,d.y);
 vec3 color=mix(vec3(.69,.82,.92),vec3(.12,.38,.67),smoothstep(-.12,.52,pow(y,.82)));
 float sun=pow(max(0.,dot(d,normalize(vec3(-.65,.62,.4)))),20.);
 float clouds=sin(d.x*6.4+d.z*3.7)*sin(d.z*5.2-d.x*2.1);
 color=mix(color,vec3(.93,.96,.99),smoothstep(.62,.88,clouds)*smoothstep(.05,.28,y)*.2);
 color+=vec3(.18,.135,.09)*sun;
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`})
 const skyDome=new T.Mesh(geo,material);skyDome.name='天空';skyDome.renderOrder=-1;skyDome.raycast=()=>{};skyDome.userData.sky=true;scene.add(skyDome)
}
function steelPaint(){
 const t=canvasTex(2048,768,(g,w,H)=>{
  let r=rng(83)
  g.fillStyle='#ebeeef';g.fillRect(0,0,w,H)
  for(let i=0;i<9500;i++){
   const x=r()*w,y=r()*H;g.fillStyle='rgba(36,60,65,'+(r()*.023)+')';g.fillRect(x,y,r()*2+1,r()*75)
  }
  for(let i=0;i<7;i++){
   let y=i*H/7
   g.fillStyle='#8599a135';g.fillRect(0,y,w,2)
   g.fillStyle='#ffffffcf';g.fillRect(0,y+2,w,1)
   for(let x=i%2?0:128;x<w;x+=256){
    g.fillStyle='#334f5e1c';g.fillRect(x,y,1,H/7)
    g.fillStyle='#ffffffcc';g.fillRect(x+1,y,1,H/7)
   }
  }
  for(const [y,dy,clr] of [[H-135,8,'#138782'],[H-119,49,'#1a5571'],[H-61,4,'#1f7596'],[H-38,38,'#929e9e'],[0,14,'#d0d9db']]){
    g.fillStyle=clr;g.fillRect(0,y,w,dy)
  }
 });return mat(steel,.16,.5,{map:t})
}
function decal(k,material,x,y,z,r,start,w,H,offset=0){
 const geom=new T.CylinderGeometry(r,r,H,48,1,true,start-w/r/2,w/r)
 k.part(geom,material,x,y,z+offset)
}
function stencil(name,sub){
 return textureMat(canvasTex(1280,670,(g,w,H)=>{
  print(g,name,w/2,200,350,'#183647',750)
  print(g,sub,w/2,490,145,'#1d4356',700)
 }),.055)
}
function warning(){
 return new T.MeshStandardMaterial({map:canvasTex(256,256,(g,w,H)=>{
  g.fillStyle='#c82117';g.beginPath();g.moveTo(128,1);g.lineTo(255,128);g.lineTo(128,255);g.lineTo(1,128);g.fill()
  g.fillStyle='white';g.beginPath();g.moveTo(128,21);g.lineTo(235,128);g.lineTo(128,235);g.lineTo(21,128);g.fill()
  g.fillStyle='#0d161f';g.beginPath();g.moveTo(124,53);g.bezierCurveTo(154,80,130,100,157,113);g.lineTo(160,89);g.bezierCurveTo(205,135,160,167,142,169);g.quadraticCurveTo(159,145,126,127);g.quadraticCurveTo(103,143,117,169);g.bezierCurveTo(87,159,64,142,98,95);g.quadraticCurveTo(94,125,107,116);g.quadraticCurveTo(130,92,124,53);g.fill();g.fillRect(85,173,86,7)
 }),alphaTest:.4})
}
function tank(k,x,z,R,H,id,face){
 k.tag=id+' 罐体'
 k.cyl('plinth',x,.185,z,R+.29,.37,'y',96)
 k.cyl('iron',x,.381,z,R+.10,.065,'y',96)
 k.cyl('tank',x,H*.5+.4,z,R,H,'y',144)
 k.shade(x,z,2.67*R,2.67*R)
 for(const y of [.42,H+.37,H+.45]){
  k.ring('alum',x,y,z,R+.03,.042,'y',128)
 }
 const roof=H+.4
 k.part(new T.CylinderGeometry(.68,R,.48,96),k.m.light,x,roof+.239,z)
 k.cyl('stainless',x,roof+.55,z,.62,.23)
 k.cyl('bright',x,roof+.73,z,.74,.12)
 const label=stencil(id,'无 水 乙 醇');label.alphaTest=.28;label.needsUpdate=true
 decal(k,label,x,H*.654+.4,z,R+.014,face,5.1,2.7)
 decal(k,k.m.warning,x,H*.469+.38,z,R+.018,face-.194,.936,.936)
 
 k.ring('red',x,roof-.27,z,R+.15,.065,'y',128)
 for(let i=0;i<40;i++){
  const a=i*tau/40

  if(i%2===0){
   k.rod('stainless',arc(x,z,R,a,roof-.36),arc(x,z,R+.26,a,roof-.36),.021,8)
   k.cyl('alum',...arc(x,z,R+.16,a,roof-.37),.035,.14,'y',8)
  }
 }
 for(const a of [-1.78,-2.63]){
  const p=arc(x,z,R+.31,a,.75),v=arc(x,z,R+.31,a,roof-.28)
  k.rod('red',p,v,.071);k.rod('red',v,arc(x,z,R+.11,a,roof-.28),.071)
  k.rod('red',p,arc(x,z,R+.31,a,.075),.071);k.cyl('alum',...arc(x,z,R+.31,a,.134),.129,.058)
  for(let q=1;q<H;q+=2){
   k.rod('beam',arc(x,z,R,a,q),arc(x,z,R+.36,a,q),.036,8)
   k.cyl('alum',...arc(x,z,R+.31,a,q),.089,.045)
  }
 }
 k.tag=id+' 罐顶人孔'
 for(let n=0;n<16;n++){
   const p=arc(x,z,.545,tau*n/16,roof+.805)
   k.cyl('bolt',...p,.035,.039,'y',6)
 }
 k.tag=id+' 顶部附件'
 for(let i of [-1,1]){
  k.cyl('bright',x+i*1.63,roof+.89,z-.36,.24,1.1)
  k.cyl('alum',x+i*1.63,roof+1.35,z-.36,.36,.095)
  k.cyl('dark',x+i*1.63,roof+1.45,z-.36,.27,.14)
  k.part(new T.CylinderGeometry(.14,.43,.17,24),'galv',x+i*1.63,roof+1.59,z-.36)
 }
 for(let i of [-1,1]){
  for(let y of [roof+.52,roof+.586])k.cyl('galv',x+i*1.63,y,z-.36,.306,.045)
  bolts(k,x+i*1.63,roof+.55,z-.36,.278,10,'y')
 }
 
 const a=-2.48
 const q=(r,y)=>arc(x,z,r,a,y)
 k.pipe('stainless',[q(R-1,roof+.08),q(R-1,roof+.92),q(R+.37,roof+.92),q(R+.37,.98),q(R+.37,-.07)],.118,.3)
 for(let y=1;y<roof;y+=2){
   k.rod('beam',q(R,y),q(R+.45,y),.047)
   k.cyl('alum',...q(R+.37,y),.139,.067)
 }
 fl(k,...q(R+.37,1.65),.184)
}
function bolts(k,x,y,z,r,n,axis='z'){
 for(let i=0;i<n;i++){
   const dx=c(i*tau/n)*r,dy=s(i*tau/n)*r
   k.cyl('bolt',x+(axis==='x'?0:dx),y+(axis==='y'?0:dy),z+(axis==='x'?dx:axis==='y'?dy:0),r*.093,r*.5,axis,6)
 }
}
function fl(k,x,y,z,r,axis='y',enamel='alum'){
 const pos=(d)=>[x+(axis==='x'?d:0),y+(axis==='y'?d:0),z+(axis==='z'?d:0)]
 k.cyl('rubber',x,y,z,r*.944,.017,axis,32)
 for(const side of [-1,1]){
  k.cyl(enamel,...pos(side*.033),r,.051,axis,40)
  k.cyl(enamel,...pos(side*.07),r*.767,.027,axis,32)
  for(let i=0;i<8;i++){
   const dx=.866*r*c(tau*(i+.5)/8),dy=.866*r*s(tau*(i+.5)/8)
   const at=d=>{const q=pos(side*d);return [q[0]+(axis==='x'?0:dx),q[1]+(axis==='y'?0:dy),q[2]+(axis==='x'?dx:axis==='y'?dy:0)]}
   k.cyl('iron',...at(.065),.087*r,.012,axis,10)
   k.cyl('bright',...at(.079),.081*r,.02,axis,6)
   if(side>0)k.cyl('bolt',...at(0),.045*r,.197,axis,10)
  }
 }
}
function handwheel(k,x,y,z,r=.19,color='red',axis='y'){
 k.ring(color,x,y,z,r,.021,axis,28)
 for(let i=0;i<4;i++){
  const a=i*h
  k.rod(color,[x,y,z],[x+s(a)*r,y+(axis==='z'?c(a)*r:0),z+(axis==='y'?c(a)*r:0)],.011,8)
 }
 k.cyl('alum',x,y,z,.044,.066,axis,8)
}
function gate(k,x,y,z,axis='z',color='red',r=.14){
 k.ball('valve',x,y,z,r*1.3,r*1.31,r*1.28)
 k.cyl('valve',x,y,z,r,.49,axis)
 for(let side of [-.22,.22])fl(k,x+(axis==='x'?side:0),y,z+(axis==='z'?side:0),r*1.47,axis)
 k.cyl('valve',x,y+.214,z,.08,.24)
 k.cyl('alum',x,y+.312,z,.135,.066);k.cyl('bright',x,y+.47,z,.026,.31)
 for(let j of [-1,1])k.bar('valve',[x+j*.105,y+.32,z],[x+j*.041,y+.55,z],.032)
 for(let side of [-1,1])k.cyl('bolt',x+side*.094,y+.363,z,.019,.061,'y',6)
 k.cyl('alum',x,y+.52,z,.055,.059,'y',6)
 k.cyl('bright',x,y+.62,z,.017,.171)
 handwheel(k,x,y+.58,z,.181,color)
 k.rod('alum',[x+.112,y+.584,z+.123],[x+.112,y+.4,z+.127],.004,6)
 k.plane(sign('HV-'+(k.valveNo=(k.valveNo||100)+1),'#e2b52b','#172c38',2.3),x+.112,y+.39,z+.128,.142,.067)
}
function pump(k,x,z,id){
 const y=.95
 k.tag=id+' 泵座'
 k.shade(x,z,6,2.9)
 k.box('plinth',x,.137,z,4.28,.274,1.52)
 k.box('precast',x,.28,z,4.26,.044,1.5)
 k.box('iron',x,.367,z,3.78,.14,1.22)
 for(let a of [-1,1]){
  k.box('motorDark',x,.455,z+.504*a,3.7,.092,.13)
  for(let i=-1.65;i<1.8;i+=.55)k.cyl('bolt',x+i,.524,z+a*.5,.048,.056,'y',6)
 }
 k.tag=id+' 电机'
 const blue='motor',X=x-.973
 k.cyl(blue,X,y,z,.443,1.42,'x',48)
 for(let i=0;i<40;i++){
  const a=i*tau/40
  k.box(blue,X,y+.459*c(a),z+.459*s(a),1.12,.084,.022,[a,0,0])
 }
 for(let i of [-1,1]){
  k.cyl('motorLight',X+i*.612,y,z,.466,.077,'x',48)
  k.cyl('motorDark',X+i*.68,y,z,.436,.062,'x',48)
  k.cyl(blue,X+i*.732,y,z,.359,.064,'x',48)
  k.box(blue,X+i*.43,.574,z,.221,.202,.956)
  k.box('motorLight',X+i*.43,.51,z,.256,.054,1.04)
 }
 k.cyl('motorDark',X-.78,y,z,.332,.04,'x')
 for(let i=1;i<=7;i++)k.ring('motorLight',X-.81,y,z,i*.044,.006,'x',32)
 k.box('motorDark',X-.24,y+.42,z,.41,.272,.43)
 k.box('motorLight',X-.24,y+.557,z,.45,.042,.46)
 k.cyl('iron',X-.24,y+.44,z-.25,.066,.12,'z')
 k.pipe('rubber',[[X-.24,y+.44,z-.28],[X-.24,y+.44,z-.79],[X-.5,.125,z-.92],[X-.5,.125,z-1.85]],.039,.19,10)
 k.box('iron',X,y,z+.5,.721,.315,.075)
 k.plane(sign(id,'#0d2e45','#fafbfa',3.72),X,y,z+.542,.697,.276)
 k.tag=id+' 联轴器护罩'
 k.cyl('bright',x+.199,y,z,.118,.98,'x')
 k.cyl('gold',x+.15,y,z,.256,.676,'x',36)
 k.box('gold',x+.15,y-.164,z,.676,.33,.51)
 for(let i=0;i<12;i++){
  for(let j=0;j<5;j++)k.box('dark',x-.115+i*.048,y-.24+j*.051,z+.258,.024,.017,.005)
 }
 k.box('gold2',x+.15,.592,z,.75,.074,.624)
 for(let i of [-1,1])k.cyl('gold2',x+.15+i*.31,y,z,.27,.035,'x')
 k.tag=id+' 泵体'
 const Xp=x+1.064
 k.cyl('pumpBlue',x+.668,y,z,.241,.45,'x',36)
 k.cyl('motorLight',x+.602,y,z,.268,.056,'x',36)
 k.cyl('motorDark',x+.82,y,z,.313,.115,'x',40)
 k.box('pumpBlue',x+.74,.613,z,.253,.232,.304)
 k.ball('pumpBlue',Xp,y,z,.386,.493,.495)
 k.cyl('pumpBlue',Xp,y,z,.479,.388,'x',56)
 k.ring('motorLight',Xp+.19,y,z,.427,.063,'x',56)
 k.cyl('motorLight',Xp+.27,y,z,.33,.132,'x',48)
 k.cyl('pumpBlue',Xp+.423,y,z,.202,.255,'x',40)
 for(let i=0;i<10;i++){
   const a=i*tau/10
   k.cyl('bolt',Xp+.272,y+.409*c(a),z+.409*s(a),.033,.075,'x',6)
 }
 k.box('pumpBlue',Xp,.561,z,.57,.158,.989)
 k.box('pumpBlue',Xp,.704,z,.341,.294,.762)
 k.cyl('pumpBlue',Xp,y+.454,z,.18,.512)
 fl(k,Xp,1.65,z,.273,'y','motorLight');fl(k,Xp+.58,y,z,.272,'x','motorLight')
 k.tag=id+' 进口管线'
 k.pipe('stainless',[[Xp+.58,y,z],[x+2.36,y,z],[x+2.36,y,-2.65]],.155,.38,28)
 for(let q=0;q<2;q++)k.cyl(q?'alum':'bright',Xp+.835+q*.07,y,z,.166,.033,'x',28)
 gate(k,x+2.36,y,z-.91)
 k.box('beam',x+2.36,.387,z-.23,.204,.775,.204);k.box('galv',x+2.36,.783,z-.23,.37,.05,.342)
 k.box('alum',x+2.36,.046,z-.23,.38,.084,.38)
 k.tag=id+' 出口管线'
 k.pipe('stainless',[[Xp,1.62,z],[Xp,2.94,z],[Xp,2.94,-.72]],.134,.397,28)
 k.cyl('blue',Xp,2.427,z,.14,.13)
 fl(k,Xp,2.27,z,.201)
 gate(k,Xp,2.94,z-1.4,'z','red',.116)
 k.tag=id+' 止回阀'
 k.cyl('valve',Xp,2.94,z-.71,.19,.31,'z',24)
 k.cyl('alum',Xp,3.112,z-.71,.132,.098)
 bolts(k,Xp,3.162,z-.71,.103,6,'y')
 k.tag=id+' 接地与底座'
 for(const a of [-1,1]){
  k.box('iron',x+a*1.67,.325,z+.634,.258,.073,.15)
  k.cyl('bright',x+a*1.67,.388,z+.634,.046,.085,'y',6)
 }
 k.pipe('aqua',[[x-1.74,.46,z+.38],[x-1.91,.46,z+.38],[x-1.91,.073,z+.91],[x-1.91,-.03,z+1.12]],.018,.086)
 k.box('gold',x-1.733,.46,z+.39,.091,.087,.088)
 k.tag=id+' 设备铭牌'
 k.plane(sign(id,'#11344c','#f0fcff',3.99),x-.95,.205,z+.764,.79,.19)
}
function servicePipes(k){
 k.tag='L-101 乙醇外输总管'
 
 
 for(const [x,d] of [[-5.6,1],[7.7,-1]]){
  k.tag=(d>0?'T-101':'T-102')+' 出液管'
  k.pipe('stainless',[[x,.95,-11.88],[x,.95,-2.65],[x+d*.69,.95,-2.65]],.19,.34,32)
  fl(k,x,.95,-10.66,.266,'z')
  gate(k,x,.95,-9.42,'z','red',.169)
  k.cyl('iron',x,.95,-5.066,.258,.438,'z',32)
  for(const z of [-5.32,-4.81]){
   k.cyl('alum',x,.95,z,.302,.053,'z',32)
   bolts(k,x,.95,z,.269,10)
  }
  for(const z of [-8.43,-5.94,-3.36]){
   k.box('plinth',x,.347,z,.361,.693,.257)
   k.box('beam',x,.72,z,.425,.08,.259)
  }
 }
 k.tag='L-101 乙醇外输总管'
 k.cyl('stainless',1.05,.95,-2.65,.19,11.94,'x',32)
 k.cyl('stainless',.52,2.94,-.72,.176,5,'x',32);k.cyl('stainless',6.01,2.94,-.72,.176,3.98,'x',32)
 k.cyl('alum',-1.98,2.94,-.72,.212,.041,'x',32)
 for(const x of [6.19,7.08])fl(k,x,2.94,-.72,.238,'x')
 k.cyl('aqua',6.634,2.94,-.72,.207,.71,'x',32)
 for(const x of [-3,3.5]){
  gate(k,x,.95,-2.65,'x')
  fl(k,x+1.067,2.94,-.72,.22,'x')
 }
 for(let x=-3.85;x<8;x+=3.6){
   if(x<6.36){k.box('beam',x,.382,-2.65,.15,.76,.35);k.box('plinth',x,.08,-2.65,.47,.16,.51)}
   if(x< -1)continue
   k.box('beam',x,1.4,-1.36,.178,2.8,.18)
   k.box('beam',x,2.716,-.99,.21,.143,1.27)
   k.bar('beam',[x,2.06,-1.36],[x,2.684,-.5],.121)
   k.box('plinth',x,.095,-1.36,.41,.19,.44)
   k.cyl('alum',x,2.94,-.72,.19,.063,'x',32)
 }
 k.plane(sign('乙醇    ➜','#0e5058','#faffff',4.2),1.43,2.94,-.535,1.18,.28)
 k.pipe('stainless',[[8,2.94,-.72],[8.68,2.94,-.72],[8.68,5.6,-.72],[49,5.6,-.72]],.176,.49)
 k.tag='堤外管线'
 for(let i=0;i<2;i++){
  const y=.38+i*1.14
  k.pipe(i?'aqua':'red',[[-7.27,-.05,-4.04],[-7.27,y,-4.04],[16.77,y,-4.04],[16.77,-.09,-4.04]],.096,.24)
  for(let x=-6.84;x<17;x+=3.1){
   k.box('beam',x,y-.132,-4.04,.075,.068,.56)
   if(!i)k.box('iron',x,.716,-4.26,.126,1.42,.082)
   k.cyl('galv',x+.511,y,-4.04,.116,.062,'x')
  }
 }
}
function cabinet(k){
 const x=-8,z=2.59
 k.tag='F-01 消防器材柜'
 k.shade(x,z,3,1.44);k.box('plinth',x,.124,z,1.7,.248,.852)
 k.box('red',x,1.028,z,1.61,1.645,.653)
 k.box('red',x,1.886,z,1.696,.123,.735)
 k.box('wine',x,.351,z,1.607,.154,.684)
 for(let i of [-1,1]){
   k.box('wine',x+i*.383,1.022,z+.326,.755,1.472,.032)
   k.box('red',x+i*.383,1.022,z+.355,.728,1.447,.027)
   k.box('alum',x+i*.09,.926,z+.389,.041,.232,.056)
   for(let y of [.496,1.605])k.cyl('alum',x+i*.737,y,z+.373,.019,.13)
   for(let q=0;q<4;q++)k.box('wine',x+i*.397,.422+q*.041,z+.378,.388,.023,.018)
   k.plane(sign(i>0?'器 材':'消 防','#bb1c12','#fff',1.89,'',false),x+i*.373,1.32,z+.377,.725,.328)
 }
 k.plane(sign('F-01','#b82118','#ffffff',3.22),x,1.68,z+.382,.581,.194)
 k.tag='柜前地面'
 for(let i=0;i<2;i++){
  k.box('stripe',x+(i-.5)*2.12,.008,3.415,.067,.011,1.091)
  k.box('stripe',x,.008,2.9+i*1.039,2.122,.011,.066)
 }
 k.plane(sign('禁 止 占 用','#dfac26','#222527',4.9,'',false),x,.016,3.76,1.376,.278,ground)
}
function crate(scene,m){
 const k=new Kit(scene,'周转箱',m);k.tag='周转箱'
 k.shade(0,0,1.78,1.15)
 k.box('crate',0,.331,0,.827,.644,.612)
 for(const j of [-1,1]){
  k.box('dark',0,.549,j*.311,.268,.065,.013)
  k.box('crate',0,.067,j*.324,.833,.078,.053)
  k.box('crate',j*.422,.08,0,.047,.088,.65)
  for(let n=-3;n<=3;n++) k.box('crate',n*.119,.289,j*.316,.029,.475,.035)
  for(let n=-2;n<=2;n++) k.box('crate',j*.422,.273,n*.129,.032,.54,.034)
 }
 k.box('crate',0,.632,0,.9,.058,.714);k.box('crate',0,.45,0,.883,.044,.67)
 k.plane(sign('周转箱   08','#e4e9e2','#163555',3.36),.025,.316,.34,.37,.115)
 return k.end()
}
function rack(k){
 k.tag='东侧管廊'
 for(let i=0;i<=9;i++){
  let x=9.6+4.6*i
  for(let z of [-2.34,1.42]){
   k.box('plinth',x,.212,z,.679,.424,.679)
   k.box('iron',x,.456,z,.529,.063,.529)
   for(let q of [-1,1])k.box('beam',x,3.62,z+.127*q,.276,6.41,.041)
   k.box('galv',x,3.62,z,.082,6.41,.229)
   if(i===9)continue
   for(let y of [3.77,5.135,6.58]){
     k.box('beam',x+2.3,y,z,4.6,.179,.13)
     k.box('galv',x+2.3,y-.098,z,4.6,.023,.226)
   }
   for(let q=0;q<3;q++){
     let a=x+q*1.53
     k.bar('beam',[a,5.185,z],[a+.762,6.55,z],.087)
     k.bar('beam',[a+.762,6.55,z],[a+1.53,5.185,z],.087)
   }
   if(i%3===1)for(let p of [-1,1])k.bar('galv',[x+2.3+p*2.3,.48,z],[x+2.3-p*2.3,3.77,z],.088)
  }
  for(let y of [3.77,5.135,6.58]){
    k.box('beam',x,y,-.46,.26,.252,4.16)
    for(let q of [-1,1])k.bar('beam',[x,y-1,-.46+q*1.88],[x,y,-.46+q*.84],.14)
  }
 }
 for(let q=0;q<2;q++)for(let j=0;j<4;j++){
   let z=-1.7+.841*j,y=4.17+2.83*q,clr=[['stainless','aqua','stainless','blue'],['alum','stainless','aqua','red']][q][j]
   const r=[.237,.14,.256,.115][j]
   k.pipe(clr,[[51,y,z],[26.93-j*.824,y,z],[26.93-j*.824,y,-23]],r,.49)
   for(let x=27.95;x<42;x+=3.29)k.cyl('galv',x,y,z,r+.019,.061,'x',16)
   for(let t=-4;t>-22;t-=3)k.cyl('galv',26.93-j*.824,y,t,r+.018,.067,'z',16)
 }
 for(let z of [-4.67,-9.05,-14.23,-19.54]){
  for(let x of [23.75,27.51])k.box('beam',x,3.39,z,.205,6.78,.16)
  for(let y of [3.81,6.66])k.box('beam',25.64,y,z,4.16,.214,.211)
 }
 for(let q=0;q<2;q++){
  const y=4.17+q*2.83
  k.pipe('stainless',[[25.282,y,-.018],[9.88,y,-.021],[9.03,y,-.021],[9.03,y,-4.15],[10.47+.76*q,y,-4.15],[10.47+.76*q,.17,-4.15]],.213,.41)
  k.box('beam',10.23,y-.324,-4.17,3.56,.168,.26)
  if(q)k.box('beam',8.67,y*.5-.124,-4.17,.18,y-.079,.19)
 }
 for(let i=0;i<9;i++){
   const x=9.6+i*4.6
   k.box('iron',x,5.31,-.72,.36,.211,.33)
   k.cyl('galv',x,5.6,-.72,.195,.095,'x')
   for(let j=0;j<4;j++)for(let h=0;h<2;h++){
    const y=4.17+h*2.83,r=[.237,.14,.256,.115][j],base=h?6.706:3.896
    if(x>27||j===2)k.box('iron',x,(base+y-r)*.5,-1.7+.841*j,.19,y-r-base,.27)
   }
 }
 
 k.tag='PR-01 公用管线'
 const Z=1.778,Y=5.788
 k.pipe('aqua',[[9.21,.05,Z],[9.21,Y,Z],[23.54,Y,Z],[23.54,Y,-23.2],[23.54,.05,-23.2]],.1,.34,24)
 for(const x of [9.65,14.2,18.8,23.4]){
   k.box('beam',x,5.495,1.77,.126,.37,.129)
   k.box('beam',x,5.29,1.67,.16,.103,.61)
   k.box('alum',x,Y-.126,Z,.27,.06,.39)
   k.ring('bright',x,Y,Z,.115,.012,'x',24)
   for(let sign of [-1,1])k.cyl('bolt',x,Y-.112,Z+sign*.125,.014,.22,'y',8)
 }
 for(const z of [-4.67,-9.05,-14.23,-19.54])k.box('beam',23.52,5.6,z,.71,.155,.146)
 k.tag='HV-201 管廊阀组'
 k.valveNo=200
 gate(k,11.66,Y,Z,'x','red',.117)
 fl(k,15.78,Y,Z,.153,'x')
 fl(k,19.93,Y,Z,.153,'x')
 k.plane(sign('公用水   →','#055950','#ffffff',5),13.06,Y,Z+.104,.85,.177)
 k.plane(sign('配料车间    →','#006253','#ffffff',4.7),17.17,6.21,1.574,2.29,.48)
}
function barrier(k){
 k.tag='防火堤'
 for(let s of [-1,1]){
  k.box('precast',0,.86,-14.74+s*9.674,34.72,1.72,.32)
  k.box('plinth',0,1.75,-14.74+s*9.674,34.76,.09,.371)
  k.box('precast',17.19*s,.86,-14.74,.3,1.72,19.35)
 }
 for(let x=-15;x<17;x+=3)if(x!==-6)k.box('wall',x,.84,-4.85,.16,1.67,.148)
 k.plane(sign('101  罐组    /    乙醇','#15394e','#efffff',5.1),-2.34,1.36,-4.718,2.44,.485)
}
function gasDetector(k,x,z,id){
 k.tag=id+' 探测器'
 k.box('precast',x,.09,z,.49,.18,.49);k.box('alum',x,.196,z,.31,.045,.31)
 k.cyl('stainless',x,1.245,z,.041,2.16)
 k.box('dark',x,.868,z+.13,.29,.25,.17)
 k.cyl('aqua',x,.86,z+.18,.158,.223,'z')
 k.cyl('bright',x,.86,z+.298,.14,.051,'z')
 k.cyl('black',x,.86,z+.331,.112,.035,'z')
 k.cyl('alum',x,.643,z+.201,.056,.26)
 k.cyl('dark',x,.548,z+.201,.061,.128)
 k.box('gold',x,1.064,z+.15,.385,.031,.436)
 k.plane(sign(id,'#123049','#f4ffff',3.87),x,1.429,z+.07,.721,.207)
 k.cyl('iron',x,2.332,z,.114,.218)
 k.cyl('red',x,2.532,z,.096,.196)
 k.ball('red',x,2.628,z,.096,.031,.096)
 for(let i=0;i<5;i++)k.ring('wine',x,2.456+i*.031,z,.097,.004)
 k.cyl('alum',x,2.116,z+.069,.092,.117,'z');k.part(new T.CylinderGeometry(.18,.081,.219,24),'light',x,2.116,z+.216,1,1,1,[h,0,0])
 k.cyl('iron',x,2.116,z+.327,.167,.008,'z')
}
function yard(k){
 k.tag='巡检通道地面'
 for(let side of [-1,1]){
   k.box('road',side*20.7,-.09,-1.2,5.6,.14,48)
   for(let i=0;i<12;i++)k.box('white',side*20.7,.002,18-i*4,.092,.005,2.12)
 }
 
 for(let i=-7;i<=7;i++){
   const x=i*3.2
   k.box('precast',x,.072,22.35,3.21,.42,.27)
   k.box('iron',x,1.19,22.35,.083,2.3,.082)
   for(const y of [.36,1.85,2.28])k.box('beam',x,y,22.35,3.26,.041,.039)
   for(let j=0;j<21;j++)k.box('beam',x-1.5+j*.15,1.32,22.35,.014,2.04,.012)
 }

 k.box('soil',0,-.28,-16,310,.16,308)
 k.plane('yard',0,0,-8,46,40,ground)
 k.box('precast',0,-.117,-8,46,.213,40)
 k.box('road',0,-.155,16.8,145,.102,10)
 for(let x=-56;x<=60;x+=6)k.box('white',x,-.091,16.8,3,.01,.132)
 k.box('beam',0,.003,3.266,12,.005,.013)
 for(let i=-23;i<23;i++){
   k.box(i%2?'plinth':'wall',i+.5,.025,11.995,.994,.1,.199)
   k.box('alum',i+.5,.005,4.036,.993,.009,.257)
   for(let j=0;j<11;j++)k.box('dark',i+.056+.089*j,.011,4.036,.052,.006,.202)
 }
 for(const z of [4.365,8.858]){
  k.box('stripe',0,.009,z,38,.011,.096)
  k.box('white',0,.008,z+.11,38,.012,.056)
 }
 for(let i=-17;i<18;i+=4){
  k.box('white',i,.007,10.61,1.55,.013,.095)
 }
 const paint=sign('巡  检  通  道','#134e59','#e5f3e4',4.8)
 for(let x of [-9,2,13])k.plane(paint,x,.013,8.39,2.68,.57,ground)
 for(let x of [-10.13,-6.86,6.8,9.39]){
  let z=3.44
  k.cyl('iron',x,.035,z,.149,.07)
  k.cyl('gold2',x,.466,z,.081,.864)
  k.ball('gold2',x,.894,z,.081,.043,.081)
  for(let i=0;i<3;i++)k.cyl('black',x,.276+i*.223,z,.084,.096)
  k.shade(x,z,.72,.72)
 }
 for(let x of [-15,14]){
  k.tag='路灯'
  k.pipe('galv',[[x,0,9.22],[x,7.1,9.22],[x,7.5,8.21]],.077,.5)
  k.cyl('iron',x,.7,9.22,.108,1.4)
  k.box('beam',x,7.5,8.15,.435,.137,1.11)
  k.box('lightbox',x,7.426,8.15,.385,.031,.96)
 }
 k.tag='消防设施'
 for(let x of [-12.2,12.2]){
   k.box('precast',x,.085,2.35,.72,.17,.71)
   k.cyl('red',x,.74,2.35,.186,1.21)
   k.cyl('red',x,1.055,2.35,.115,.75,'x')
   k.ball('red',x,1.335,2.35,.198,.164,.198)
   k.cyl('bolt',x,1.5,2.35,.061,.061,'y',6)
   for(let y of [.25,1.26])k.cyl('red',x,y,2.35,.238,.088)
   for(let q of [-1,1])k.cyl('alum',x+.361*q,1.055,2.35,.154,.082,'x')
 }
 k.tag='风向标'
 k.cyl('galv',-12.8,4.14,-2.6,.054,8.28)
}
function refinery(k){
 k.tag='远景装置';k.shadow=false
 const random=rng(199)
 for(const [x,z,r,H] of [[-29,-26,1.31,22],[-25,-28,1.48,27],[-20.7,-30,.99,18],[-34,-32,.83,18],[22,-35,1.41,21],[26,-33,1.06,17],[29,-29,1.15,25],[41,-34,2,32],[-15,-54,1.42,20],[-13,-55,1.39,29]]){
   k.cyl('stainless',x,H/2,z,r,H,'y',32);k.ball('light',x,H,z,r,r*.616,r)
   for(let y=3;y<H;y+=4.5){
    k.cyl('beam',x,y,z,r+.622,.177,'y',28)
    k.ring('gold',x,y+1.04,z,r+.56,.046,'y',28)
    k.ring('gold',x,y+.57,z,r+.56,.029,'y',28)
    for(let j=0;j<12;j++)k.cyl('gold',...arc(x,z,r+.56,j*PI/6,y+.51),.032,1.072,'y',5)
   }
   k.pipe('alum',[[x,H,z],[x,H+1,z],[x-2.78,H+1,z],[x-2.78,3,z],[x-6,3,z]],.17,.56,12)
   for(let i=0;i<4;i++)k.cyl('stainless',x+r+.18+i*.19,H*.44,z+.62,.085,H*.88,'y',8)
   k.cyl('galv',x,H+1.94,z-.32,.042,4)
 }
 for(const [x,z,H] of [[-35,-52,33],[-39,-53,32],[35,-62,36],[11,-79,27]]){
  k.part(new T.CylinderGeometry(.79,1.65,H,28),'wall',x,H*.5,z)
  for(let i=0;i<4;i++)k.cyl(i%2?'white':'red',x,H-.85-i*1.7,z,.83+i*.048,1.71,'y',24)
  k.ring('beam',x,H-1.6,z,1.11,.13)
 }
 for(let x of [-33,25,40,-51]){
   for(let i=0;i<4;i++){
    for(const z of [-23,-18]){
     const X=x+i*3.4
     k.box('beam',X,6.4,z,.2,12.8,.21)
     if(i<3)for(let y=3;y<13;y+=3.12){
      k.box('beam',X+1.7,y,z,3.4,.26,.196)
      k.bar('galv',[X,y-3.1,z],[X+3.4,y,z],.104)
      k.bar('galv',[X+3.4,y-3.1,z],[X,y,z],.104)
      k.box('wall',X+1.7,y,-20.5,3.45,.194,4.94)
      k.cyl('light',X+1.7,y+1.25,-20.5,.93,2.53,'y',12)
     }
    }
   }
 }
 for(let i=0;i<20;i++){
   const X=-92+random()*176,z=random()*10-75,H=4+random()*10
   k.box('precast',X,H/2,z,17,H,12)
   k.box('blue',X,H,z,17.7,.732,12.35)
 }
 for(const [x,z,w,H] of [[-32,-1,17,9],[37,-2,19,11],[-42,20,19,11],[3,42,44,10],[27,39,17,14],[-21,38,19,12],[44,20,19,11]]){
  k.box('wall',x,H/2,z,w,H,16)
  for(let i of [-1,1]){
   k.box('blue',x,H-.56,z,w+.3,1.11,16.35)
   k.box('light',x,H+.07,z,w+.54,.235,16.52)
   for(let y of [H*.38,H*.71]){
    k.box('windows',x+w*.5*i,y,z,.117,1.32,14.6)
    k.box('windows',x,y,z+8*i,w-1,1.32,.117)
    for(let j=0;j<13;j++){
      k.box('light',x+(w*.5+.065)*i,y,z-7.18+j*1.2,.072,1.36,.069)
      k.box('light',x-(w-1)/2+(w-1)*j/12,y,z+(8+.063)*i,.071,1.36,.077)
    }
   }
  }
 }
 for(let i=-17;i<=17;i++){
  let X=i*4
  k.box('beam',X,3,-29,.187,6,.2)
  k.box('iron',X,5.95,-29,.27,.14,2.1)
  if(i===0)for(let j=0;j<3;j++)k.cyl(j===1?'aqua':'stainless',0,6.25,-29+(j-1)*.55,.24,136,'x',12)

 }
 for(let i=0;i<48;i++){
   const a=tau*i/48
   k.ball('hill',120*c(a),-17,120*s(a),42,13+random()*16,31)
 }
 for(const x of [-32,-24,19,23,34]){
  k.box('beam',x,4.1,-14,.32,8.2,.3)
  k.box('galv',x,8.2,-14,19,.28,.46)
  for(let j=0;j<3;j++){
    k.pipe(j===0?'galv':'stainless',[[x-4,4+j*.7,-14+j],[x-4,9.8+j*.7,-14+j],[x+2,9.8+j*.7,-14+j],[x+2,1,-14+j]],.22,.65,10)
  }
 }
 const crown=new T.IcosahedronGeometry(1,1)
 for(let i=0;i<195;i++){
   const a=random()*tau,d=36+random()*24
   const x=c(a)*d,z=s(a)*d,H=3.5+random()*4.1
   k.cyl('iron',x,H*.32,z,.13,H*.65,'y',5)
   const tone=random()>.5?'tree':'pine'
   for(let n=0;n<11;n++){
    k.part(crown,n%4?tone:'leaf',x+random()*2.5-1.24,H*.44+random()*H*.36,z+random()*2.5-1.25,.5+random(),.94+random()*2.13,.7+random(),[.2,random()*3,.18])
   }
 }
}
function refineryLite(k){
 k.tag='远景装置';k.shadow=false
 const random=rng(199)
 for(const [x,z,r,H] of [[-29,-26,1.31,22],[-25,-28,1.48,27],[-20.7,-30,.99,18],[22,-35,1.41,21],[29,-29,1.15,25],[-15,-54,1.42,20],[26,-55,1.39,24]]){
  k.cyl('stainless',x,H/2,z,r,H,'y',24);k.ball('light',x,H,z,r,r*.616,r)
  for(const y of [5,11,17,23])if(y<H)k.ring('gold',x,y,z,r+.42,.035,'y',20)
  k.pipe('alum',[[x,H,z],[x,H+1,z],[x-2.78,H+1,z],[x-2.78,3,z]],.13,.38,8)
 }
 for(const [x,z,H] of [[-35,-52,33],[-39,-53,32],[35,-62,36],[11,-79,27]]){
  k.part(new T.CylinderGeometry(.79,1.65,H,18),'wall',x,H*.5,z)
  for(let i=0;i<3;i++)k.cyl(i%2?'white':'red',x,H-.9-i*2.2,z,.83,.97,'y',16)
 }
 for(const [x,z,w,H] of [[-32,-1,17,9],[37,-2,19,11],[-42,20,19,11],[3,42,44,10],[27,39,17,14],[-21,38,19,12],[44,20,19,11]]){
  k.box('wall',x,H*.5,z,w,H,16);k.box('blue',x,H-.6,z,w+.3,1.1,16.3)
  for(let i=-1;i<=1;i+=2)k.box('windows',x+w*.42*i,H*.62,z,.12,1.2,14)
 }
 for(let i=-12;i<=12;i+=2){
  const x=i*4
  k.box('beam',x,3,-29,.18,6,.2);k.box('iron',x,5.9,-29,.27,.14,2.1)
 }
 for(let j=0;j<3;j++)k.cyl(j===1?'aqua':'stainless',0,6.25,-29+(j-1)*.55,.24,136,'x',12)
 for(let i=0;i<8;i++){
  const x=-50+i*14,z=-44-random()*18
  k.box('precast',x,4.3,z,12,8.6,9);k.box('blue',x,8.7,z,12.6,.45,9.3)
 }
 const crown=new T.IcosahedronGeometry(1,0)
 for(let i=0;i<72;i++){
  const a=random()*tau,d=38+random()*20,x=c(a)*d,z=s(a)*d,H=3.4+random()*3.4
  k.cyl('iron',x,H*.32,z,.12,H*.65,'y',5)
  for(let n=0;n<5;n++)k.part(crown,n%3?'tree':'leaf',x+random()*1.9-.95,H*.48+random()*H*.29,z+random()*1.9-.95,.64+random()*.48,.9+random()*.75,.7+random()*.55,[.2,random()*3,.18])
 }
 for(let i=0;i<24;i++){
  const a=tau*i/24
  k.ball('hill',120*c(a),-17,120*s(a),42,13+random()*16,31)
 }
}
function stain(scene,x,z,old=false){
 const coords=[],R=rng(172)
 for(let i=0;i<74;i++){
   const a=tau*i/74,r=1+.08*s(a*7)+.08*c(a*11)+.13*R()
   coords.push(new T.Vector2(.823*r*c(a),.38*r*s(a)))
 }
 const shape=new T.Shape();shape.moveTo(coords[0].x,coords[0].y);shape.splineThru([...coords.slice(1),coords[0]])
 const wet=mat(old?0x847e76:0x545955,.18,old?.92:.13,{side:T.DoubleSide,envMapIntensity:old?.5:1.7})
 const obj=solid(scene,new T.ShapeGeometry(shape),wet,x,.014,z,'地坪表面',ground)
 obj.castShadow=false;return obj
}
export function workshop(m,env,quality='lite'){
 const scene=new T.Scene()
 scene.name='精细化工厂 · 乙醇外输泵区'
 sky(scene,quality)
 scene.fog=new T.Fog(0xc4dff4,28,103)
 scene.environment=env.texture;scene.environmentIntensity=.49
 const hemi=new T.HemisphereLight(0xc7d8ff,0xb99a77,.745);scene.add(hemi)
 const sun=new T.DirectionalLight(0xfff2dd,2.54)
 sun.target.position.set(0,0,-4.1);sun.position.set(-26,25,10.4);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-28,right:28,top:23,bottom:-24,near:.4,far:76})
 sun.shadow.mapSize.set(3072,3072);sun.shadow.bias=-.00012;sun.shadow.normalBias=.017;sun.shadow.radius=2
 scene.add(sun,sun.target)
 const fill=new T.DirectionalLight(0xc7dfff,.38);fill.position.set(6,7,-8);scene.add(fill)
 const paving=m.floor.map.clone();paving.repeat.set(18,16);paving.needsUpdate=true
 Object.assign(m,{
  tank:steelPaint(),precast:mat(0xb7babb,.04,.92),motor:mat(0x105b94,.36,.44),motorLight:mat(0x257cb6,.42,.36),motorDark:mat(0x10466b,.43,.47),pumpBlue:mat(0x086496,.3,.36),
  valve:mat(0x506570,.49,.36),wine:mat(0x851a13,.25,.47),stripe:mat(0xf3b325,.02,.66),crate:mat(0x2c597c,.1,.72),
  yard:mat(0xc7c4b9,.04,.73,{map:paving,bumpMap:paving,bumpScale:.008}),
  soil:mat(0x868f77),tree:mat(0x4f7834),pine:mat(0x375735),leaf:mat(0x719437),road:mat(0x5b676e),windows:mat(0x235071,.55,.22),hill:mat(0x718e86),warning:warning()
 })
 const far=new Kit(scene,'厂区背景',m);if(quality==='high')refinery(far);else refineryLite(far);far.end().userData.backdrop=true
 const civil=new Kit(scene,'地面与巡检设施',m);yard(civil);barrier(civil);civil.end()
 const tanks=new Kit(scene,'无水乙醇罐组',m);for(const t of vessels)tank(tanks,t.x,t.z,t.r,t.h,t.id,t.x<0?-.19:-.44)
 tanks.end()
 const paths=new Kit(scene,'立体巡检通道',m);accessSteel(paths);paths.end()
 const east=new Kit(scene,'东侧管廊',m);rack(east);east.end()
 const k=new Kit(scene,'外输单元',m)
 pump(k,-3,2.18,'P-101A');pump(k,3.5,2.18,'P-101B');servicePipes(k);cabinet(k)
 gasDetector(k,.69,2.73,'GD-101');gasDetector(k,8,2.79,'GD-102')
 const meters=metering(scene,k)
 k.end()
 const box=crate(scene,m)
 const wet=stain(scene,-1.95,3.15),old=stain(scene,4.48,3.2,true)
 const rain=stain(scene,-3.5,3.28,true)
 const beacons=[.69,8].map((x,i)=>solid(scene,new T.SphereGeometry(.131,16,12),basic(0xff4b16),x,2.555,i?2.79:2.73,'声光信号'))
 function set(code,state={}){
   const b=state.past||false
   sun.intensity=state.rain?1.29:2.54;hemi.intensity=state.rain?1.19:.745
   m.yard.roughness=state.rain?.42:.73;m.yard.color.set(state.rain?0x9ba6a7:0xc7c4b9)
   wet.visible=!!state.marking
   const q=b?.446:1
   wet.scale.set(q,q,1);wet.position.z=b?3.027:3.206
   old.visible=!!state.patina;rain.visible=!!state.rain
   box.position.set(state.crate?-7.9:-9.49,0,state.crate?3.386:2.58);box.rotation.y=state.crate?-.116:0
   for(let i=0;i<beacons.length;i++){
    beacons[i].userData.active=state.beacon===i+1
    beacons[i].visible=beacons[i].userData.active
   }
   scene.updateMatrixWorld(true)
 }
 set('',{});return {scene,set,beacons,sun,meters,box}
}

