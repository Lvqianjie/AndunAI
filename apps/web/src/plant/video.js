import * as T from 'three'
import {channels,fmt} from './signals.js'
import {print} from './parts.js'
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})

export class Video {
 constructor(site){
  this.site=site;this.targets={}
  this.cams=channels.map(({eye,look,fov})=>{
   const c=new T.PerspectiveCamera(fov,16/9,.08,480)
   c.position.set(...eye);c.lookAt(...look)
   return c
  })
  this.clear()
 }
 clear(){
  this.buffers={};this.last=-Infinity;this.round=0;this.lastId=null
 }
 async grab(id,r,full=false){
  const site=this.site,renderer=site.r,cam=this.cams[id-1],tag=channels[id-1]
  const w=full?1152:id===1?896:448,h=w*9/16
  const frame=this.buffers[id]??=canvas(w,h)
  if(frame.width!==w){frame.width=w;frame.height=h}
  const g=frame.getContext('2d')
  if(site.state.offlineCamera===id){
   g.fillStyle='#102433';g.fillRect(0,0,w,h)
   print(g,'V1    /    信号中断',w/2,h/2,34,'#ffc268')
  }else{
   let render=this.targets[w]
   if(!render){
    const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,depthBuffer:true})
    const temp=canvas(w,h).getContext('2d'),pixels=temp.createImageData(w,h)
    render=this.targets[w]={target,temp,pixels,view:new Uint8Array(pixels.data.buffer)}
   }
   const {target,temp,pixels,view}=render
   const before=renderer.getRenderTarget()
   renderer.setRenderTarget(target);renderer.render(site.factory.scene,cam)
   const ready=renderer.readRenderTargetPixelsAsync(target,0,0,w,h,view);renderer.setRenderTarget(before);await ready
   temp.putImageData(pixels,0,0)
   g.save();g.translate(0,h);g.scale(1,-1);g.drawImage(temp.canvas,0,0);g.restore()
  }
  const u=w/1024
  g.fillStyle='#05131ec7';g.fillRect(0,0,w,u*49)
  print(g,'V'+id+'   '+tag.name,21*u,25*u,26*u,'white',600,'left')
  print(g,'情境 '+r.time+'     采集 '+r.clock,w-20*u,25*u,23*u,'#ddf7ff',500,'right')
  frame.stamp=r.clock
  return frame
 }
 drawWall(r){
  const tex=this.site.cctvTexture,g=tex.image.getContext('2d')
  g.fillStyle='#071827';g.fillRect(0,0,1728,696)
  for(const [id,x,y,w,h] of [[1,6,6,1088,612],[2,1100,6,544,305],[7,1100,315,544,303]]){
   const frame=this.buffers[id]
   if(frame)g.drawImage(frame,x,y,w,h)
   else print(g,'V'+id+'    接入中',x+w/2,y+h/2,26,'#9bbec8')
  }
  const info=['P-101'+r.pump+'  运行','FT-101   '+fmt(r,'flow')+' m³/h','PT-101   '+fmt(r,'pressure')+' MPa','GD-101   '+fmt(r,'g1')+' %LEL','GD-102   '+fmt(r,'g2')+' %LEL']
  info.forEach((t,i)=>print(g,t,137+i*338,644,27,i===3&&r.g1==null?'#ffc077':i?'#dcf6ff':'#60efd6'))
  tex.needsUpdate=true
 }
 update(ms,r,seated){
  if(this.pending||this.site.life.signal.aborted)return false
  this.pending=true;this.paint(ms,r,seated).catch(()=>this.site.on?.("miss","摄像信号中断")).finally(()=>this.pending=false)
  return false
 }
 async paint(ms,r,seated){
  const output=seated?document.querySelector('#livefeed'):null,id=Number(output?.dataset.channel)
  if(seated&&!output){
   if(this.wallTick!==r.tick){this.wallTick=r.tick;await this.grab([1,2,7][this.round++%3],r);this.drawWall(r);this.site.refresh=true}
   return false
  }
  if(output&&this.buffers[id]&&this.lastId===id&&ms-this.last<245&&this.buffers[id].stamp===r.clock){
   if(!output.dataset.stamp)this.present(output,this.buffers[id])
   return false
  }
  if(!seated&&ms-this.last<385&&this.round>=3&&!this.lastId)return false
  this.last=ms;this.lastId=id||null
  if(output){
   const frame=await this.grab(id,r,true)
   if(!this.site.life.signal.aborted&&Number(output.dataset.channel)===id){this.present(output,frame);output.dataset.presented=String(id)}
  }
  else {await this.grab([1,2,7][this.round++%3],r);this.drawWall(r);this.site.refresh=true}
  return true
 }
 present(canvas,frame){
  canvas.getContext('2d').drawImage(frame,0,0,canvas.width,canvas.height)
  canvas.dataset.stamp=frame.stamp
 }
}
