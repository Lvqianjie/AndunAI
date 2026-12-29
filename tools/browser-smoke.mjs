import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
const origin=process.env.BROWSER_ORIGIN||'http://127.0.0.1:5188'
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'/usr/bin/google-chrome'),args:['--enable-gpu','--enable-webgl','--ignore-gpu-blocklist','--disable-frame-rate-limit','--disable-gpu-vsync']})
const faults=[]
const opened=[]
const checks={field_scene_rendered:false,original_asset_loaded:false,evidence_saved:false,first_third_person_switch:false,follow_switch:false,exam_has_coach:null,exam_has_training_hint:null,service_worker:false,teacher_review_view:false,admin_model_view:false,web_tti_ms:null,field_scene_first_frame_ms:null}
const login=async role=>{
 const page=await browser.newPage({viewport:{width:1440,height:960}})
 opened.push(page)
 page.on('pageerror',e=>faults.push({role,type:'pageerror',message:e.message}))
 const navigationStarted=Date.now()
 await page.goto(origin+'/'+role+'.html',{waitUntil:'domcontentloaded'})
 await page.getByLabel('账号').fill(role==='student'?process.env.BROWSER_STUDENT_ACCOUNT||role:role)
 await page.getByLabel('密码').fill(role==='student'?process.env.BROWSER_STUDENT_PASSWORD||process.env.SEED_PASSWORD||'Andun!2026':process.env.SEED_PASSWORD||'Andun!2026')
 await page.getByRole('button',{name:'登录'}).click()
 await page.waitForFunction(()=>!!sessionStorage.getItem('andun'),null,{timeout:10000})
 await page.getByRole('heading',{name:{student:'我的任务',teacher:'任务发布',admin:'账号与班级'}[role]}).waitFor()
 page.interactiveMs=Date.now()-navigationStarted
 return page
}
try{
 await mkdir('.run',{recursive:true})
 await writeFile('metrics/browser-report.json',JSON.stringify({version:'browser-smoke-v1.2',date:new Date().toISOString().slice(0,10),status:'running'},null,2)+'\n')
 const student=await login('student')
 await student.getByRole('heading',{name:'我的任务'}).waitFor()
 const training=student.locator('.task').filter({has:student.getByRole('heading',{name:'泵区巡检与复判',exact:true})})
 const sceneStarted=Date.now()
 await training.locator('.pair > div').nth(0).getByRole('button',{name:/开始任务|继续作答|再练一次/}).click()
 await student.waitForURL(/\/student\/workstation\/safety\//,{waitUntil:'domcontentloaded'})
 await student.waitForFunction(()=>document.querySelector('canvas.world')?.dataset.ready==='true',null,{timeout:20000})
 const sceneFirstFrameMs=Date.now()-sceneStarted
 checks.field_scene_first_frame_ms=sceneFirstFrameMs
 checks.field_scene_rendered=true
 checks.phase_timing=await student.locator('canvas.world').evaluate(c=>JSON.parse(c.dataset.cost))
 await student.screenshot({path:'.run/student-scene.png',fullPage:true})
 await student.keyboard.press('Escape')
 await student.getByRole('button',{name:'查看 V1.1 原始模型'}).click()
 const original=student.getByLabel('乙醇外输泵区 V1.1 原始三维模型')
 await original.waitFor()
 await student.waitForFunction(()=>document.querySelector('canvas[aria-label="乙醇外输泵区 V1.1 原始三维模型"]')?.dataset.loaded==='true',null,{timeout:20000})
 checks.original_asset_loaded=true
 await student.screenshot({path:'.run/packed-plant.png'})
 checks.asset_models=['plant']
 for(const [key,label] of [['control','中控室'],['inspector','安全员']]){
 await student.getByRole('dialog').getByRole('button',{name:label,exact:true}).click()
 await student.waitForFunction(k=>document.querySelector('.assetViewCanvas canvas')?.dataset.asset===k,key,{timeout:20000})
 checks.asset_models.push(key)
 await student.screenshot({path:'.run/packed-'+key+'.png'})
 }
 await student.getByRole('button',{name:'关闭',exact:true}).click()
 await student.getByRole('button',{name:/人称 V/}).click()
 checks.first_third_person_switch=true
 await student.getByRole('button',{name:/跟随.* C/}).click()
 checks.follow_switch=true
 await student.keyboard.press('Escape')
 await student.keyboard.press('m')
 await student.locator('.fullmap aside button').filter({hasText:'PI-101A'}).click()
 await student.locator('.near').waitFor()
 await student.keyboard.press('q')
 await student.getByLabel('观察记录').fill('PI-101A 指针位置需要与远传压力和运行趋势交叉核对。')
 const evidenceBefore=Number((await student.getByText(/已存 \d+ 条/).innerText()).match(/\d+/)?.[0]??0)
 await student.getByRole('button',{name:'保存证据'}).click()
 await student.waitForFunction(n=>[...document.querySelectorAll('.tag')].some(x=>x.textContent?.trim()===`已存 ${n+1} 条`),evidenceBefore,{timeout:10000})
 checks.evidence_saved=true
 const exam=student.locator('.task').filter({has:student.getByRole('heading',{name:'乙醇外输岗位考核',exact:true})})
 await student.keyboard.press('Escape')
 await student.getByRole('button',{name:'保存退出'}).click()
 await exam.waitFor({state:'visible'})
 const warm=Date.now()
 await training.locator('.pair > div').first().getByRole('button',{name:'继续作答'}).click()
 const world=student.locator('canvas.world[data-ready=true]')
 await student.waitForFunction(()=>document.querySelector('canvas.world')?.dataset.ready==='true',null,{timeout:15000})
 checks.warm_scene_ms=Date.now()-warm
 checks.gpu=await world.evaluate(c=>{const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'})
 if(!process.env.QUICK_PREVIEW){
 await student.keyboard.press('w')
 await student.keyboard.down('w')
 await student.keyboard.press('Space')
 const fps=await world.evaluate(async c=>{
 let lost=false
 c.addEventListener('webglcontextlost',()=>{lost=true})
 const n=Number(c.dataset.frames),t=performance.now()
 await new Promise(resolve=>setTimeout(resolve,60000))
 const ms=performance.now()-t,frames=Number(c.dataset.frames)-n
 return {measurement:'WebGL presented render loop with uncapped browser frame scheduling, no vsync',fps:Math.round(frames*1e5/ms)/100,frames,ms,lost}
 })
 await student.keyboard.up('w')
 checks.motion=fps
 console.log('motion',fps)
 }
 await student.keyboard.press('Escape')
 await student.getByRole('button',{name:'保存退出'}).click()
 await training.waitFor()
 await training.locator('.pair > div').nth(1).getByRole('button',{name:/开始任务|继续作答/}).click()
 await student.locator('.process').waitFor()
 const deskTime=Date.now()
 await student.getByRole('button',{name:'进入监控席位',exact:true}).click()
 await student.locator('.watching .meter').first().waitFor()
 await student.waitForSelector('#livefeed[data-presented="1"]',{timeout:8000})
 checks.monitor_tti_ms=Date.now()-deskTime
 await student.screenshot({path:'.run/control-seat.png'})
 checks.cameras=[]
 for(const i of [1,2,3,4,5,6,7,8]){
 await student.locator('.switches button').nth(i-1).click()
 await student.locator('#livefeed[data-presented="'+i+'"]').waitFor({timeout:5500})
 checks.cameras.push(i)
 }
 await student.getByRole('button',{name:'退出监控'}).click()
 await student.keyboard.press('Escape')
 await student.getByRole('button',{name:'保存退出'}).click()
 await exam.waitFor({state:'visible'})
 const examRole=await exam.locator('.pair > div').evaluateAll(elements=>elements.findIndex(element=>!!element.querySelector('button:not(.secondary)')))
 if(examRole<0)throw Error('No unsubmitted exam role available in seeded test data')
 await exam.locator('.pair > div').nth(examRole).getByRole('button',{name:/开始任务|继续作答/}).click()
 await student.waitForURL(/\/student\/workstation\/(safety|operator)\//,{waitUntil:'domcontentloaded'})
 await student.locator('.station').waitFor()
 await student.keyboard.press('q')
 await student.getByLabel('观察记录').waitFor()
 checks.exam_asset_access=await student.getByRole('button',{name:'查看 V1.1 原始模型'}).count()>0
 await student.keyboard.press('Escape')
 await student.keyboard.press('Enter')
 checks.exam_has_coach=await student.getByText(/助教|发起追问|AI 追问/).count()>0
 checks.exam_has_training_hint=await student.locator('.warm').count()>0||await student.getByText('可记录当前观察').count()>0
 const teacher=await login('teacher')
 await teacher.getByRole('heading',{name:'任务发布'}).waitFor()
 await teacher.getByRole('button',{name:'复核与回放'}).click()
 await teacher.getByRole('heading',{name:'教师复核'}).waitFor()
 checks.teacher_review_view=true
 checks.teacher_tti_ms=teacher.interactiveMs
 const admin=await login('admin')
 await admin.getByRole('heading',{name:'账号与班级'}).waitFor()
 await admin.getByRole('button',{name:'工作流与评测'}).click()
 await admin.getByRole('heading',{name:'AI 工作流配置'}).waitFor()
 checks.admin_model_view=true
 await student.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:10000})
 const serviceWorker=await student.evaluate(async()=>!!(await navigator.serviceWorker.ready).active&&!!navigator.serviceWorker.controller)
 checks.service_worker=!!serviceWorker
 const ttiMs=Math.max(...opened.map(p=>p.interactiveMs??0))
 checks.web_tti_ms=ttiMs
 const report={version:'browser-smoke-v1.2',date:new Date().toISOString().slice(0,10),status:faults.length||!checks.service_worker||!checks.original_asset_loaded||checks.exam_has_coach||checks.exam_has_training_hint||sceneFirstFrameMs>2500||ttiMs>1200?'failed':'passed',roles:{student:'passed',teacher:'passed',admin:'passed'},checks,faults}
 await writeFile('metrics/browser-report.json',JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(report))
 if(report.status!=='passed'||!checks.original_asset_loaded||checks.exam_has_coach||checks.exam_has_training_hint)process.exitCode=1
}catch(error){
 const report={version:'browser-smoke-v1.2',date:new Date().toISOString().slice(0,10),status:'failed',roles:{student:'incomplete',teacher:'incomplete',admin:'incomplete'},checks,faults:[...faults,{role:'workflow',type:'error',message:String(error).slice(0,240)}]}
 await writeFile('metrics/browser-report.json',JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(report))
 process.exitCode=1
}finally{
 await Promise.all(opened.map(p=>p.close().catch(()=>{})))
 await browser.close()
}
