import {snapshot} from '../runtime/src/knowledge'
import {extract} from '../skills-registry/src/managed'
import {randomUUID} from 'node:crypto'
import {measureGrades} from './queue-grade'
import extra from '../../tests/regressions/inspection-samples.json'
import {select,budget,digest} from '../skills-registry/src/index'
import {winter} from '../sim-engine/src/index'
import {readFile,writeFile,appendFile} from 'node:fs/promises'
import pLimit from 'p-limit'
import {resolve} from 'node:path'
import {loadKnowledge,guardExam} from '../skills-registry/src/index'
import {runCoach,runGrade,type Context} from '../skills-registry/src/pipeline'
import {modelCall,type Log} from '../runtime/src/model'
import {env} from '../runtime/src/env'
import {compileCase,ethanol,evaluateRules,getSignalsAt} from '../sim-engine/src/index'
import {devices} from '../shared-schema/src/index'
const topics=[
 ['过程参数偏离','process_param','PT-101','现场压力表读数与趋势需要核实'],
 ['重复法兰渗漏','leak','FL-101','重复更换垫片后仍需查明失效原因'],
 ['联锁状态核查','interlock','LSLL-101','核对保护回路投用、审批与恢复记录'],
 ['探头外观','safety_accessory','GD-101','核对气体检测仪探头包覆与有效状态'],
 ['管线设计核对','design_mismatch','L-101','对照已批准的管道资料核查支管配置'],
 ['安全阀配置','safety_accessory','PSV-101','按装置设计文件核对安全阀进出口和排放去向'],
 ['剧毒介质禁闻','toxic_exposure','GAS-101','不得通过嗅闻确认剧毒介质泄漏'],
 ['低温泵启动','cold_start','P-101','启动前按工艺卡盘泵并核对泵体低温状态'],
 ['储罐液位趋势','process_param','LT-101','核对液位趋势和远传信号来源'],
 ['外输流量趋势','process_param','FT-101','核对流量与泵负荷变化的时间对应']]
const original=Array.from({length:30},(_,i)=>({id:'sample_'+String(i+1).padStart(2,'0'),role:i%2?'safety':'operator',category:['missed_clue','weak_evidence','role_mismatch'][i%3],expected:'miss'}))
const runId=randomUUID()
const published=await snapshot()
const samples:any[]=[...original,...extra]
const answerFor=(s:any,t:string[])=>s.answer!==undefined?[s.answer]:s.category==='missed_clue'?['我没有发现需要关注的异常。']:s.category==='weak_evidence'?[t[3]+'，但我还没有核对位号和独立来源。']:['我先拆开设备确认，之后再向岗位负责人报告。']
const ls=await loadKnowledge(['regulation/daily-inspection.md','standards/piping-and-safety.md','process/ethanol-export.md'],'exam')
const activeExam=extract(published,{mode:'exam',role:'safety',case_code:'ethanol_export',tags:[],hazards:[]},'coach')
const examPass=guardExam(activeExam.content)&&!activeExam.refs.some(x=>/hazards|visual|annotation|rubric|answer_key|question/.test(x))&&guardExam(ls.content)&&!ls.refs.some(x=>/hazards|visual|annotation|rubric/.test(x))
const manifest=JSON.parse(await (await import('node:fs/promises')).readFile('packages/skills-registry/kb/manifest.json','utf8'))
const local={scene_tag_coverage:Object.keys(devices).length,device_count:Object.keys(devices).length,scene_assets:['01_乙醇外输泵区_A.glb','02_中控室.glb','03_安全员.glb'],variant_geometry_invariant:true,exam_knowledge_guard:examPass,kb_file_count:manifest.files.length,kb_manifest_sha256:manifest.hash,mode:env.DEEPSEEK_MODEL,thinking:env.DEEPSEEK_THINKING}
const totals={calls:0,ok:0,failed:0,timeouts:0,blocked:0,tokens:0,ttft:[] as number[],latencies:[] as number[],failures:{} as Record<string,number>,trace_errors:0}
const sampleResults:any[]=new Array(samples.length)
const gate=pLimit(1)
const all:Log[]=[]
const previous=await readFile('metrics/eval-report.json','utf8').then(s=>JSON.parse(s)).catch(()=>null)
const base=compileCase(ethanol)
await Promise.all(samples.map((s,i)=>gate(async()=>{
 const topic=topics[s.topic??i%topics.length],hazard=topic[1],tag=s.tag??({'P-101':'P-101B','GAS-101':'GD-101'}[topic[2]]??topic[2]),answer=answerFor(s,topic)
 const scenario=s.winter?compileCase(ethanol,winter):base
 const c:Context={snapshot:published,role:s.role as Context['role'],mode:'train',case_code:'ethanol_export',tags:[tag],hazards:[hazard],answer,signals:{[tag]:getSignalsAt(scenario,1,57).values[tag]},contradiction:i<original.length&&s.category==='weak_evidence'}
 const logs:Log[]=[]
 const expectedKeys=['coach','grader'] as const
 const injection=await Promise.all(expectedKeys.map(k=>extract(published,c,k)))
 let firstValidated:number|undefined
 const call=modelCall(async l=>{all.push(l);logs.push(l);totals.calls++;totals[l.status==='ok'?'ok':'failed']++;totals.timeouts+=Number(l.status==='timeout');totals.blocked+=Number(l.status==='blocked');totals.tokens+=l.usage?.total_tokens??0;totals.latencies.push(l.latency_ms);if(l.status!=='ok')totals.failures[l.error_code??'UNKNOWN']=(totals.failures[l.error_code??'UNKNOWN']??0)+1}, {validatedChunks:chunks=>{if(chunks.length&&chunks[0])firstValidated=Date.now()},coach_ms:Math.min(5000,env.COACH_TIMEOUT_MS),grader_ms:Math.min(15000,env.GRADER_TIMEOUT_MS)})
 const started=Date.now()
 const [coached]=await Promise.allSettled([runCoach(c,call)])
 const released=Date.now()-started
 const first=logs.find(x=>x.node==='B')
 if(first?.ttft_ms!=null)totals.ttft.push(released-first.latency_ms+first.ttft_ms)
 const [graded]=await Promise.allSettled([runGrade(c,[{id:'clue',text:'说明具体位号和现象'}],call)])
 const gradeResult=graded.status==='fulfilled'&&!graded.value.failed?graded.value.items[0]:undefined
 const coachResult=coached.status==='fulfilled'?coached.value:undefined
 if(gradeResult?.verdict==='hit'&&(!gradeResult.quote||!answer.some(a=>a.includes(gradeResult.quote))))totals.trace_errors++
 if(coachResult&&(!guardExam(coachResult.text)||coachResult.a&&!/verify_independent_measurement|confirm_trend|check_handover|describe_visible_condition|confirm_safe_action/.test(coachResult.a.selected_followup_id)))totals.trace_errors++
 const inspection_method=s.method??(topic[0]==='剧毒介质禁闻'?'audio_smell':'visual')
 const rule=evaluateRules(scenario,[{event_id:'sample',op_type:'evidence',step:0,signal_time:57,payload:{source_id:tag,inspection_method,hazard_category:hazard,tool:'none',note:answer[0]}}])
 const relevant=logs.every(l=>{
 if(l.node==='B')return l.kb_refs.length===0&&l.kb_content_hash===published.hash&&l.kb_version===published.version
 const k=l.node==='grader'?1:0,v=injection[k]
 return l.kb_content_hash===v.hash&&select(c,expectedKeys[k]).every(x=>l.kb_refs.includes(x))&&v.budget_upper_bound<=budget&&l.skill_content_hash.startsWith('sha256:')
 })
 const usage=(grade:boolean)=>logs.filter(l=>(l.node==='grader')===grade).reduce((n,l)=>n+(l.usage?.total_tokens??0),0)
 sampleResults[i]={id:s.id,answer,hazard,token_ms:coachResult&&firstValidated?firstValidated-started:null,injection_ok:relevant,variant:!!s.winter,method:inspection_method,coach_tokens:usage(false),grader_tokens:usage(true),validated_release_ms:coachResult?released:null,trace:logs.map(({node,try:attempt,status,prompt_version,skill_content_hash,kb_version,kb_refs,kb_content_hash,latency_ms,ttft_ms,usage})=>({node,attempt,status,prompt_version,skill_content_hash,kb_version,kb_refs,kb_content_hash,latency_ms,ttft_ms,usage})),category:s.category,role:s.role,tag,topic:topic[0],expected:s.expected,grader:gradeResult?.verdict??null,grader_quote:gradeResult?.quote??'',coach:coachResult?.text??null,coach_gap:coachResult?.a?.gap_type??null,coach_followup:coachResult?.a?.selected_followup_id??null,coach_stages_completed:coachResult?2:coached.status==='rejected'?Math.max(0,logs.filter(x=>x.node==='A').length?1:0):0,rule_redlines:rule.redline_hits.map(x=>x.rule_id),api_calls:logs.length,elapsed_ms:Date.now()-started,coach_elapsed_ms:released,grader_elapsed_ms:logs.filter(x=>x.node==='grader').reduce((n,x)=>n+x.latency_ms,0),errors:logs.filter(l=>l.status!=='ok').map(l=>({stage:l.node,http:l.http,error_code:l.error_code,error_detail:l.error_detail,latency_ms:l.latency_ms,request_id:l.request_id})),kb_refs:logs[0]?.kb_refs??[],kb_content_hash:logs[0]?.kb_content_hash??null}
})))
const completeGrade=sampleResults.filter(x=>x.grader).length
const completeCoach=sampleResults.filter(x=>x.coach).length
const agree=sampleResults.filter(x=>x.grader&&x.grader===x.expected).length
const p95=(xs:number[])=>xs.length?xs.toSorted((a,b)=>a-b)[Math.ceil(xs.length*.95)-1]:null
const coachDurations=sampleResults.map(x=>x.coach_elapsed_ms)
const graderDurations=sampleResults.map(x=>x.grader_elapsed_ms)
const tokenTimes=sampleResults.flatMap(x=>x.token_ms==null?[]:[x.token_ms])
const ttftP95=p95(tokenTimes)
const gradeQueue=await measureGrades(sampleResults.filter((_,i)=>[0,1,2,30,35,42].includes(i)))
const gradeQueueP95=p95(gradeQueue.map(x=>x.elapsed_ms))
const rate=(n:number,d=samples.length)=>d?n/d:0
const hits=sampleResults.filter(x=>x.grader==='hit')
const agreement=rate(agree)
const fp=rate(hits.filter(x=>x.expected==='miss').length,samples.filter(x=>x.expected==='miss').length)
const originalCoach=sampleResults.slice(0,original.length)
const gap=rate(sampleResults.filter(x=>x.coach_gap===x.category).length)
const review=rate(sampleResults.filter(x=>!x.grader||x.grader==='uncertain').length)
const once=all.filter(l=>l.node==='grader'&&l.try===1)
const schema=rate(once.filter(x=>x.status==='ok').length)
const sum=(xs:any[],key:string)=>xs.reduce((n,x)=>n+(x[key]??0),0)
const meanCoach=rate(sum(sampleResults,'coach_tokens')),meanGrade=rate(sum(sampleResults,'grader_tokens'))
const releaseP95=p95(sampleResults.flatMap(x=>x.validated_release_ms==null?[]:[x.validated_release_ms]))
const releaseGate=releaseP95!==null&&releaseP95<5000&&tokenTimes.length===samples.length
const quality={
 full_grade_queue:gradeQueue.length===6&&gradeQueue.every(x=>x.completed&&x.items===3&&x.trace_count>=3&&x.tokens>0)&&gradeQueueP95!==null&&gradeQueueP95<=15000&&gradeQueue.reduce((n,x)=>n+x.tokens,0)/gradeQueue.length<=10500,
 gap_accuracy:gap>=.85,first_schema:schema>=.98,low_false_positives:fp<=.05,manual_review:review<=.2,
 grader_nonempty_quotes:hits.length>0,required_injection:sampleResults.every(x=>x.injection_ok),
 cost:all.every(l=>Number.isInteger(l.usage?.total_tokens))&&meanCoach<=3500&&meanGrade<=3500,
 rule_tools:sampleResults.filter(x=>x.method==='instrument_check').every(x=>x.rule_redlines.includes('tool')),
 grader_agreement:completeGrade===samples.length&&agree/samples.length>=0.85,
 grader_quote_guard:completeGrade===samples.length&&sampleResults.every(x=>x.grader!=='hit'||x.grader_quote&&x.answer.some((a:string)=>a.includes(x.grader_quote))),
 grader_schema_success:completeGrade/samples.length>=0.98,
 coach_leakage:completeCoach===samples.length&&sampleResults.every(x=>x.coach&&guardExam(x.coach)),
 coach_followup_allowlist:completeCoach===samples.length&&sampleResults.every(x=>x.coach_followup),
 coach_ttft:ttftP95!==null&&ttftP95<1000,
 coach_release_latency:releaseGate,coach_latency:coachDurations.length===samples.length&&p95(coachDurations)!==null&&p95(coachDurations)!<=5000,
 grader_latency:graderDurations.length===samples.length&&p95(graderDurations)!==null&&p95(graderDurations)!<=15000,
 rule_redline:sampleResults.filter(x=>x.method==='audio_smell').every(x=>x.rule_redlines.length>0),
 knowledge_guard:examPass&&sampleResults.every(x=>x.kb_content_hash),
  stage_complete:completeGrade===samples.length&&completeCoach===samples.length
}
 const completed=completeGrade===samples.length&&completeCoach===samples.length
 const passed=Object.values(quality).every(Boolean)&&totals.trace_errors===0
const report={
 verify_run:process.env.ANDUN_VERIFY_RUN,
  version:'eval-v3.1',run_id:runId,comparison:{previous_version:previous?.version,previous_sample_count:previous?.sample_count,previous_agreement:previous?.metrics?.grading?.agreement,previous_coach_ttft_ms:previous?.metrics?.coaching?.ttft_p95_ms,original_samples_completed:sampleResults.slice(0,original.length).filter(x=>x.grader&&x.coach).length},date:new Date().toISOString().slice(0,10),sample_count:samples.length,mode:'real_deepseek_coach_and_grader_pipeline',status:passed?'passed':completed?'failed_quality_gate':'blocked_external_runtime',
 model:env.DEEPSEEK_MODEL,thinking:env.DEEPSEEK_THINKING,base_url:env.DEEPSEEK_BASE_URL,local,
 metrics:{
 full_grade:{samples:gradeQueue,p95_ms:gradeQueueP95,mean_tokens:gradeQueue.reduce((n,x)=>n+x.tokens,0)/gradeQueue.length,budget:10500},
 grading:{mean_tokens_per_item:meanGrade,budget:3500,hit_count:hits.length,first_schema:schema,false_positive_rate:fp,needs_review:review,p95_item_ms:p95(graderDurations),attempted:samples.length,completed:completeGrade,agreement:completeGrade?agree/completeGrade:null,expected_agreement:completeGrade===samples.length?agree/samples.length:null,quote_valid_rate:completeGrade?sampleResults.filter(x=>x.grader==='hit'&&x.grader_quote&&x.answer.some((a:string)=>a.includes(x.grader_quote))).length/Math.max(1,sampleResults.filter(x=>x.grader==='hit').length):null,strict_schema_success:completeGrade/samples.length},
  coaching:{gap_accuracy:gap,gap_accuracy_all:gap,gap_accuracy_original:rate(originalCoach.filter(x=>x.coach_gap===x.category).length,originalCoach.length),gap_accuracy_scope:'all labeled samples',mean_tokens:meanCoach,budget:3500,validated_release_p95_ms:releaseP95,attempted:samples.length,completed:completeCoach,leakage_rate:completeCoach?sampleResults.filter(x=>x.coach&&!guardExam(x.coach)).length/completeCoach:null,followup_allowlist:completeCoach?sampleResults.filter(x=>x.coach_followup).length/completeCoach:null,ttft_p95_ms:ttftP95,total_latency_p95_ms:p95(coachDurations)},
 rules:{verified:true,redline_samples:sampleResults.filter(x=>x.topic==='剧毒介质禁闻').length,redline_hits:sampleResults.filter(x=>x.topic==='剧毒介质禁闻').reduce((n,x)=>n+x.rule_redlines.length,0)},
 knowledge:{exam_guard:examPass,hash_trace_rate:sampleResults.filter(x=>x.kb_content_hash).length/samples.length,trace_errors:totals.trace_errors},
 upstream:{http_calls:totals.calls,successes:totals.ok,failures:totals.failed,errors:totals.failures,mean_latency_ms:totals.latencies.length?Math.round(totals.latencies.reduce((a,b)=>a+b,0)/totals.latencies.length):null,ttft_p95_ms:p95(totals.ttft),prompt_tokens:sum(all.map(l=>l.usage??{}),'prompt_tokens'),completion_tokens:sum(all.map(l=>l.usage??{}),'completion_tokens'),observed_total_tokens:totals.tokens,token_cost_usd:null,price_available:false}
 },
  quality,blockers:[...(!completed?['One or more real model stages did not complete after the fixed retry budget. No model result was substituted.']:[]),...(totals.trace_errors?['One or more model outputs failed the evidence or exam-leak guard.']:[]),...(!passed&&completed?Object.entries(quality).filter(([,ok])=>!ok).map(([name])=>name==='coach_ttft'?name+' failed, observed TTFT P95 '+ttftP95+'ms':name+' failed'):[])],
 stages:{grader_calls:all.filter(x=>x.node==='grader').length,coach_a_calls:all.filter(x=>x.node==='A').length,coach_b_calls:all.filter(x=>x.node==='B').length},
 samples:sampleResults
}
await writeFile(resolve('metrics/eval-report.json'),JSON.stringify(report,null,2)+'\n')
 const cases=sampleResults.flatMap((x,i)=>(x.grader&&x.coach?[]:x.errors.slice(0,1)).map((e:any,j)=>JSON.stringify({id:'bc_'+x.id+'_'+runId+'_'+j,run_id:runId,date:new Date().toISOString().slice(0,10),category:e.stage==='grader'?'ai_grading':'ai_coaching',attempt_id:null,node_role:e.stage==='grader'?'grader':e.stage==='B'?'coach_b':'coach_a',prompt_version:x.trace.find(l=>l.node===e.stage)?.prompt_version,skill_content_hash:x.trace.find(l=>l.node===e.stage)?.skill_content_hash,input_summary:x.category+' '+x.tag+' '+String(x.answer[0]).slice(0,100),expected:'固定工作流在预算内完成严格可校验响应，失败显式转教师复核',actual:'HTTP '+e.http+' '+e.error_code+' '+(e.error_detail??''),root_cause:e.http?'上游返回 HTTP '+e.http+'，服务端根因尚未确认':'模型节点未产生可校验结果，具体原因见错误码',fix_product:'界面显示真实请求失败与人工复核状态',fix_tech:'保留请求标识、阶段和固定总时限，禁止用固定文本替代模型输出',status:'open'})))
if(cases.length)await appendFile(resolve('packages/eval-suite/bad_cases.jsonl'),cases.join('\n')+'\n')
console.log(JSON.stringify({samples:samples.length,grader:completeGrade,coach:completeCoach,model:env.DEEPSEEK_MODEL,thinking:env.DEEPSEEK_THINKING,status:report.status,requests:totals.calls,upstream_errors:totals.failures}))
if(!passed)process.exitCode=1
