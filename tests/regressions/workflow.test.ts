import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateGrade,validateA,validateB,runGrade,runCoach,followups} from '../../packages/skills-registry/src/pipeline'
import {loadKnowledge,select} from '../../packages/skills-registry/src/index'
import {decode,payload} from '../../packages/runtime/src/model'
const context={role:'safety' as const,mode:'train' as const,case_code:'ethanol_export' as const,tags:['GD-101'],hazards:['safety_accessory'],answer:['观察 GD-101 外罩不清晰'],signals:{}}
const item={id:'clue',text:'描述具体位号和现象'}
test('quote bound to student text only and standard citations cannot be invented',()=>{
 const v={rubric_item_id:'clue',verdict:'hit',quote:'GD-101',confidence:.9,reason:'记录明确',refs:[]}
 assert.equal(validateGrade(v,'clue',context.answer,[]).verdict,'hit')
 for(const p of [{quote:'source_id'},{quote:''},{confidence:.7,verdict:'miss'}])assert.equal(validateGrade({...v,...p},'clue',context.answer,[]).verdict,'uncertain')
 assert.throws(()=>validateGrade({...v,reason:'依据 GB/T 99999-2222'},'clue',context.answer,[]))
 assert.throws(()=>validateGrade({...v,rubric_item_id:'other'},'clue',context.answer,[]))
})
test('A allowlist, B disclosure guard and exam boundary enforced',async()=>{
 assert.throws(()=>validateA({gap_type:'weak_evidence',missing_refs:[],selected_followup_id:'read_answers'}))
 assert.throws(()=>validateB('正确答案是探头被塑料膜包裹吗？',['现象'],['confirm_trend'],[]))
 let n=0
 await assert.rejects(runCoach({...context,mode:'exam'},async()=>{n++;throw Error('unexpected')}))
 assert.equal(n,0)
})
test('coach prompt names exact citation and followup allowlists',async()=>{
 let prompt=''
 await runCoach(context,async(value,kind)=>{
  if(kind==='A')prompt=value
  return kind==='A'?{gap_type:'weak_evidence',missing_refs:[],selected_followup_id:followups[0]}:'你准备如何核实该现象？'
 })
 const kb=await loadKnowledge(select(context,'coach'),context.mode,'coach')
 assert(prompt.includes('selected_followup_id 从白名单选择 '+JSON.stringify(followups)))
 assert(prompt.includes('条款引用白名单 '+JSON.stringify(kb.refs)))
 assert(prompt.includes(kb.content))
})
test('model decoder distinguishes truncated and malformed JSON output',async()=>{
 const truncated=new Response(JSON.stringify({choices:[{finish_reason:'length',message:{content:'{"ok":'}}]}),{status:200})
 const malformed=new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{'}}]}),{status:200})
 await assert.rejects(decode(truncated,'A'),(error:any)=>error.code==='MODEL_OUTPUT_TRUNCATED')
 await assert.rejects(decode(malformed,'A'),(error:any)=>error.code==='MODEL_INVALID_JSON')
})
test('coach A leaves output capacity for a schema-checked reference list',()=>{
 assert.equal(payload('JSON','A','deepseek-flash').max_tokens,240)
})
test('502 retries bounded to two and cannot issue a partial grade',async()=>{
 let n=0
 const timeouts:number[]=[]
 const res=await runGrade(context,[item],async(_prompt,_kind,timeout)=>{n++;timeouts.push(timeout);throw Error('HTTP 502')})
 assert.equal(n,3)
 assert.equal(timeouts.length,3)
 assert(timeouts.every(x=>x>0&&x<=15000))
 assert.equal(res.failed,true)
 assert.deepEqual(res.items,[])
})
test('coach stages share one bounded five second budget',async()=>{
 const calls:{kind:string,timeout:number}[]=[]
 const result=await runCoach(context,async(_prompt,kind,timeout)=>{
 calls.push({kind,timeout})
 return kind==='A'?{gap_type:'weak_evidence',missing_refs:[],selected_followup_id:followups[0]}:'你准备如何核实该现象？'
 })
 assert.equal(result.a.gap_type,'weak_evidence')
 assert.deepEqual(calls.map(x=>x.kind),['A','B'])
 assert.equal(calls[0].timeout,4000)
 assert(calls[1].timeout>0&&calls[1].timeout<=5000)
})
