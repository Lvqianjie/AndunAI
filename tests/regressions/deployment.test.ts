import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {payload,expandSelection} from '../../packages/runtime/src/model'
import {runCoach,followups} from '../../packages/skills-registry/src/pipeline'
test('bc_014 first stage sends the observed value, contradiction and explicit direction domain',async()=>{
 const ctx={mode:'train' as const,role:'safety' as const,case_code:'ethanol_export' as const,signals:{'PI-101A':{value:0.319,unit:'MPa'},'PT-101':{value:0.875}},tags:['PI-101A'],hazards:['process_param'],contradiction:true,answer:['压力还需核对']}
 await runCoach(ctx,async(prompt,stage)=>{
 const text=payload(prompt,stage,'deepseek-flash').messages[0].content
 assert(!text.includes('0.875'))
 if(stage==='A'){
 assert(text.includes('0.319')&&text.includes('"contradiction":true')&&text.includes('verify_independent_measurement'))
 return {gap_type:'weak_evidence',missing_refs:[],selected_followup_id:followups[0]}
 }
 return '还有哪些依据？'
 })
})
test('bc_stencil lite material keeps alpha clip and map',async()=>{
 const src=await readFile('apps/web/src/plant/parts.js','utf8')
 assert(src.includes('alphaTest:p.alphaTest'))
})
test('bc_latency explicit tuple does not accept ambiguous packed classification numbers',()=>{
 for(const d of [200,110,304,1,'200'])assert.throws(()=>expandSelection({d},['ref']))
 assert.deepEqual(expandSelection({d:[0,[],3]},[]),{gap_type:'missed_clue',missing_refs:[],selected_followup_id:followups[3]})
})
