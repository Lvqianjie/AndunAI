import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import limit from 'p-limit'
const run=promisify(execFile)
export const git=async(...args)=>(await run('git',args,{encoding:'utf8',maxBuffer:16000000,windowsHide:true})).stdout.trimEnd()
export const json=async p=>JSON.parse(await readFile(p,'utf8'))
export const digest=data=>'sha256:'+createHash('sha256').update(data).digest('hex')
export const reports=['metrics/platform-report.json','metrics/eval-report.json','metrics/browser-report.json']
export const reportHashes=async()=>Object.fromEntries(await Promise.all(reports.map(async p=>[p,digest(await readFile(p))])))
export const source=async()=>{
 const files=(await git('ls-files','-z','--cached','--others','--exclude-standard')).split('\0').filter(p=>p&&(!p.startsWith('metrics/')||p==='metrics/origin-eval.json')&&p!=='packages/eval-suite/bad_cases.jsonl')
 const gate=limit(8)
 const items=await Promise.all([...new Set(files)].sort().map(p=>gate(async()=>[p,digest(await readFile(p))])))
 const allowed=/^(?:apps\/|packages\/(?:sim-engine|skills-registry|ui-kit)\/)/
 return {hash:digest(JSON.stringify(items)),frozen:digest(JSON.stringify(items.filter(([p])=>!allowed.test(p))))}
}
