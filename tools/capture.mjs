import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {ethanol,winter,compileCase,getSignalsAt} from '../packages/sim-engine/src/index.ts'
const folder='packages/skills-registry/kb/visual-examples/rendered/'
await mkdir(folder,{recursive:true})
const server=await createServer({configFile:resolve('apps/web/vite.config.ts'),server:{port:0,host:'127.0.0.1',open:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'/usr/bin/google-chrome'),args:['--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']})
const cases=[
 ['normal',false,0,-1.586,2.393,2.629,1.9,3.6],
 ['high',false,135,-1.586,2.393,2.629,1.9,3.6],
 ['shared',false,57,-1.39,2.15,2.44,2.3,2.05],
 ['wrapped',false,57,.69,.6,2.93,2.08,3.45],
 ['seal',false,57,-1.935,1.39,2.46,2,1.7],
 ['frost',true,57,4.56,.96,2.18,3.25,1.58],
 ['branch',true,57,3.52,2.94,-.72,3.1,1.45],
 ['lock-on',false,82],['lock-off',true,82]
]
try{
 const page=await browser.newPage({viewport:{width:1040,height:700}})
 page.on('pageerror',e=>console.error(e.message))
 await page.goto(server.resolvedUrls.local[0]+'student.html')
 const shots=[]
 for(const [name,variant,time,x,y,z,d,zoom] of cases){
 const c=compileCase(ethanol,variant?winter:{})
 const data={mode:'train',role:x===undefined?'operator':'safety',signal:getSignalsAt(c,0,time),history:Array.from({length:Math.min(30,time+1)},(_,j)=>getSignalsAt(c,0,Math.max(0,time-29)+j)),materials:['wrapped','shared','open','missing','poly','purge','frost','leak'].map(k=>Number(c.flags[k])),operations:[],limits:c.limits}
 const pose=data.role==='operator'?null:{x,z:z+d,y:0,az:0,el:Math.atan2(y-1.61,d),zoom,first:true,shoulder:1}
 await page.evaluate(async({data,pose})=>{
 const {mount}=await import('/src/scene.ts')
 const {preload}=await import('/src/plant/parts.js')
 await preload()
 window.scene?.dispose();window.scene=undefined
 document.body.replaceChildren()
 if(pose){
 const canvas=document.createElement('canvas')
 canvas.className='view'
 canvas.width=960;canvas.height=540
 document.body.append(canvas)
 const site=window.scene=mount(canvas,'field',data,kind=>{if(kind==='frame')canvas.dataset.ready='true'})
 site.enabled=false;site.restore(pose)
 }else{
 const div=document.createElement('div')
 document.body.append(div)
 const {createRoot,createElement}=await import('/src/capture-deps.ts')
 const {default:View}=await import('/src/viewport.tsx')
 window.ui?.unmount()
 const root=window.ui=createRoot(div)
 root.render(createElement(View,{data,operate:async()=>{}}))
 }
 },{data,pose})
 let target
 if(pose){
 target=page.locator('canvas.view[data-ready=true]')
 await target.waitFor()
 }else{
 await page.getByRole('button',{name:'进入监控席位',exact:true}).click()
 await page.locator('#livefeed[data-presented="1"]').waitFor()
 await page.getByRole('button',{name:/LSLL-101/}).click()
 target=page.locator('.console')
 }
 const bytes=await target.screenshot({type:'jpeg',quality:94})
 await writeFile(folder+name+'.jpg',bytes)
 shots.push({name,src:'data:image/jpeg;base64,'+bytes.toString('base64')})
 console.log(name,time,data.signal.values['PI-101A'].value)
 }
 const proof=await browser.newPage({viewport:{width:960,height:690}})
 await proof.setContent('<body style="margin:0;background:white;display:grid;grid-template-columns:repeat(3,320px)">'+shots.map(x=>'<div>'+x.name+'<img style="width:320px" src="'+x.src+'"></div>').join('')+'</body>')
 await proof.screenshot({path:'.run/proof.jpg',fullPage:true})
}finally{await browser.close();await server.close()}
