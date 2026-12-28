import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
export type Mode='train'|'exam'
export type Audience='coach'|'grader'
export const digest=(s:string|Buffer)=>'sha256:'+createHash('sha256').update(s).digest('hex')
export const paths={reg:'regulation/daily-inspection.md',std:'standards/piping-and-safety.md',process:'process/ethanol-export.md',cases:'hazards/inspection-cases.md'}
export const readSkill=(file:string)=>readFile(resolve(root,file),'utf8')
export const budget=4096
export async function loadKnowledge(keys:string[],mode:Mode,audience:Audience='coach'){
 const names=[...new Set(keys.map(k=>k.split('#')[0]))].filter(k=>Object.values(paths).includes(k)&&(audience==='grader'||k!==paths.cases)).sort()
 const manifest=JSON.parse(await readSkill('kb/manifest.json'))
 const parts=await Promise.all(names.map(async name=>{
 const raw=await readSkill('kb/'+name)
 if(manifest.files.find(f=>f.path==='packages/skills-registry/kb/'+name)?.sha256!==digest(raw))throw Error('KB_INTEGRITY_ERROR')
 return raw.split(/^## /m).slice(1).flatMap(block=>{
 const [id,...lines]=block.trim().split(/\r?\n/),ref=name+'#'+id
 if(!keys.includes(name)&&!keys.includes(ref))return []
 if(mode==='exam'&&audience==='coach'&&id!=='records')return []
 return [{ref,text:'['+ref+'] '+lines.join(' ')}]
 })
 }))
 const refs:string[]=[],chunks:string[]=[]
 for(const {ref,text} of parts.flat()){
 if(Buffer.byteLength([...chunks,text].join('\n'))>budget)continue
 refs.push(ref);chunks.push(text)
 }
 const content=chunks.join('\n')
 return {version:manifest.version,refs,content,hash:digest(content),budget_upper_bound:Buffer.byteLength(content)}
}
export const redactions=['正确答案','你答错了','采分点','应该选','答案是','标准结论','annotation','rubric','参考答案','正确选项','应当选择','判定为','必须立即','塑料膜','共用测点','更换垫片','未盘泵','切除联锁','http']
export function guardExam(text:string,extra:string[]=[]){const t=text.normalize('NFKC').replace(/[\p{Z}\p{C}\s]/gu,'').toLowerCase();return ![...redactions,...extra].some(x=>t.includes(x.toLowerCase()))}
export type Selection={mode:Mode,role:'operator'|'safety',case_code:'ethanol_export',tags:string[],hazards:string[]}
export function select(c:Selection,a:Audience){
 if(c.case_code!=='ethanol_export'||!['operator','safety'].includes(c.role))throw Error('UNSUPPORTED_CASE')
 const keys=a==='coach'?[paths.process+(c.role==='operator'?'#desk':'#field')]:[paths.reg+'#statutory-baseline',paths.reg+'#records',paths.process+'#process',paths.process+(c.role==='operator'?'#desk':'#field')]
 if(a==='coach'&&c.mode==='exam')return [paths.reg+'#statutory-baseline',paths.reg+'#records']
 const add=(source:string,section:string)=>{keys.push(source);if(a==='grader')keys.push(paths.cases+'#'+section)}
 const is=(h:string,tag:RegExp)=>c.hazards.includes(h)||c.tags.some(x=>tag.test(x))
 if(is('interlock',/^LSLL/))add(paths.reg+'#interlock','lock')
 if(is('design_mismatch',/^L-/))add(paths.std+'#design','design')
 if(is('safety_accessory',/^(GD|PI|PT|PSV)-/))add(paths.std+'#accessory','accessory')
 if(is('leak',/^FL-/))add(paths.std+'#damage','seal')
 if(is('cold_start',/^P-101B/))add(paths.reg+'#frequency','cold')
 if(c.hazards.includes('process_param'))keys.push(paths.reg+'#frequency')
 return [...new Set(keys)]
}
