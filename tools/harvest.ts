import {readFile,writeFile} from 'node:fs/promises'
import {pool,rows} from '../packages/runtime/src/db'
import {digest} from './evidence.mjs'
export const path='packages/eval-suite/bad_cases.jsonl'
export async function harvest(){
 const [errors,overrides,source]=await Promise.all([
 rows("select node_role,status,error_code,prompt_version,skill_content_hash,count(*)::int n from ai_invocations where status<>'ok' group by 1,2,3,4,5 order by 1,2,3,4,5"),
 rows("select a.rubric_item_id,a.verdict ai,t.verdict final,count(*)::int n from assessments a join assessments t on t.attempt_id=a.attempt_id and t.rubric_item_id=a.rubric_item_id where a.layer='ai' and t.layer='teacher' and a.verdict<>t.verdict group by 1,2,3 order by 1,2,3"),
 readFile(path,'utf8')
 ]).finally(()=>pool.end())
 const cases=source.trim().split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s))
 for(const x of [...errors,...overrides]){
 const id='bc_db_'+digest(JSON.stringify(x)).slice(7,20)
 if(cases.some(s=>s.id===id))continue
 cases.push({id,date:'2026-12-18',category:'ai_grading',attempt_id:null,node_role:x.node_role??'grader',prompt_version:x.prompt_version??null,skill_content_hash:x.skill_content_hash??null,input_summary:x.n+' 条同类记录，已按阶段和结果脱敏合并',expected:'有依据的逐项判定或显式转人工复核',actual:x.error_code??x.rubric_item_id+' '+x.ai+' → '+x.final,root_cause:x.error_code?'上游调用未产出有效判定，历史服务端原因未确认':'教师判定与自动初评不一致，待教师复审',fix_product:'保留原始评分及教师复核入口',fix_tech:'验证有界重试、失败状态、改判审计和独立实卷入队',status:'open'})
 }
 await writeFile(path,cases.map(c=>JSON.stringify(c)).join('\n')+'\n')
 return {failed_invocations:errors.reduce((n,x)=>n+x.n,0),teacher_differences:overrides.reduce((n,x)=>n+x.n,0),cases:cases.length}
}
