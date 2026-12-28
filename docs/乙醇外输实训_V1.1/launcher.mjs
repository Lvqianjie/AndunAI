import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
const [major,minor]=process.versions.node.split('.').map(Number)
if(major<22||major===22&&minor<13){console.error('请使用 Node.js 22.13 或更高版本。');process.exit(1)}
process.env.PORT='8211'
const url='http://127.0.0.1:8211'
async function check(){
 try{
   const r=await fetch(url+'/api',{method:'POST',body:'{"op":"health"}',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(1500)})
   const service=await r.json()
   return service.app==='ethanol-yard'&&service.version==='1.1'&&service.preview===false
 }catch{return false}
}
if(!await check()){
 await import('./server.mjs')
 let ok=false
 for(let i=0;i<20&&!ok;i++){
   await sleep(160);ok=await check()
 }
 if(!ok){console.error('启动失败，请先检查 8211 端口占用及目录写入权限。');process.exit(1)}
}else console.log('实训服务已运行。',url)
if(process.platform==='win32'&&!process.argv.includes('--no-open')){
 const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'})
 browser.on('error',()=>console.log('请在浏览器中打开',url))
 browser.unref()
}


