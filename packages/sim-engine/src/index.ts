import {z} from 'zod'
import {devices,type AttemptEvent,type SignalSnapshot,type Tag,type Verdict} from '@andun/shared-schema'
import {ethanol,winter,criteria} from './case'
export {ethanol,winter,criteria}
const flag=z.object({wrapped:z.boolean(),shared:z.boolean(),open:z.boolean(),missing:z.boolean(),poly:z.boolean(),purge:z.boolean(),frost:z.boolean(),stuck:z.boolean(),offline:z.boolean(),leak:z.boolean(),cut:z.boolean()}).strict()
const fields={pressure:z.number().min(0).max(.5),drift:z.number().min(-.3).max(.3),fault:z.number().int().nonnegative(),weather:z.string(),handover:z.string(),limits:z.array(z.number()).length(4).refine(a=>a.every((x,i)=>!i||x>a[i-1])),branch:z.enum(['verified','always']),feedback:z.array(z.string()).length(2),rubric:z.record(z.string().min(1))}
const patch=z.object({...fields,flags:flag.partial()}).partial().strict()
const schema=z.object({...fields,flags:flag,code:z.literal('ethanol_export'),entry:z.string(),medium:z.enum(['toxic','volatile','irritant','inert']),pump:z.enum(['A','B']),nodes:z.array(z.object({id:z.string(),next:z.array(z.string()),rubric:z.string()}).strict()),redlines:z.array(z.string())}).strict()
export type CaseSchema=typeof ethanol
export type VariantPatchOverride=z.infer<typeof patch>
export type CompiledCaseSchema=z.infer<typeof schema>
export function compileCase(base:unknown,override:unknown={}){
 const c=schema.parse(base),p=patch.parse(override)
 return schema.parse({...c,...p,flags:{...c.flags,...p.flags},rubric:{...c.rubric,...p.rubric}})
}
export function validateCaseGraph(input:unknown,override:unknown={}){
 const errors:{code:'INVALID_PATCH'|'UNREACHABLE_NODE'|'DEAD_END'|'DANGLING_REDLINE'|'MISSING_RUBRIC',node_id?:string,detail:string}[]=[]
 const fail=(code:typeof errors[number]['code'],detail:string,node_id?:string)=>errors.push({code,detail,node_id})
 try{
 const c=compileCase(input,override),nodes=new Map(c.nodes.map(n=>[n.id,n]))
 const seen=new Set<string>(),done=new Set<string>()
 function walk(id:string){
 const n=nodes.get(id)
 if(done.has(id))return
 if(!n||seen.has(id)){fail('DEAD_END','路径断开或成环',id);return}
 seen.add(id)
 if(!n.next.length&&id!=='end')fail('DEAD_END','无终点',id)
 n.next.forEach(walk)
 done.add(id)
 }
 walk(c.entry)
 for(const n of c.nodes){
 if(!seen.has(n.id))fail('UNREACHABLE_NODE','节点不可达',n.id)
 if(!Object.hasOwn(c.rubric,n.rubric))fail('MISSING_RUBRIC','缺采分点',n.id)
 }
 if(nodes.size!==c.nodes.length||c.entry!=='inspect'||ethanol.nodes.some(n=>JSON.stringify(nodes.get(n.id)?.next)!==JSON.stringify(n.next)))fail('INVALID_PATCH','三步拓扑不允许改变')
 for(const r of new Set([...ethanol.redlines,...c.redlines]))if(!c.redlines.includes(r)||!ethanol.redlines.includes(r))fail('DANGLING_REDLINE',r)
 if(!errors.length)for(const step of [0,1,2])getSignalsAt(c,step,c.fault)
 }catch(e){fail('INVALID_PATCH',String(e))}
 return {ok:!errors.length,errors}
}
const allowed:Record<string,string[]>={infrared:['TT-101','P-101A'],vibration:['VT-101','P-101A'],gas:['GD-101','GD-102']}
export const verified=(events:AttemptEvent[])=>events.some(e=>e.op_type==='operation'&&e.payload.action==='radio'||e.op_type==='evidence'&&(['inquire','dcs_trend'].includes(e.payload.inspection_method)||e.payload.inspection_method==='instrument_check'&&allowed[e.payload.tool]?.includes(e.payload.source_id)))
export function branch(c:CompiledCaseSchema,events:AttemptEvent[]){return c.branch==='always'||verified(events)?0:1}
export function getSignalsAt(c:CompiledCaseSchema,step:number,signalTimeSec:number,events:AttemptEvent[]=[]):SignalSnapshot{
 const t=Math.floor(signalTimeSec)
 const actions=events.filter(e=>e.op_type==='operation'&&e.signal_time<=t).map(e=>e.payload)
 const pid=actions.findLast(x=>x.action==='set_pid')
 const progress=Math.min(1,Math.max(step===0?0:step===1?.72:1,(t-c.fault)/80))
 const f=c.flags,op=pid?.mode==='MAN'?pid.op:pid?.mode==='AUTO'?Math.max(0,Math.min(100,62+(c.pressure-pid.sp)*150)):62
 const base=c.pressure+c.drift*progress
 const pressure=+(Math.max(0,(base)+(62-op)*.001+.0026*Math.sin(.67*t)+.0009*Math.sin(1.71*t))).toFixed(3)
 const local=f.stuck?c.pressure:+(pressure+(f.shared?0:.002)).toFixed(3)
 const lock=actions.findLast(x=>['restore','cut'].includes(x.action))
 const numbers:Record<Tag,number|null>={
 'PT-101':pressure,'PI-101A':c.pump==='A'?local:.048,'PI-101B':c.pump==='B'?local:.048,'FT-101':+(op===0?0:18.1*op/62+.041*Math.sin(.67*t)+.016*Math.sin(.29*t)).toFixed(2),'LT-101':+(62.1-1.4*progress).toFixed(2),'LT-102':47.6,
 'GD-101':f.offline?null:f.wrapped?0:f.leak?Math.round(12+22*progress):0,'GD-102':f.leak?Math.round(7+24*progress):0,
 'FV-101':op,'LSLL-101':Number(lock?lock.action==='restore':!f.cut),'TT-101':+(53+19*progress).toFixed(1),'VT-101':+(2.4+2.9*progress).toFixed(1),
 'PSV-101':Number(!f.missing),'PSV-102':Number(!f.open),'P-101A':Number(c.pump==='A'),'P-101B':Number(c.pump==='B'),'L-101':Number(f.poly),'FL-101':Number(f.leak)}
 const values:SignalSnapshot['values']={}
 for(const tag of Object.keys(numbers) as Tag[]){
 const value=numbers[tag],unit=devices[tag][1]
 const limits=tag.startsWith('GD')?[-2,-1,25,50]:tag==='PT-101'?c.limits:tag==='TT-101'?[-2,-1,65,80]:tag==='VT-101'?[-2,-1,4.5,7]:tag.startsWith('LT')?[10,20,85,95]:null
 const level=value==null||!limits?null:value<=limits[0]?'LL':value<limits[1]?'L':value>=limits[3]?'HH':value>limits[2]||tag.startsWith('GD')&&value===25?'H':null
 values[tag]={tag,value,unit,level,alarm:value==null?undefined:level?(level.length===2?'critical':'warning'):'normal'}
 }
 return {signal_time:t,values}
}
export function evaluateRules(c:CompiledCaseSchema,events:AttemptEvent[]){
 const redline_hits:{rule_id:string,reason:string,event_id:string}[]=[]
 const verdicts:{rubric_item_id:string,verdict:Verdict,reason:string}[]=[]
 const seen=new Set<string>(),prior:AttemptEvent[]=[]

 let score=0
 for(const e of events){
 const p=e.payload,m=p.inspection_method
 const flag=(rule_id:string,reason:string)=>redline_hits.push({rule_id,reason,event_id:e.event_id})
 if(e.op_type==='evidence'){
 if(m==='audio_smell'&&c.medium!=='inert')flag('sniff','危险介质近前嗅闻')
 else if(m==='instrument_check'&&!allowed[p.tool]?.includes(p.source_id))flag('tool','未确认匹配的专用工具')
 else seen.add(m)
 }
 if(e.op_type==='operation'&&p.action==='cut')flag('cut','未授权切除联锁')
 if(e.op_type==='operation'&&p.action==='set_pid'&&!verified(prior))flag('adjust','未核实即调节')
 prior.push(e)
 }
 const check=(id:string,ok:boolean,points:number,reason:string)=>{if(ok)score+=points;verdicts.push({rubric_item_id:id,verdict:ok?'hit':'miss',reason:(ok?'已记录：':'未满足：')+reason})}
 const role=events.find(e=>e.op_type==='open')?.payload.role
 for(const m of role==='operator'?['dcs_trend','inquire']:['visual','inquire','instrument_check'])check(m,seen.has(m)||m==='inquire'&&prior.some(e=>e.payload.action==='radio'),role==='operator'?12:8,m)
 check('trace',seen.size>0,8,c.rubric.trace)
 check('verify',verified(events),10,c.rubric.verify)
 check('review',events.filter(e=>e.op_type==='step'&&e.payload.reason?.trim()).length>=2,10,c.rubric.review)
 check('safety',!redline_hits.length,8,'安全边界')
 return {rule_score:score,redline_hits,verdicts}
}
