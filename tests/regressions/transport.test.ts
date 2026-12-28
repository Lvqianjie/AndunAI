import {test} from 'node:test'
import assert from 'node:assert/strict'
import {expandSelection,decode,payload} from '../../packages/runtime/src/model'
import {validateA,followups,runCoach} from '../../packages/skills-registry/src/pipeline'
test('bc_ttft strict one-to-one transport preserves A allowlist and rejects extra keys',()=>{
 assert.deepEqual(validateA(expandSelection({d:[1,[],3]},['kb'])),{gap_type:'weak_evidence',missing_refs:[],selected_followup_id:followups[3]})
 for(const x of [{d:[0,[],5]},{d:[3,[],0]},{d:[1,[2],1]},{d:[0,[],1],foo:1},{d:['1',[],1]},{}])assert.throws(()=>expandSelection(x,['kb']))
})
test('coach A sends a strict named schema and retries one invalid model response within its fixed budget',async()=>{
 const context={role:'safety' as const,mode:'train' as const,case_code:'ethanol_export' as const,tags:['PT-101'],hazards:['process_param'],answer:['就地指示与远传信号看起来共用测点，不能独立验证。'],signals:{'PT-101':{value:.31}}}
 let calls=0
 const result=await runCoach(context,async(prompt,kind,_timeout,trace,validate)=>{
  if(kind==='A'){
   assert(prompt.includes('missing_refs 固定为空数组'))
   assert(trace.kb_refs.length>0&&trace.kb_refs.every(ref=>prompt.includes('['+ref+']')))
   assert(prompt.includes('观察记录 JSON'))
   calls++
   if(calls===1)throw Error('invalid model response')
   return validate({gap_type:'weak_evidence',missing_refs:[],selected_followup_id:'verify_independent_measurement'})
  }
  return validate('哪条信息支持判断？')
 })
 assert.equal(calls,2)
 assert.equal(result.a.gap_type,'weak_evidence')
})
test('bc_A provider payload has the actual named strict schema instead of numeric enums',()=>{
 const content=payload('只分类 answers。','A','deepseek-flash').messages[0].content
 assert.match(content,/\{"gap_type":"missed_clue","missing_refs":\[\],"selected_followup_id":"describe_visible_condition"\}/)
 assert.match(content,/missing_refs 固定为空数组/)
})
test('bc_stream guarded B preserves upstream deltas in order',async()=>{
 const chunks=['哪','条信息','支持判断？']
 const body=chunks.map(content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n').join('')+'data: [DONE]\n\n'
 const r=await decode(new Response(body),'B')
 assert.deepEqual(r.chunks,chunks)
})
