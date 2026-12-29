import * as T from 'three'
export const PI=Math.PI, Y=new T.Vector3(0,1,0), vec=(...args)=>new T.Vector3(...args)
export function rng(seed=128) {return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function canvasTex(w,h,draw,srgb=true){
 const cv=document.createElement('canvas');cv.width=w;cv.height=h
 const g=cv.getContext('2d',{willReadFrequently:true});draw(g,w,h)
 const t=new T.CanvasTexture(cv); if(srgb)t.colorSpace=T.SRGBColorSpace
 t.anisotropy=8;return t
}
export function print(g,str,x,y,sz,color='#fff',weight=600,align='center'){
 g.textBaseline='middle';g.textAlign=align;g.fillStyle=color;g.font=weight+' '+sz+'px "Segoe UI", "Microsoft Yahei", sans-serif';g.fillText(str,x,y)
}
export const mat=(color,metalness=.05,roughness=.64,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props})
export const basic=(color,opts={})=>new T.MeshBasicMaterial({color,...opts})
export const textureMat=(tex,glow=.2)=>mat('#ffffff',0,.63,{map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:glow})
export function sign(text,base='#152d43',color='white',ratio=4,sub='',border=true){
 const height=160,w=Math.round(height*ratio)
 return textureMat(canvasTex(w,height,(g,w,h)=>{
  g.fillStyle=base;g.fillRect(0,0,w,h)
  if(border){g.strokeStyle=color;g.lineWidth=3;g.strokeRect(6,6,w-12,h-12)}
  const len=[...text].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.62),0)
  print(g,text,w/2,sub?h*.37:h*.5,Math.min(sub?h*.45:h*.62,(w-26)/len),color,700)
  if(sub)print(g,sub,w/2,h*.76,Math.min(h*.225,(w-24)/sub.length),color,500)
 }),.28)
}
import {read,VK_FORMAT_R8G8B8A8_SRGB,KHR_SUPERCOMPRESSION_ZSTD} from 'ktx-parse'
import {ZSTDDecoder} from 'three/examples/jsm/libs/zstddec.module.js'
const decode=new ZSTDDecoder()
const pixels=new Map()
let loading
export function preload(){
 if(loading)return loading
 loading=(async()=>{
 await decode.init()
 await Promise.all(['steel','floor'].map(async name=>{
 if(pixels.has(name))return
 const r=await fetch('./packed/'+name+'.ktx2')
 if(!r.ok)throw Error('材质加载失败 '+name)
 const k=read(new Uint8Array(await r.arrayBuffer()))
 const l=k.levels[0]
 if(k.vkFormat!==VK_FORMAT_R8G8B8A8_SRGB||k.supercompressionScheme!==KHR_SUPERCOMPRESSION_ZSTD||l.uncompressedByteLength!==512*512*4)throw Error('无效的 KTX2 '+name)
 pixels.set(name,decode.decode(l.levelData,l.uncompressedByteLength))
 }))
 })()
 return loading.catch(error=>{loading=undefined;throw error})
}
function surface(type){
 const t=new T.DataTexture(pixels.get(type),512,512)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;t.anisotropy=4;t.needsUpdate=true
 return t
}
export function shadeScene(scene,lite){
 scene.traverse(o=>{
 if(!o.material)return
 const p=o.userData.pbr??o.material
 if(!p.isMeshStandardMaterial)return
 o.userData.pbr=p
 if(!lite){o.material=p;return}
 if(!p.lite){
 const shine=.03+p.metalness*.38
 const fast=new T.MeshPhongMaterial({alphaTest:p.alphaTest,alphaMap:p.alphaMap,map:p.map,emissiveMap:p.emissiveMap,emissiveIntensity:p.emissiveIntensity,transparent:p.transparent,opacity:p.opacity,side:p.side,depthWrite:p.depthWrite,shininess:8+Math.pow(1-p.roughness,3)*125,specular:new T.Color(shine,shine,shine)})
 fast.color=p.color;fast.emissive=p.emissive
 p.lite=fast
 }
 o.material=p.lite
 })
}
export function environment(renderer){
 const w=512,h=256,px=new Float32Array(w*h*4)
 const data=new T.DataTexture(px,w,h,T.RGBAFormat,T.FloatType)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=i/w,v=j/h
  let l=v>.78?.65:v>.49?.32:v>.38?.14:.39
  if(v>.51&&v<.81){
   if((u>.02&&u<.176)||(u>.46&&u<.548)||u>.91)l=3
   if(u>.63&&u<.84)l=1.1
   if(u%.041<.0025||v%.112<.006)l*=.16
   if(u>.26&&u<.32||u>.59&&u<.62||u>.85&&u<.89)l=.045
  }
  if(v>.65&&v<.97&&u%.24<.015)l=6.8
  if(v>.52&&v<.7&&u%.117<.007)l=4
  if(v>.36&&v<.46&&u%.15<.02)l=.06
  px.set([l*.93,l,l*1.075,1],(j*w+i)*4)
 }
 data.needsUpdate=true;data.mapping=T.EquirectangularReflectionMapping
 const pm=new T.PMREMGenerator(renderer),env=pm.fromEquirectangular(data)
 pm.dispose();data.dispose();return env
}
export function palette(){
 const brushed=surface('steel'),concrete=surface('floor')
 brushed.repeat.set(3,2);concrete.repeat.set(10,9)
 return {
  skin:mat(0xe6e8e9,.87,.245,{map:brushed,envMapIntensity:1.27}),
  bright:mat(0xd2d9dc,.88,.18),stainless:mat(0xb8c6cf,.78,.29),alum:mat(0x93a1a9,.66,.4),
  rubber:mat(0x232e34,.04,.8),bolt:mat(0xd8dcdf,.75,.27),
  beam:mat(0x3d566e,.44,.44),iron:mat(0x293d51,.44,.5), dark:mat(0x122735,.25,.5),
  galv:mat(0x92a2b2,.62,.44),light:mat(0xc1cbd4,.35,.48),
  gold:mat(0xf6a50a,.23,.35),gold2:mat(0xffbc16,.19,.37),
  aqua:mat(0x007e82,.36,.28),blue:mat(0x175b97,.31,.39),green:mat(0x248269,.25,.42),
  red:mat(0xc83421,.27,.36),wall:mat(0xbac6ce,.15,.71),plinth:mat(0x8e989f,.09,.87),
  floor:mat(0xc1c7c8,.12,.57,{map:concrete,bumpMap:concrete,bumpScale:.014}),
  white:mat(0xeaece9,.1,.59),black:mat(0x1c242d,.1,.6),
  lightbox:basic(0xfffcf0),exit:sign('安全出口  →','#027456','#f5fff5',3.1),
  glass:mat(0xb4d5e1,.12,.2,{transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide}),
  ao:basic(0x101924,{map:canvasTex(128,128,(g)=>{
   const grad=g.createRadialGradient(64,64,0,64,64,64)
   grad.addColorStop(0,'#000000e0');grad.addColorStop(.44,'#00000080');grad.addColorStop(1,'#00000000')
   g.fillStyle=grad;g.fillRect(0,0,128,128)
  }),transparent:true,opacity:.48,depthWrite:false}),
 }
}
const geometries={cube:new T.BoxGeometry(),plane:new T.PlaneGeometry(),ball:new T.SphereGeometry(1,20,12)}
export const unity=(k,init)=>geometries[k]??(geometries[k]=init())
const Q=(e)=>e?.isQuaternion?e:new T.Quaternion().setFromEuler(new T.Euler(...(e||[0,0,0])))

export class Kit{
 constructor(parent,name,mats){
  this.g=new T.Group();this.g.name=name;parent.add(this.g)
  this.batches=new Map();this.m=mats;this.tag='';this.shadow=true
 }
 part(geo,m,x,y,z,sx=1,sy=1,sz=1,rot){
  const material=typeof m==='string'?this.m[m]:m
  if(!material)throw Error('材料未定义 '+m)
  const key=geo.uuid+material.uuid+(this.shadow?1:0)
  if(!this.batches.has(key))this.batches.set(key,{geo,material,matrices:[],tags:[],cast:this.shadow})
  const unit=this.batches.get(key)
  unit.matrices.push(new T.Matrix4().compose(vec(x,y,z),Q(rot),vec(sx,sy,sz)))
  unit.tags.push(this.tag)
 }
 box(m,x,y,z,w,h,d,r){this.part(geometries.cube,m,x,y,z,w,h,d,r)}
 plane(m,x,y,z,w,h,r){this.part(geometries.plane,m,x,y,z,w,h,1,r)}
 cyl(m,x,y,z,r,h,axis='y',n=24){
  const rot=axis==='y'?undefined:axis==='z'?[PI/2,0,0]:axis==='x'?[0,0,PI/2]:axis
  this.part(unity('c'+n,()=>new T.CylinderGeometry(1,1,1,n)),m,x,y,z,r,h,r,rot)
 }
 ball(m,x,y,z,w,h=w,d=w,r){this.part(geometries.ball,m,x,y,z,w,h,d,r)}
 rod(m,A,B,r,n=12){
  const a=vec(...A), b=vec(...B),c=a.clone().lerp(b,.5),dir=b.sub(a)
  if(dir.length()<.0001)return
  this.cyl(m,c.x,c.y,c.z,r,dir.length(),new T.Quaternion().setFromUnitVectors(Y,dir.normalize()),n)
 }
 bar(m,A,B,w,d=w){
  const a=vec(...A),b=vec(...B),c=a.clone().lerp(b,.5),dir=b.sub(a)
  this.box(m,c.x,c.y,c.z,w,dir.length(),d,new T.Quaternion().setFromUnitVectors(Y,dir.normalize()))
 }
 ring(m,x,y,z,r,th,axis='y',n=48){
  const v=th/r,rot=axis==='y'?[PI/2,0,0]:axis==='x'?[0,PI/2,0]:null
  this.part(unity('t'+n+'_'+v,()=>new T.TorusGeometry(1,v,8,n)),m,x,y,z,r,r,r,rot)
 }
 pipe(m,pts,r,bend=.18,n=16){
  const ps=pts.map(p=>vec(...p)),line=new T.CurvePath()
  let last=ps[0]
  for(let i=1;i<ps.length-1;i++){
   const a=ps[i-1],b=ps[i],c=ps[i+1],R=Math.min(bend,a.distanceTo(b)*.46,b.distanceTo(c)*.46)
   const p=b.clone().lerp(a,R/b.distanceTo(a)),q=b.clone().lerp(c,R/b.distanceTo(c))
   line.add(new T.LineCurve3(last,p));line.add(new T.QuadraticBezierCurve3(p,b,q));last=q
  }
  line.add(new T.LineCurve3(last,ps.at(-1)))
  const pathP=line.curves.flatMap((c,i)=>c.getPoints(c.isLineCurve3?1:9).slice(i?1:0))
  const shape=new T.CurvePath()
  shape.getPointAt=t=>{
   const s=t*(pathP.length-1),idx=Math.min(pathP.length-2,Math.floor(s))
   return pathP[idx].clone().lerp(pathP[idx+1],s-idx)
  }
  shape.getTangentAt=t=>shape.getPointAt(Math.min(1,t+.0002)).sub(shape.getPointAt(Math.max(0,t-.0002))).normalize()
  this.part(new T.TubeGeometry(shape,pathP.length-1,r,n,false),m,0,0,0)
 }
 shade(x,z,w,d,y=.007){this.plane('ao',x,y,z,w,d,[-PI/2,0,0])}
 end(){
  for(const {geo,material,matrices,tags,cast} of this.batches.values()){
   let mesh=new T.InstancedMesh(geo,material,matrices.length)
   mesh.name=this.g.name+'_'+this.g.children.length
   matrices.forEach((t,i)=>mesh.setMatrixAt(i,t))
   mesh.userData.labels=tags;mesh.receiveShadow=!material.transparent
   mesh.castShadow=cast&&!material.transparent&&!material.isMeshBasicMaterial
   this.g.add(mesh)
  }
  this.batches.clear()
  return this.g
 }
}

export function solid(parent,geo,m,x,y,z,id,rot){
 const o=new T.Mesh(geo,m);o.position.set(x,y,z)
 if(rot)o.quaternion.copy(Q(rot))
 o.userData.label=id;o.name=id||'part'
 o.receiveShadow=true;o.castShadow=!m.transparent&&!m.isMeshBasicMaterial;parent.add(o);return o
}
export function lighting(scene,env,room=false){
 scene.background=new T.Color(0xc7dfed)
 scene.fog=new T.FogExp2(0xcbd8de,room?.004:.006)
 scene.environment=env.texture
 scene.environmentIntensity=room?.88:.55
 const hemi=new T.HemisphereLight(0xeaf5ff,0xffedd1,room?1.22:.53);scene.add(hemi)
 const sun=new T.DirectionalLight(0xfff0d9,room?1.25:3.9)
 sun.position.set(-20,room?13:7.45,10);sun.castShadow=true
 const o=room?10:17
 Object.assign(sun.shadow.camera,{left:-o,right:o,top:o,bottom:-o,near:.1,far:61})
 sun.shadow.mapSize.set(3072,3072);sun.shadow.bias=-.00016;sun.shadow.normalBias=.018;sun.shadow.radius=2
 scene.add(sun)
 const fill=new T.DirectionalLight(0xb9ddff,.46);fill.position.set(3,6,-6);scene.add(fill)
 return sun
}

