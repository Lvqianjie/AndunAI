import {source,reportHashes} from './evidence.mjs'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {execPath} from 'node:process'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
await mkdir('metrics',{recursive:true})
const run=(cmd,args)=>new Promise((resolve,reject)=>{const p=spawn(cmd,args,{stdio:'inherit',shell:process.platform==='win32'&&cmd!==execPath,env:{...process.env,PATH:process.env.PATH}});p.on('error',reject);p.on('exit',code=>code!==0?reject(Error(cmd+' failed '+code)):resolve() )})
const local=process.platform==='win32'?process.env.PNPM_CLI||'pnpm.cmd':'pnpm'
const steps=[]
const initial=await source()
const run_id=randomUUID()
process.env.ANDUN_VERIFY_RUN=run_id
for(const task of ['lint','typecheck','db:migrate','db:seed','test','build','platform','eval']){
 try{await run(local,[task]);steps.push({task,status:'passed'})}
 catch(error){steps.push({task,status:'failed',error:String(error).slice(0,500)})}
}
try{
 await run(execPath,['tests/regressions/measured.mjs'])
 steps.push({task:'measured',status:'passed'})
}catch{steps.push({task:'measured',status:'failed'})}
const [current,reports]=await Promise.all([source(),reportHashes()])
if(initial.hash!==current.hash)steps.push({task:'unchanged_sources',status:'failed'})
const report={run_id,source:current,reports,version:'verify-v2.0',date:new Date().toISOString().slice(0,10),status:steps.every(x=>x.status==='passed')?'passed':'blocked',steps}
await writeFile(resolve('metrics/verify-report.json'),JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
if(report.status!=='passed')process.exitCode=1
