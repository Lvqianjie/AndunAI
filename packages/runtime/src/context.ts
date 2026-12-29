import {snapshot} from './knowledge'
import {compileCase,getSignalsAt} from '../../sim-engine/src/index'
import type {Context} from '../../skills-registry/src/pipeline'
import {one,rows} from './db'
export const lookup="select a.*,t.mode,t.title,t.class_id,t.config_json,t.end_at,v.schema_json,v.rubric_json,p.override_json from attempts a join tasks t on t.id=a.task_id join case_versions v on v.id=coalesce(a.case_version_id,t.case_version_id) left join variant_patches p on p.id=a.variant_patch_id and p.base_case_version_id=v.id"
const compiled=new Map<string,ReturnType<typeof compileCase>>()
export function scenario(a:any){
 const key=JSON.stringify([a.schema_json,a.override_json])
 const previous=compiled.get(key)
 if(previous)return previous
 const value=compileCase(a.schema_json,a.override_json??{})
 if(compiled.size>=128)compiled.delete(compiled.keys().next().value!)
 compiled.set(key,value)
 return value
}
export const timeline=(id:string,c?:any)=>rows('select event_id,op_type,payload,step,signal_time,seq,created_at from attempt_events where attempt_id=$1 order by seq',[id],c)
export const elapsed=(a:any)=>Math.max(0,Math.min(86400,Math.floor(((a.submitted_at?.getTime()??Date.now())-a.started_at.getTime())/1000)))
const clean=(x:string)=>x.replace(/\b1\d{10}\b|[\w.-]+@[\w.-]+/g,'〔隐去〕')
export async function context(id:string,seq?:number){
 const [a,events,settings]=await Promise.all([one(lookup+' where a.id=$1',[id]),timeline(id),one('select config from settings where id=1')])
 if(!a)throw Error('NOT_FOUND')
 const log=events.filter(e=>seq==null||e.seq<=seq)
 const evidence=log.filter(e=>e.op_type==='evidence').map(e=>e.payload),steps=log.filter(e=>e.op_type==='step').map(e=>e.payload)
 const tags=[...new Set<string>(evidence.map(x=>x.source_id))]
 const answers=steps.flatMap(x=>[x.judgment,x.reason,x.action]).filter(Boolean)
 const described=answers.join(' ').match(/[A-Z]{1,5}-\d+[AB]?/g)??[]
 const c=scenario(a),last=log.at(-1)
 const shot=getSignalsAt(c,last?.step??0,last?.signal_time??0,log)
 const ctx:Context={snapshot:await snapshot(a.kb_version_id),role:a.role,case_code:c.code,mode:a.mode,tags,hazards:[...new Set<string>(evidence.map(x=>x.hazard_category))],signals:Object.fromEntries(tags.map(k=>[k,shot.values[k]])),answer:[...evidence.map(x=>x.note),...answers,...(seq?log.filter(e=>e.op_type==='coach'&&e.payload.question).map(e=>e.payload.question):[])].map(clean).slice(-20),contradiction:!!tags.length&&!!described.length&&!described.some(t=>tags.includes(t)),banned:settings.config.banned}
 return {ctx,a,config:settings.config}
}

