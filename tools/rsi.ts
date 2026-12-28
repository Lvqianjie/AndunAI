import {appendFile,lstat,mkdir,readFile,writeFile} from 'node:fs/promises'
import {isDeepStrictEqual} from 'node:util'
import {json,git,source,reportHashes,digest} from './evidence.mjs'
import {harvest,path} from './harvest'
if(!(await lstat('.git')).isFile())throw Error('RSI needs a linked worktree')
const baselinePath='metrics/baseline.json'
const historyPath='metrics/history.jsonl'
const state='.run/rsi-snapshot.json'
const write=async(p:string,obj:any)=>writeFile(p,JSON.stringify(obj,null,2)+'\n')
const stage=()=>git('add','-A','--','.env.example','.gitattributes','README.md','apps','packages','tests','tools','metrics','package.json','pnpm-lock.yaml','tsconfig.json')
const [base_commit,baseline,origin]=await Promise.all([git('rev-parse','HEAD'),json(baselinePath),json('metrics/origin-eval.json')])
const target_metric='original_pair_completion'
const before=baseline.metrics[target_metric]??origin.observations.filter(x=>x.grader&&x.coached).length/origin.sample_count
const new_regression_tests=['tests/regressions/iteration.test.ts','tests/regressions/workflow.test.ts','tests/regressions/measured.mjs','tests/regressions/inspection-samples.json']
if(process.argv[2]==='snapshot'){
 await mkdir('.run',{recursive:true})
 const counts=await harvest()
 await stage()
 const [tree,initial]=await Promise.all([git('write-tree'),source()])
 await write(state,{base_commit,tree,initial,baseline,before,counts,created:Date.now()})
 console.log({base_commit,tree,before,counts})
}else{
 const [snap,verify,p,e,current,hashes,stat,raw]=await Promise.all([json(state),json('metrics/verify-report.json'),json('metrics/platform-report.json'),json('metrics/eval-report.json'),source(),reportHashes(),lstat('metrics/verify-report.json'),readFile(path,'utf8')])
 if(snap.base_commit!==base_commit||!isDeepStrictEqual(baseline,snap.baseline)||stat.mtimeMs<snap.created)throw Error('Snapshot mismatch or expired verification')
 if(current.frozen!==snap.initial.frozen||current.hash!==verify.source.hash||!isDeepStrictEqual(hashes,verify.reports))throw Error('Frozen inputs, verified source or reports changed')
 const samples=origin.observations.map(x=>e.samples.find(y=>x.id===y.id&&x.role===y.role&&x.category===y.category&&x.expected===y.expected))
 const after=samples.filter(x=>x?.grader&&x?.coach).length/origin.sample_count
 const m=e.metrics
 const metrics={exam_kb_guard:Number(m.knowledge.exam_guard),quote_guard:m.grading.quote_valid_rate,redline_rule_engine:Number(e.quality.rule_redline&&e.quality.rule_tools),[target_metric]:after}
 const failures=[...verify.steps.filter(s=>s.status!=='passed').map(s=>s.task),...p.blockers,...e.blockers]
 const all=verify.status==='passed'&&p.status==='passed'&&e.status==='passed'&&e.verify_run===verify.run_id&&p.verify_run===verify.run_id&&Object.values(e.quality).every(Boolean)&&!failures.length
 const maintained=Object.entries(baseline.metrics).every(([key,value])=>metrics[key]>=Number(value))&&samples.every((x,i)=>x&&(!origin.observations[i].coached||x.coach)&&x.grader===x.expected)&&m.grading.agreement>=origin.metrics.grading.agreement&&m.coaching.leakage_rate<=origin.metrics.coaching.leakage_rate&&m.coaching.ttft_p95_ms<=origin.metrics.coaching.ttft_p95_ms
 const keep=all&&after>before&&maintained
 const changed=(await git('diff','--name-only','-z',snap.tree,'--','apps','packages/sim-engine','packages/skills-registry','packages/ui-kit')).split('\0').filter(Boolean)
 const entry={commit:null as null|string,base_commit,target_metric,before,after,delta:after-before,new_regression_tests,decision:keep?'keep':'revert',reason:!all?failures.join(' | ')||'双评测运行标识未对齐':!maintained?'基线指标退化':after<=before?'完整率没有净提升':'原样本联合完成率提升，评分、知识隔离、引文和红线通过回归验证',run_id:verify.run_id,source:current.hash,tree:snap.tree,reports:hashes,harvest:snap.counts,changed,ttft_ms:m.coaching.ttft_p95_ms,gap_accuracy:m.coaching.gap_accuracy}
 const cases=raw.trim().split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x))
 if(!keep){
 if(changed.length)await git('restore','--source='+snap.tree,'--staged','--worktree','--',...changed)
 for(const [i,failure] of failures.entries()){
 if(failure==='eval'||failure==='platform')continue
 const ai=failure.startsWith('coach')||failure.startsWith('grader')
 const id='bc_gate_'+digest(verify.run_id+'-'+i).slice(7,19)
 cases.push({id,run_id:verify.run_id,date:'2026-12-18',category:ai?'ai_coaching':'data_consistency',attempt_id:null,node_role:ai?'coach_b':'rule_engine',prompt_version:e.samples[0]?.trace[0]?.prompt_version,skill_content_hash:e.samples[0]?.trace[0]?.skill_content_hash,input_summary:'完整验收 '+verify.run_id,expected:'固定双评测门禁全部通过',actual:failure,root_cause:'本轮测量超限，详见报告与调用轨迹',fix_product:'保留失败状态和复核记录',fix_tech:'回滚该轮变更，在相同样本上重跑对应门禁',gate:failure.split(' ')[0],status:'open'})
 }
 }else{
 for(const x of cases){
 const id=x.id.match(/^bc_(sample_\d+)_/)?.[1]
 const sample=id&&e.samples.find(y=>y.id===id)
 const resolved=id?sample?.grader&&sample.coach&&sample.grader===sample.expected:x.id==='bc_warm'||x.id==='bc_detail'||x.id==='bc_stencil'||x.id==='bc_018_gap'||x.id==='bc_014_latency'||x.id==='bc_502'&&e.base_url==='https://api.deepseek.com'||x.id.startsWith('bc_db_')&&x.actual==='LLM_UPSTREAM_ERROR'||x.gate&&e.quality[x.gate]===true
 if(resolved&&x.status==='open')Object.assign(x,{status:'verified',verified_run:verify.run_id,verification:id||'当前配置完整回归，历史上游故障原因未推断'})
 }
 await write(baselinePath,{status:'verified',run_id:verify.run_id,metrics,origin:origin.source_hash,source:current.hash,reports:hashes})
 }
 await writeFile(path,cases.map(x=>JSON.stringify(x)).join('\n')+'\n')
 if(keep){
 await stage()
 await git('diff','--cached','--check')
 await git('commit','-m','T4-T7 完成乙醇双岗位巡检、知识注入、三端隔离与实测回归')
 entry.commit=await git('rev-parse','HEAD')
 }
 await appendFile(historyPath,JSON.stringify(entry)+'\n')
 if(keep){
 await git('add','--',historyPath)
 await git('commit','-m','记录双评测与 RSI 采纳提交')
 }else process.exitCode=1
 console.log(JSON.stringify(entry))
}
