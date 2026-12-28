const path=require('node:path'),fs=require('node:fs')
const local=path.join(process.env.USERPROFILE||process.env.HOME||'','.cache','codex-runtimes','codex-primary-runtime','dependencies','node','node_modules','playwright')
const {chromium}=require(fs.existsSync(local)?local:'playwright')
// 仅对 8212 的内存测试服务执行，测试数据随服务退出清除。
const out=process.env.CAPTURE_DIR
if(out)fs.mkdirSync(out,{recursive:true})
const assert=require('node:assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--no-first-run']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(50000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);if(errors.length<3)console.log(e.stack)})
 p.on('console',m=>{if(m.type()==='error')console.log(m.type(),m.text().slice(0,260))})
 const wait=ms=>p.waitForTimeout(ms)
 const goto=async(port=8212)=>{await p.goto('http://127.0.0.1:'+port);await p.waitForSelector('#boot',{state:'detached',timeout:30000});await wait(400)}
 const cap=async name=>{await wait(650);if(out)await p.screenshot({path:path.join(out,name+'.jpg'),quality:92})}
 const act=async(a,v=null)=>{const d=p.locator('[data-a="'+a+'"]'+(v!=null?'[data-v="'+v+'"]':'')).last();await d.click();await wait(190)}
 const click=async(x,y)=>{await p.mouse.click(x,y);await wait(220)}
 const step=async(n,t)=>{if(!await p.locator('#answer').count())await act('response');if(n!==null)await p.locator('.option').nth(n).click();if(t)await p.fill('#answer',t);await act('commit');await wait(200)}

 await p.route('**/src/main.js',async route=>{
  const response=await route.fetch()
  await route.fulfill({response,body:(await response.text())+'\n window.qa={get site(){return site},act,fieldUI,get work(){return work},get screen(){return screen},dcsUI} '})
 })
 await goto()
 const status=await p.evaluate(()=>fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:'{"op":"health"}'}).then(r=>r.json()))
 assert(status.preview&&status.version==='1.1')
 await cap('01_总览')
 await act('choose','field');await act('start');await cap('02_安全员')
 await act('guide');await cap('03_路线图');await act('walk','T-101')
 await wait(780);await p.keyboard.press('x');await wait(300)
 assert(await p.evaluate(()=>qa.site.player.x< -8.54&&!qa.site.walk.dest))
 // 对真实批量几何做三线射线抽检，测试脚下连续且上方无穿入物。
 const clearance=await p.evaluate(async()=>{
  const {routes,pointAt}=await import('/src/access.js')
  const {Vector3}=await import('three'),site=qa.site
  let count=0
  for(const r of Object.values(routes))for(let u=0;u<r.total;u+=.12)for(const edge of [-.22,0,.22]){
   const q=pointAt(r,u),from=new Vector3(q.x+edge*Math.cos(q.yaw),q.y+.25,q.z-edge*Math.sin(q.yaw))
   if(site.cast(site.factory.scene,from,new Vector3(0,1,0),1.61))throw Error(r.name+' 上方遮挡 '+u)
   if(!site.cast(site.factory.scene,from,new Vector3(0,-1,0),.52))throw Error(r.name+' 下方缺口 '+u)
   count++
  }
  return count
 })
 console.log('抽检三维行走面',clearance)
 // 用同一行走积分器加速不截图的中间时段，保存各关键位置的真实 WebGL 画面。
 for(const [id,filename] of [['T-101','05_罐顶平台'],['T-102','06_二号罐'],['rack','07_管廊'],['meter','08_总管'],['B','09_B泵'],['A','10_A泵']]){
  await act('guide');await act('walk',id)
  if(id==='T-101'){
   await p.evaluate(()=>{const s=qa.site;for(let i=0;i<2800&&s.player.y<5;i++)s.walk.move(s.player,.04,0,0,false);s.walk.stop();s.refresh=true})
   await wait(1000);await cap('04_盘梯')
   await act('guide');await act('walk',id)
  }
  const at=await p.evaluate(async id=>{
   const s=qa.site,{stations}=await import('/src/access.js')
   let n=0
   while(s.walk.dest&&n++<5000)s.walk.move(s.player,.05,0,0,false)
   s.first=id!=='rack';s.refresh=true;qa.fieldUI()
   return Math.hypot(s.player.x-stations[id].x,s.player.z-stations[id].z,s.player.y-stations[id].y)
  },id)
  assert(at<.015,id)
  await wait(500);await cap(filename)
  if(id!=='rack'){
   await act('meter');await wait(1150)
   const tag=await p.evaluate(()=>qa.site.lastFocus)
   console.log('就近读表',id,tag)
   if(id==='A'||id==='B')assert.equal(tag,'PI-101'+id)
   if(id[0]==='T')assert.equal(tag,'L'+id)
   if(id==='meter')assert(/FT|PT/.test(tag))
   await cap(filename+'_表计')
  }
 }
 const before=await p.evaluate(()=>qa.site.row.tick)
 await p.waitForFunction(t=>qa.site.row.tick>t,before)
 await p.keyboard.press('f');await p.fill('#marknote','核对在运泵的出口表压与取证时间。')
 await cap('11_读数取证');await act('addmark')
 assert((await p.evaluate(()=>qa.work.marks.at(-1).reading)).includes('PI-101A'))
 await act('leave');await act('home')
 await act('choose','desk');await act('start')
 await p.waitForFunction(()=>qa.site.video.round>=4);await cap('12_中控室')
 const old=await p.evaluate(()=>qa.site.video.buffers[1].stamp)
 await p.waitForFunction(t=>qa.site.video.buffers[1].stamp!==t,old)
 await act('seat');await cap('13_监控席位')
 const sync=async()=>p.evaluate(async()=>{
  const {fmt}=await import('/src/signals.js'),r=qa.site.row
  return [...document.querySelectorAll('[data-read]')].every(e=>e.textContent===(e.dataset.read==='clock'?r.clock:fmt(r,e.dataset.read)))&&qa.site.factory.meters.list.every(m=>m.last===r[m.key])
 })
 assert(await sync());await wait(1200);assert(await sync())
 await act('panel','trend');await cap('14_趋势')
 await act('panel','cctv')
 for(let i=1;i<=8;i++){
   if(i>1)await act('feed',i)
   await p.waitForSelector('#livefeed[data-channel="'+i+'"][data-stamp]')
   const occlusion=await p.evaluate(i=>{
    const s=qa.site,cam=s.video.cams[i-1]
    cam.updateMatrixWorld()
    for(let x=-.84;x<.9;x+=.2)for(let y=-.85;y<.95;y+=.2){
     const dir=cam.position.clone().set(x,y,.05).unproject(cam).sub(cam.position).normalize()
     const obj=s.cast(s.factory.scene,cam.position,dir,1.85)
     if(obj)return obj.object.userData.labels?.[obj.instanceId]||obj.object.name
    }
   },i)
   assert(!occlusion,'V'+i+' 近场遮挡 '+occlusion)
   const time=await p.locator('#livefeed').getAttribute('data-stamp')
   await p.waitForFunction(t=>document.querySelector('#livefeed').dataset.stamp!==t,time)
   await cap('15_V'+i)
   if(i===8){
    await act('videoMark')
    const evidence=await p.evaluate(()=>qa.work.marks.at(-1))
    assert(evidence.shot.length>4000&&evidence.name==='V8 监控')
   }
 }
 await act('room');assert(await p.locator('[data-a=seat]').last().isVisible())
 assert.deepEqual(errors,[]);console.log('PASS 立体巡检、动态读表、席位同步、固定视频及引用')
 }finally{await b.close()}})().catch(e=>{console.log(e);process.exit(1)})

