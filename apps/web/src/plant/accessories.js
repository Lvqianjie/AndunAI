import * as T from 'three'
import {Kit,mat,basic,sign,solid,rng,canvasTex} from './parts.js'
import {tanks} from './access.js'
export function fixtures(site,flags){
 const [wrapped,shared,open,missing,poly,purge,frost,leak]=flags
 const {scene}=site.factory,m=site.materials
 const group=(name,show,make)=>{
 const k=new Kit(scene,name,m);k.tag=name
 make(k);const o=k.end();o.visible=!!show;o.userData.accessory=true
 }
 group('GD-101 探测器',wrapped,k=>{
 const film=mat(0xddeaf2,0,.28,{transparent:true,opacity:.58,side:T.DoubleSide,depthWrite:false})
 const path=new T.CylinderGeometry(.102,.089,.21,13,4,true)
 const p=path.attributes.position
 for(let j=0;j<p.count;j++)p.setX(j,p.getX(j)+.007*Math.cos(j*2.7))
 path.computeVertexNormals()
 k.part(path,film,.69,.54,2.931);k.cyl(film,.69,.435,2.931,.091,.005);k.ring('white',.69,.63,2.931,.076,.007)
 })
 group('PT-101 变送器',shared,k=>{
 k.pipe('stainless',[[-1.586,1.92,2.36],[-1.18,1.92,2.36],[-1.18,2.29,2.36]],.018,.052)
 k.cyl('blue',-1.18,2.32,2.36,.112,.15,'z')
 k.cyl('iron',-1.18,2.32,2.44,.09,.018,'z')
 k.plane(sign('PT-101','#164c60'),-1.18,2.16,2.42,.25,.07)
 })
 for(const [i,x,y,z] of [[0,-1.12,2.94,-.72],[1,-5.93,tanks[0].H-.26,-15.92]]){
 group('PSV-10'+(i+1)+' 安全阀',i||!missing,k=>{
 k.cyl('valve',x,y+.34,z,.081,.72)
 k.cyl('blue',x,y+.64,z,.142,.36)
 for(const h of [.3,.37,.83,1.23])k.cyl('iron',x,y+h,z,.174,.044)
 for(let j=0;j<8;j++)k.cyl('bright',x+.146*Math.sin(j*Math.PI/4),y+.334,z+.146*Math.cos(j*Math.PI/4),.019,.15,'y',6)
 k.cyl('stainless',x,y+1.01,z,.021,.48)
 if(i&&open){
 const pts=Array.from({length:90},(_,j)=>new T.Vector3(.095*Math.sin(.48*j),j*.0043,.095*Math.cos(.48*j)))
 k.part(new T.TubeGeometry(new T.CatmullRomCurve3(pts),90,.012,8,false),'iron',x,y+.84,z)
 }else k.cyl('blue',x,y+1.03,z,.125,.4)
 k.cyl('alum',x,y+1.3,z,.062,.11,'y',8)
 k.plane(sign('PSV-10'+(i+1),'#274654'),x,y+.66,z+.148,.302,.091)
 const d=i?-1:1
 k.pipe('stainless',[[x,y+.62,z],[x+.54*d,y+.62,z],[x+.54*d,y+.62,z-1.2],[x+.54*d,y,z-1.2]],.069,.18)
 k.cyl('iron',x+.298*d,y+.62,z,.101,.061,'x')
 })
 }
 for(const [i,paint] of [mat(0x16938c,.35,.43),mat(0xe6e4d7,.01,.92)].entries()){
 group('L-101 外输管',i===poly,k=>{
 k.cyl(paint,3.52,2.94,-.72,.176,1.0,'x',32)
 for(const x of [3.02,4.02])k.cyl('alum',x,2.94,-.72,.211,.078,'x',32)
 k.plane(sign('乙醇   →','#08605a'),3.52,2.94,-.539,.65,.144)
 })
 }
 group('L-101 支管',purge,k=>{
 k.pipe('aqua',[[3.72,2.94,-.72],[3.72,3.74,-.72],[4.54,3.74,-.72]],.049,.13)
 k.cyl('iron',4.52,3.74,-.72,.081,.049,'x')
 k.plane(sign('空气   ←','#134f80'),4.1,3.745,-.665,.45,.102)
 })
 group('P-101B 泵体',frost,k=>{
 const rand=rng(431)
 const crust=canvasTex(512,256,(g,w,h)=>{
 const p=g.createImageData(w,h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 const v=rand(),t=.45+.19*Math.sin(i*.056+j*.04)+.13*Math.cos(j*.11-i*.07)+.12*Math.sin(i*.37+j*.128)+.44*v
 p.data.set([193+50*v,216+32*v,229+26*v,Math.max(0,t-.33)*440],4*(j*w+i))
 }
 g.putImageData(p,0,0)
 })
 const ice=mat(0xffffff,.01,.92,{map:crust,transparent:true,depthWrite:false})
 k.part(new T.SphereGeometry(1,48,32),ice,4.564,.95,2.18,.391,.499,.501)
 k.cyl(ice,4.564,.95,2.18,.484,.395,'x',56)
 k.cyl(ice,4.564,1.41,2.18,.184,.4,'y',40)
 k.cyl(ice,4.987,.95,2.18,.205,.26,'x',40)
 })
 group('FV-101 出口调节阀',true,k=>{
 k.ball('valve',5.4,2.94,-.72,.31,.235,.22)
 k.cyl('stainless',5.4,3.32,-.72,.038,.45)
 k.cyl('aqua',5.4,3.62,-.72,.271,.162)
 k.plane(sign('FV-101','#164c60'),5.4,3.608,-.44,.408,.105)
 })
 const stem=solid(scene,new T.BoxGeometry(.153,.043,.07),m.gold,5.4,3.34,-.647,'FV-101 阀位')
 group('FL-101 出口法兰',true,k=>{k.plane(sign('FL-101','#284454'),-1.938,1.65,2.457,.265,.076)})
 group('FL-101 接缝',leak,k=>{
 const wet=mat(0x327790,.04,.06,{transparent:true,opacity:.82})
 k.cyl(wet,-1.936,1.643,2.18,.277,.015,'y',56)
 for(const [i,x] of [-.09,.012,.054].entries()){
 const z=2.18+Math.sqrt(.273**2-x**2)
 const pts=[[x,1.64,z],[x,1.587,z+.013],[x,1.38,z+.013]]
 for(let j=0;j<=10;j++){const t=1.06-j*.204;pts.push([x+.016*Math.sin(j),.95+.503*Math.sin(t),2.18+.506*Math.cos(t)])}
 k.pipe(wet,pts.map(([a,b,c])=>[a-1.936,b,c]),i===0?.012:.008,.035,8)
 }
 })
 const drops=Array.from({length:5},()=>solid(scene,new T.SphereGeometry(.014,8,6),basic('#a6e3ef'),-2.026,.54,2.47,'FL-101 法兰'))
 for(const drop of drops)drop.visible=!!leak
 for(const [i,label] of ['TT-101','VT-101'].entries())group(label+' 轴承座',true,k=>{
 k.plane(sign(label,'#183748'),-2.37,.89+i*.115,2.46,.216,.063)
 })
 site.animateParts=ms=>{
 stem.visible=site.state.op!=null
 if(stem.visible)stem.position.y=3.19+.003*site.state.op
 if(!leak)return false
 drops.forEach((o,i)=>{const t=(ms/1000+i*.61)%3.05;o.visible=t<.214;o.position.y=.54-4.905*t*t;o.scale.y=1+t*2.4})
 return true
 }
 scene.updateMatrixWorld(true)
}
