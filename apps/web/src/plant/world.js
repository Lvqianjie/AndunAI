import {Motion,ViewDirection} from './motion.js'
import {Walk,routes,pointAt} from './access.js'
import {Video} from './video.js'
import {sample,fmt,instruments} from './signals.js'
import * as T from 'three'
import {workshop} from './site.js'
import {room} from './room.js'
import {inspector} from './inspector.js'
import {palette,shadeScene,environment,vec,PI} from './parts.js'
const {clamp,lerp,damp}=T.MathUtils
const preset={menu:{x:0,z:-4.1,az:-.376,el:.143,dist:32.68,aim:3.68},field:{x:-8.54,z:8.37,az:-.575,el:-.107,dist:0},room:{x:.08,z:3.59,az:0,el:.059,dist:0}}
const rad=x=>x*PI/180
export class Site {
 constructor(canvas,on){
  this.timing={init:performance.now()};this.canvas=canvas;this.on=on;this.life=new AbortController()
  this.quality=localStorage.getItem('etoh-quality')||'lite'
  const lite=this.quality==='lite'
  const r=this.r=new T.WebGLRenderer({canvas,antialias:!lite,powerPreference:'high-performance',preserveDrawingBuffer:true})
  r.shadowMap.enabled=!lite;r.shadowMap.type=T.PCFShadowMap
  r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=true
  this.cam=new T.PerspectiveCamera(54,1,.062,480)
  this.ray=new T.Raycaster();this.keys=new Set();this.frames=0
  this.timing.gpu=performance.now()
  this.materials=this.mats=palette();this.timing.palette=performance.now()
  this.env=lite?{texture:null}:environment(r);this.timing.environment=performance.now()
  this.factory=workshop(this.mats,this.env,this.quality);this.timing.site=performance.now()
  this.person=inspector(this.factory.scene,this.mats)
  this.person.root.visible=false
  this.factory.scene.updateMatrixWorld(true)
  this.cam.position.set(0,3,15.6);this.cam.lookAt(0,3.75,0)
  const tex=this.cctvTexture=new T.CanvasTexture(document.createElement('canvas'))
  tex.colorSpace=T.SRGBColorSpace;tex.image.width=1650;tex.image.height=666;tex.generateMipmaps=false;tex.minFilter=T.LinearFilter
  this.motion=new Motion();this.view=new ViewDirection(localStorage.getItem('etoh-follow')!=='off')
  this.walk=new Walk();this.video=new Video(this);this.state={}
  this.patrol=this.person
  this.mode='menu'
  this.markers=[];this.zoom=1;this.zoomTarget=1;this.shoulder=1
  this.enabled=true;this.paused=false;this.edit=false
  this.resize();this.reset();this.events()
  if(this.quality==='high')this.screenFx()
  this.refresh=true;this.last=performance.now();this.drawFrame=this.drawFrame.bind(this)
  this.frameId=requestAnimationFrame(this.drawFrame)
 }
 ensureRoom(){
  if(this.seat)return
  this.seat=room(this.mats,this.env,this.cctvTexture)
  this.operator=inspector(this.seat.scene,this.mats,'中 控 值 班')
  this.operator.root.visible=false
 }
 screenFx(){
  const sz=this.r.getDrawingBufferSize(new T.Vector2())
  if(this.fb)this.fb.dispose()
  this.fb=new T.WebGLRenderTarget(sz.x,sz.y,{samples:Math.min(4,this.r.capabilities.maxSamples),depthTexture:new T.DepthTexture(sz.x,sz.y,T.UnsignedIntType)})
  this.postScene=new T.Scene()
  this.postCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const effect=this.effect=new T.ShaderMaterial({
   uniforms:{diffuse:{value:this.fb.texture},depthTex:{value:this.fb.depthTexture},coef:{value:new T.Vector2()},res:{value:sz}},
   vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
    varying vec2 coord;
    uniform sampler2D diffuse,depthTex;
    uniform vec2 coef,res;
    float zAt(vec2 uv){float d=texture2D(depthTex,uv).x;return 29.76/(480.-d*479.938);}
    vec3 point(vec2 uv){float z=zAt(uv);return vec3((uv*2.-1.)*coef*z,-z);}
    void main(){
      vec3 c=texture2D(diffuse,coord).rgb;
      vec3 p=point(coord);
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      float o=0.;
      float ang=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      for(int j=0;j<16;j++){
        float k=(float(j)+.6)/16.;
        float rad=.012+.53*k*k;
        vec2 off=vec2(cos(ang),sin(ang))*rad/(-2.*coef*p.z);
        vec3 delta=point(coord+off)-p;
        float ds=length(delta);
        o+=max(0.,dot(delta,n)/max(ds,.0001)-.06)*max(0.,1.-ds*1.65);
        ang+=2.39996;
      }
      c*=1.0-min(.64,o*.134);
      c=mix(c,vec3(.025,.05,.07),.009);
      c=pow(max(c,vec3(.001)),vec3(1.09))*1.07;
      vec2 v=(coord-.5)*1.5;
      c*=1.-.16*dot(v,v);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
  this.postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),effect))
 }
 resize(){
  const w=this.canvas.clientWidth,H=this.canvas.clientHeight
  this.r.setPixelRatio(this.quality==='high'?Math.min(devicePixelRatio,1.6,Math.sqrt(2750000/(w*H))):Math.min(1,Math.sqrt(1280000/(w*H))))
  const lite=this.quality==='lite'
  this.r.shadowMap.enabled=!lite
  if(!lite&&!this.env.texture){
   this.env=environment(this.r);this.factory.scene.environment=this.env.texture
   if(this.seat)this.seat.scene.environment=this.env.texture
  }
  for(const scene of [this.factory.scene,this.seat?.scene])if(scene)shadeScene(scene,lite)
  const light=this.factory.sun
  const target=lite?1536:3072
  if(light.shadow.mapSize.x!==target){light.shadow.mapSize.set(target,target);light.shadow.map?.dispose();light.shadow.map=null}
  this.patrol.root.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=!lite})
  this.r.shadowMap.needsUpdate=true
  this.r.setSize(w,H,false)
  this.cam.aspect=w/H
  if(this.fb){
   this.r.getDrawingBufferSize(this.effect.uniforms.res.value)
   const {x,y}=this.effect.uniforms.res.value;this.fb.setSize(x,y)
  }
  this.refresh=true
 }
 reset(){
  this.walk.stop();this.flight=null;this.player={...preset[this.mode]}
  this.zoom=this.zoomTarget=1;this.clearInput();this.shoulder=1
  this.view.align(this.player);this.lastFocus=null
  this.first=this.mode!=='menu';this.refresh=true
 }
 switch(mode,code,state){
  if(mode==='room')this.ensureRoom()
  this.enabled=true;this.transition=null;this.seated=false;this.mode=mode;this.past=false;this.framing=false
  this.person.root.visible=false;this.code=code
  this.person=mode==='room'?this.operator:this.patrol
  this.factory.set(code||'B',state||{})
  this.alarm=!!state?.evacuate
  this.reset()
  this.r.shadowMap.needsUpdate=true;this.markers=[]
  this.state=state||{}
  this.video.clear();this.measure();this.resize()
 }
 setStage(state,code){
  this.clearInput();this.walk.stop();this.video.clear();this.past=false;this.framing=false
  this.state=state;this.factory.set(code,state);this.alarm=state.evacuate
  this.measure();this.r.shadowMap.needsUpdate=true;this.refresh=true
 }
 measure(){
  this.tick=Math.floor(Date.now()/1000)
  this.row=sample(this.state);if(!this.row.clock)return
  this.factory.meters.update(this.row,performance.now()/1000)
  if(this.mode==='room')this.seat.update(this.state,this.row)
 }
 clearInput(){
  this.keys.clear();this.motion.clear();this.joyX=this.joyY=0
  this.refresh=true
 }
 toggleFollow(){
  if(this.mode==='menu'||this.alarm||this.seated)return
  this.view.toggle(this.player)
  localStorage.setItem('etoh-follow',this.view.follow?'on':'off')
  this.refresh=true;this.on('follow',this.view.follow)
 }
 followPoint(){
  if(this.mode!=='room'||this.seated)return null
  return this.seatPoint()
 }
 resetDirection(){
  this.walk.stop();this.lastFocus=null;this.zoomTarget=1
  this.player.az=0;this.player.el=-.045;this.view.align(this.player);this.refresh=true
 }
 targetMeter(){
  if(this.motion.jump)return this.on('miss','落地后可对准仪表。')
  const options=[]
  for(const m of this.factory.meters.list){
   const ray=m.plane.position.clone().sub(this.eye),d=ray.length()
   if(d>7.5)continue
   const dir=ray.normalize()
   const hit=this.cast(this.factory.scene,this.eye,dir,d+.1)
   if(hit?.object!==m.plane)continue
   const front=vec(0,0,-1).applyEuler(new T.Euler(this.view.el,this.view.az,0,'YXZ'))
   const score=d*.042+1-dir.dot(front)
   options.push({id:m.id,score,dir,d})
  }
  if(!options.length)return this.on('miss','附近没有可直视的表盘，请调整站位。')
  options.sort((a,b)=>a.score-b.score)
  if(!this.lastFocus||!options.some(o=>o.id===this.lastFocus)||!this.focusOrder?.includes(this.lastFocus))this.focusOrder=options.map(o=>o.id)
  const start=this.focusOrder.indexOf(this.lastFocus)
  const next=this.focusOrder.slice(start+1).concat(this.focusOrder.slice(0,start+1)).find(id=>options.some(o=>o.id===id))
  const target=options.find(o=>o.id===next)||options[0]
  this.lastFocus=target.id;this.walk.stop()
  const {dir,d}=target
  this.first=true;this.player.az=Math.atan2(-dir.x,-dir.z);this.player.el=Math.asin(dir.y)
  this.view.align(this.player)
  this.zoomTarget=clamp(d*1.48,1,5.8);this.refresh=true;this.on('focus',target.id)
 }
 go(id){
  if(this.mode!=='field'||this.alarm||this.state.retired)return
  this.motion.clear();this.zoomTarget=1;this.lastFocus=null;this.walk.go(this.player,id);this.refresh=true
 }
 sit(on){
  if(this.seated===on)return
  this.seated=on;this.video.last=-Infinity;this.refresh=true
 }
 viewpoint(id){
  const begin={...this.player};this.reset()
  const poses={pump:{x:-1.1,z:1.8,az:-.29,el:.25,dist:10.84,aim:1.01},tanks:{x:-.37,z:-14.65,az:-.37,el:.44,dist:33.1,aim:6.5},aerial:{x:0,z:-7.5,az:-.41,el:1.058,dist:55.7,aim:4.9},rack:{x:15.1,z:1.68,az:-.48,el:.315,dist:21.8,aim:3.52}}
  if(poses[id])Object.assign(this.player,poses[id])
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const end={...this.player}
   begin.az=end.az+Math.atan2(Math.sin(begin.az-end.az),Math.cos(begin.az-end.az))
   this.flight={begin,end,t:performance.now()}
  }
 }
 compare(past){
  if(this.mode!=='field'||this.alarm)return
  this.past=past;this.measure();this.factory.set(this.code,{...this.state,past});this.r.shadowMap.needsUpdate=true;this.refresh=true
 }
 switchCam(){
  if(this.mode==='menu'||this.alarm)return
  this.first=!this.first;this.refresh=true;this.zoomTarget=1
  this.on('cam',this.first)
 }
 turn(dx,dy){
  if(this.alarm)return
  if(!dx&&!dy)return
  const p=this.view.follow||this.mode==='menu'?this.player:this.view
  if(this.view.follow)this.walk.stop()
  this.lastFocus=null
  if(this.mode==='menu'){
   this.flight=null;p.az-=dx*.003
   if(p.dist<19)p.az=clamp(p.az,-1.55,1.43)
   p.el=clamp(p.el+dy*.002,.032,1.26)
  }else{
   p.az-=dx*.0034/this.zoom
   p.el=clamp(p.el-dy*.0034/this.zoom,-1.19,1.17)
  }
  this.refresh=true
 }
 magnify(step){
  if(this.alarm)return
  this.zoomTarget=clamp(this.zoomTarget*step,this.mode==='menu'?.64:1,this.mode==='field'?5.8:1.95);this.refresh=true
 }
 pause(){
  cancelAnimationFrame(this.frameId);this.life.abort();this.selection.remove()
  this.clearInput();this.walk.stop();this.drag=null;this.paused=true;this.on=null
  for(const k of ['oncontextmenu','onwheel','onpointerdown','onpointermove','onpointerup','onpointercancel'])this.canvas[k]=null
  this.canvas.onclick=null;this.canvas.remove()
 }
 resume(on){
  this.life=new AbortController();this.on=on;this.events()
  this.frames=0;this.timing={init:performance.now()};this.paused=false
  this.last=performance.now();this.frameId=requestAnimationFrame(this.drawFrame)
 }
 dispose(){
  this.pause()
  for(const v of Object.values(this.video.targets))v.target.dispose()
  this.fb?.dispose();this.cctvTexture.dispose();this.r.dispose();this.r.forceContextLoss()
 }
 events(){
  const C=this.canvas,listen=(node,type,f)=>node.addEventListener(type,f,{signal:this.life.signal})
  const box=this.selection=document.createElement('div');box.id='selection';box.hidden=true;document.body.append(box)
  C.style.touchAction='none'
  listen(window,'resize',()=>this.resize())
  listen(window,'blur',()=>{this.clearInput();this.drag=null;box.hidden=true;this.walk.stop()})
  listen(document,'visibilitychange',()=>{if(document.hidden)this.clearInput()})
  listen(window,'keydown',e=>{
   if(this.mode==='field'&&['KeyJ','KeyE','KeyQ','KeyR','KeyF'].includes(e.code))return
   if(this.seated||!this.enabled||e.metaKey||e.ctrlKey||e.altKey||/input|textarea|select/i.test(e.target.tagName))return
   if(e.code==='Space'&&this.mode!=='menu'){
    e.preventDefault()
    if(e.repeat||this.alarm||this.state.retired)return
    if(this.mode!=='field'||!this.walk.canJump(this.player))return this.on('miss','跳跃仅在安全员开放地面漫游区启用，楼梯、设备区及控制室保持正常步行。')
    this.walk.stop();this.motion.launch();this.refresh=true
    return
   }
   if(e.repeat)return
   if(e.code==='KeyC')this.toggleFollow()
   if(e.code==='KeyX'&&this.mode==='field'){this.walk.stop();this.refresh=true}
   if(e.code==='KeyE'&&this.mode==='room'){this.on('seat');return}
   if(['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyI','KeyJ','KeyK','KeyL'].includes(e.code)){
    e.preventDefault()
    if(e.code==='KeyW'&&!this.keys.has(e.code)&&!this.alarm&&!this.player.track)this.motion.pressW(e.timeStamp)
    this.keys.add(e.code);this.refresh=true
   }
   if(e.code==='KeyG'&&this.mode==='field'&&!this.alarm&&!e.repeat)this.targetMeter()
   if(e.code==='KeyV')this.switchCam()
   if(e.code==='KeyQ'&&!this.alarm){this.shoulder*=-1;this.refresh=true}
   if(e.code==='KeyZ')this.magnify(this.zoomTarget<=1?2.2:.1)
   if(e.code==='KeyF'||e.code==='KeyE')this.hit(this.canvas.clientWidth/2,this.canvas.clientHeight/2)
   if(e.code==='KeyR')this.on('report')
  })
  listen(window,'keyup',e=>{
   if(e.code==='KeyW')this.motion.upW()
   if(this.keys.delete(e.code))this.refresh=true
  })
  C.oncontextmenu=e=>e.preventDefault()
  C.onwheel=e=>{if(this.mode==='field')return;if(this.enabled){e.preventDefault();this.magnify(e.deltaY<0?1.13:1/1.13)}}
  C.onpointerdown=e=>{
   if(!this.enabled||this.seated||document.pointerLockElement===C)return
   e.preventDefault()
   C.setPointerCapture(e.pointerId)
   this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,length:0,frame:this.mode==='field'&&!this.alarm&&(this.framing||e.shiftKey)}
   C.classList.add('dragging')
  }
  C.onpointermove=e=>{
   if(document.pointerLockElement===C&&this.enabled){this.turn(e.movementX,e.movementY);return}
   const d=this.drag
   if(!d&&this.enabled&&this.mode==='room'&&e.pointerType==='mouse'){
    C.style.cursor=this.screenAt(e.clientX-C.getBoundingClientRect().left,e.clientY-C.getBoundingClientRect().top)?'pointer':'grab'
   }
   if(!d||!this.enabled||d.id!==e.pointerId)return
   if(d.frame){
    box.hidden=false;box.style.cssText='left:'+Math.min(e.clientX,d.x)+'px;top:'+Math.min(e.clientY,d.y)+'px;width:'+Math.abs(e.clientX-d.x)+'px;height:'+Math.abs(e.clientY-d.y)+'px';return
   }
   const x=e.clientX-d.x,y=e.clientY-d.y;d.x=e.clientX;d.y=e.clientY;d.length+=Math.abs(x)+Math.abs(y)
   if(d.length>4)this.turn(x,y)
  }
  C.onpointerup=e=>{
   const d=this.drag;C.classList.remove('dragging');this.drag=null
   box.hidden=true
   if(d?.frame&&this.enabled){
    this.framing=false;this.on('framed')
    const w=Math.abs(d.x-e.clientX)/this.canvas.clientWidth,h=Math.abs(d.y-e.clientY)/this.canvas.clientHeight
    if(w>.45||h>.47||w*h>.095)return this.on('miss','选区过大，请缩小至所观察的局部。')
    this.hit((d.x+e.clientX)/2-C.getBoundingClientRect().left,(d.y+e.clientY)/2-C.getBoundingClientRect().top,(w>.006&&h>.008)?[w,h]:null);return
   }
   if(d&&d.length<=5&&this.enabled&&e.button===0)this.hit(e.clientX-C.getBoundingClientRect().left,e.clientY-C.getBoundingClientRect().top)
  }
  C.onpointercancel=()=>{this.drag=null;box.hidden=true;C.classList.remove('dragging')}
 }
 locate(node){
  this.clearInput();this.walk.stop()
  const [x,y,z]=node.three_preset.pos,[tx,ty,tz]=node.three_preset.target
  const az=Math.atan2(x-tx,z-tz),el=Math.atan2(ty-y,Math.hypot(x-tx,z-tz))
  const track=y>10?(x<0?'T-101':'T-102'):null
  this.first=true;this.zoomTarget=1;this.view.follow=true
  this.transition={from:{...this.player,y:this.player.y||0,az:az+Math.atan2(Math.sin(this.view.az-az),Math.cos(this.view.az-az))},to:{x,y:y-1.61,z,az,el,track,u:track?routes[track].total:0},start:performance.now()}
  this.refresh=true
 }
 move(dt,t){
  const p=this.player,cam=this.cam,key=(...k)=>+k.some(x=>this.keys.has(x)),aspect=cam.aspect
  if(this.mode==='room'&&this.seated){
   
   const depth=1.008
   this.person.root.visible=false
   cam.position.set(0,1.28,depth-.014);cam.rotation.set(0,0,0,'YXZ')
   cam.fov=2*Math.atan(Math.max(.7055/.914,1.2616/(aspect*.944))/(2*depth))*180/PI
  }else if(this.mode==='menu'){
   if(this.flight){
    const {begin,end,t:start}=this.flight
    const t=clamp((performance.now()-start)/680,0,1)
    for(const key of ['x','z','az','el','dist','aim'])p[key]=lerp(begin[key],end[key],t*t*(3-2*t))
    if(t===1)this.flight=null;else this.refresh=true
   }
   const R=p.dist, co=R*Math.cos(p.el)
   cam.position.set(p.x+co*Math.sin(p.az),p.aim+R*Math.sin(p.el),p.z+co*Math.cos(p.az))
   cam.lookAt(p.x,p.aim,p.z)
   this.factory.scene.fog.near=Math.max(23,R-2);this.factory.scene.fog.far=Math.max(99,R+60)
   cam.fov=clamp(2*Math.atan(Math.tan(.363)*Math.max(1,1.58/aspect))*180/PI,40,102)/this.zoom
  }else{
   this.factory.scene.fog.near=24;this.factory.scene.fog.far=101
   const field=this.mode==='field'
   if(this.transition){
    const {from,to,start}=this.transition
    const f=clamp((performance.now()-start)/720,0,1)
    for(const k of ['x','y','z','az','el'])p[k]=lerp(from[k],to[k],f*f*(3-2*f))
    p.track=null
    if(f===1){Object.assign(p,to);this.transition=null}
    this.refresh=true
   }
   const w=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')+ (this.joyY||0)
   const a=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+(this.joyX||0)
   if(this.keys.size)this.turn((key('KeyL')-key('KeyJ'))*dt*410,(key('KeyK')-key('KeyI'))*dt*370)
   const motion=this.motion,view=this.view
   const allowed=this.enabled&&!this.alarm
   if(!view.follow&&(w||a)&&!p.track){p.az=view.az;p.el=view.el}
   const input=motion.advance(dt,w,a,p.az,!!p.track,!field,!!key('ShiftLeft','ShiftRight'))
   const startX=p.x,startZ=p.z
   let gait={speed:0,dir:1}
   if(field){
    if(allowed)gait=this.walk.move(p,dt,input.w,input.a,view.follow&&this.drag?.length>4,input.speed,input.inFlight)
    if(gait.travel)this.lastFocus=null
    if(this.walk.dest)this.refresh=true
   }else if(allowed){
    const d=dt*input.speed/Math.max(1,Math.hypot(input.w,input.a)),c=Math.cos(p.az),s=Math.sin(p.az)
    const x=clamp(p.x+(input.a*c-input.w*s)*d,-2.92,2.92)
    const z=clamp(p.z+(-input.a*s-input.w*c)*d,1.45,4.58)
    if(z>=2.27||Math.abs(x+1.55)>=.49){p.x=x;p.z=z}
    else if(p.z>=2.27){p.x=x;p.z=2.27}
    else {p.x=-1.55+Math.sign(p.x+1.55)*.49;p.z=z}
    const travel=Math.hypot(p.x-startX,p.z-startZ)
    gait={travel,speed:travel/Math.max(dt,.001),yaw:Math.atan2(startX-p.x,startZ-p.z),dir:input.w<0?-1:1}
   }
   motion.velocity(p.x-startX,p.z-startZ,dt)
   view.update(p,gait,dt,this.first)
   if(motion.jump||motion.settle||motion.run||Math.abs(view.lateral)>.001)this.refresh=true
   const ground=p.y||0,eyeY=ground+(field?1.61:1.682)+motion.lift-.045*motion.landing
   cam.position.set(p.x,eyeY,p.z)
   this.eye=cam.position.clone()
   cam.rotation.set(view.el,view.az,0,'YXZ')
   this.person.root.visible=false
   if(!this.first){
    const angle=view.az,sy=Math.sin(angle),cy=Math.cos(angle)
    const length=field?(p.track?1.94:2.56):1.39
    const horizontal=Math.min(field?.68:.46,aspect*(field?.54:.27))*this.shoulder
    const pos=vec(sy*length+cy*horizontal,field?(p.track?.61-view.el*1.65:.57):.39,cy*length-sy*horizontal)
    const layer=field?this.factory.scene:this.seat.scene
    const hit=this.cast(layer,this.eye,pos.clone().normalize(),pos.length()+.28)
    if(hit)pos.multiplyScalar(clamp((hit.distance-.28)/pos.length(),0,1))
    if(pos.length()>.94){
     this.person.root.visible=true
     this.person.root.position.set(p.x,ground+motion.lift,p.z)
     this.person.root.rotation.y=view.facing
     this.person.animate(dt,gait.speed,gait.dir,t,view.el,gait.stairs,motion)
     cam.position.add(pos);cam.rotation.x=view.el-(field&&p.track?.135:.087)
    }
   }
   if(field){
    const last=this.shadePose
    if(!last||last.visible!==this.person.root.visible||Math.abs(eyeY-last.eyeY)>.014||Math.hypot(last.x-p.x,last.z-p.z)>.075||Math.abs(last.az-p.az)>.06){
     this.r.shadowMap.needsUpdate=true
     this.shadePose={eyeY,x:p.x,z:p.z,az:p.az,visible:this.person.root.visible}
    }
   }
   cam.fov=(field?57:55)/this.zoom
  }
  cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
 }
 cast(layer,from,dir,max=100){
  this.ray.set(from,dir);this.ray.far=max
  if(layer!==this.factory.scene)return this.ray.intersectObjects(layer.children.filter(i=>i.visible&&!i.userData.person),true).find(h=>h.object.visible&&!h.object.material.transparent)
  
  if(!this.staticParts){
   this.staticParts=[];this.movable=[]
   const matrix=new T.Matrix4()
   for(const group of layer.children){
    if(group.userData.accessory){this.movable.push(group);continue}
    if(group.userData.person||group.userData.sky||group.userData.backdrop)continue
    if(!group.isGroup||group===this.factory.box||!group.children.some(v=>v.isInstancedMesh)||group.name.includes('周转')){this.movable.push(group);continue}
    group.traverse(o=>{
     if(!o.isInstancedMesh||o.material.transparent)return
     const proxy=new T.Mesh(o.geometry,o.material);proxy.matrixAutoUpdate=false
     if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
     for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix)
      const box=o.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(o.matrixWorld))
      this.staticParts.push({box,o,i,proxy})
     }
    })
   }
  }
  const hits=this.ray.intersectObjects(this.movable.filter(x=>x.visible),true)
  const point=vec(),d=from.clone().addScaledVector(dir,max)
  const lx=Math.min(d.x,from.x),Lx=Math.max(d.x,from.x),lz=Math.min(d.z,from.z),Lz=Math.max(d.z,from.z)
  for(const {box,o,i,proxy} of this.staticParts){
   if(box.max.x<lx||box.min.x>Lx||box.max.z<lz||box.min.z>Lz||!this.ray.ray.intersectBox(box,point))continue
   o.getMatrixAt(i,proxy.matrixWorld);proxy.matrixWorld.premultiply(o.matrixWorld)
   const n=hits.length;proxy.raycast(this.ray,hits)
   for(let j=n;j<hits.length;j++){hits[j].object=o;hits[j].instanceId=i}
  }
  return hits.filter(h=>h.object.visible&&h.object.parent.visible&&(!h.object.material.transparent||h.object.material.opacity>=.8)).sort((a,b)=>a.distance-b.distance)[0]
 }
 screenAt(px,py){
  const dir=vec(px/this.canvas.clientWidth*2-1,1-py/this.canvas.clientHeight*2,.2).unproject(this.cam).sub(this.cam.position).normalize()
  const h=this.cast(this.seat.scene,this.cam.position,dir)
  return h?.object.userData.labels?.[h.instanceId]?.startsWith('监控席位')||false
 }
 seatPoint(){
  
  for(const pos of this.seat.anchors){
   const ndc=pos.clone().project(this.cam)
   const x=(ndc.x+1)*this.canvas.clientWidth/2,y=(1-ndc.y)*this.canvas.clientHeight/2
   if(ndc.z<0||ndc.z>1||x<112||x>this.canvas.clientWidth-112||y<136||y>this.canvas.clientHeight-160)continue
   if(this.screenAt(x,y))return {x,y}
  }
  return null
 }
 hit(px,py,area=null){
  if(this.mode==='menu')return
  if(this.alarm)return this.on('report')
  const x=px/this.canvas.clientWidth*2-1,y=1-py/this.canvas.clientHeight*2
  const dir=vec(x,y,.2).unproject(this.cam).sub(this.cam.position).normalize()
  if(this.mode==='room'){
   if(this.screenAt(px,py))this.on('seat')
   else this.on('miss','点击桌面显示屏或「进入监控席位」。')
   return
  }
  if(this.motion.jump)return this.on('miss','请在落地后标记。')
  if(this.person.root.visible){
   this.ray.set(this.cam.position,dir);this.ray.far=4
   if(this.ray.intersectObject(this.person.root,true).some(h=>!h.object.material.transparent))return this.on('miss','请选取场景实物，或按 V 切换到第一人称。')
  }
  const result=this.cast(this.factory.scene,this.cam.position,dir)
  if(!result||result.distance>26)return this.on('miss','请选取泵区内可见的物件。')
  const path=result.point.clone().sub(this.eye)
  const label=h=>h.object.userData.labels?.[h.instanceId]||h.object.userData.label||'现场构件'
  if(!this.first){
   const blocked=this.cast(this.factory.scene,this.eye,path.clone().normalize(),path.length()-.032)
   if(blocked&&blocked.distance+0.07<path.length())return this.on('miss','人物视线被遮挡，请移动或切到第一人称再试。')
  }
  const name=label(result),id=name.split(' ')[0],info=instruments[id]
  const reading=info?id+' · '+info[2]+'  '+fmt(this.row,info[0])+' '+info[1]+'   /   '+this.row.clock:''
  this.walk.stop()
  this.on('mark',{name,reading,area,sample:this.past?'08:42':this.state.time,point:result.point.toArray().map(v=>+v.toFixed(3)),u:(x+1)/2,v:(1-y)/2,pose:this.pose(),shot:this.snap()})
 }
 pose(){
  return {...this.player,az:this.view.az,el:this.view.el,first:this.first,zoom:this.zoom,shoulder:this.shoulder}
 }
 restore(p){
  if(!p)return
  this.player={...p}
  if(p.track&&routes[p.track]){
   const q=pointAt(routes[p.track],p.u)
   Object.assign(this.player,{x:q.x,y:q.y,z:q.z})
  }
  this.view.align(this.player)
  this.first=p.first;this.shoulder=p.shoulder;this.zoom=this.zoomTarget=p.zoom;this.refresh=true
 }
 async takeFeed(which){
  if(which===this.state.offlineCamera)return null
  const img=this.video.buffers[which]||await this.video.grab(which,this.row,true)
  return img.toDataURL('image/jpeg',.84)
 }
 snap(){
   const tmp=document.createElement('canvas');tmp.width=760;tmp.height=Math.min(1160,Math.round(tmp.width/this.cam.aspect))
   tmp.getContext('2d').drawImage(this.canvas,0,0,tmp.width,tmp.height)
   return tmp.toDataURL('image/jpeg',.78)
 }
 drawFrame(ms){
   this.frameId=requestAnimationFrame(this.drawFrame)
   const dt=Math.min(.132,Math.max(0,(ms-this.last)/1000));this.last=ms
   if(document.hidden||this.paused&&!this.refresh)return
   const tick=Math.floor(Date.now()/1000)
   const change=tick!==this.tick
   if(change)this.measure()
   if(this.mode!=='menu'&&!this.past){
    if(change||this.mode==='field'&&ms-(this.weatherTime||0)>230){
     this.weatherTime=ms;this.factory.meters.update(this.row,ms/1000)
     if(!this.seated)this.refresh=true
    }
    for(const o of this.factory.beacons)o.visible=o.userData.active&&(ms%1300)<760
   }
   if(this.animateParts?.(ms)&&this.mode==='field')this.refresh=true
   if(this.mode==='room'){
    const live=this.video.update(ms,this.row,this.seated)
    if(!this.seated&&live)this.refresh=true
    if(change){this.on('sample',this.row);this.refresh=true}
   }
   if(this.seated&&!this.refresh)return
   const moving=this.enabled&&(this.keys.size||this.joyX||this.joyY||this.drag)
   if(!this.refresh&&!moving&&Math.abs(this.zoom-this.zoomTarget)<.001&&!this.alarm&&(this.first||this.mode==='menu'||ms-(this.active||0)>850))return
   if(moving||this.refresh)this.active=ms
   this.refresh=false;this.zoom=damp(this.zoom,this.zoomTarget,16,dt)
   this.move(dt,ms/1000)
   const layer=this.mode==='room'?this.seat.scene:this.factory.scene

   if(!this.frames)this.timing.draw=performance.now()
   const r=this.r
   if(this.quality==='high'&&!this.seated){
    this.effect.uniforms.coef.value.set(1/this.cam.projectionMatrix.elements[0],1/this.cam.projectionMatrix.elements[5])
    r.setRenderTarget(this.fb);r.render(layer,this.cam)
    r.setRenderTarget(null);r.render(this.postScene,this.postCam)
   }else r.render(layer,this.cam)
   if(!this.frames){this.timing.ready=performance.now();this.canvas.dataset.cost=JSON.stringify(this.timing)}
   this.frames++
   this.canvas.dataset.frames=String(this.frames)
   this.on('frame')
 }
}


