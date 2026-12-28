import {test} from 'node:test'
import assert from 'node:assert/strict'
import {payload,decode,errorCode} from '../../packages/runtime/src/model'
test('no thinking and no tool calls in both coach stages and grading',()=>{
 for(const stage of ['A','B','grader'] as const){
 const req=payload('测试',stage,'deepseek-flash')
 assert.deepEqual(req.thinking,{type:'disabled'})
 assert.equal(req.model,'deepseek-flash')
 assert.equal(req.stream,stage==='B')
 assert.equal('tools' in req,false)
 assert.equal('response_format' in req,stage!=='B')
 }
})
test('a gateway failure cannot produce a grade or be reported as a timeout',async()=>{
 await assert.rejects(decode(new Response('Upstream request failed',{status:502}),'grader'),e=>errorCode(e)==='LLM_UPSTREAM_ERROR'&&(e as any).http===502)
 await assert.rejects(decode(new Response('data: {"choices":[{"delta":{"content":"未完成"}}]}\n\n'),'B'))
 await assert.rejects(decode(Response.json({choices:[{message:{content:'{}',tool_calls:[{}]}}]}),'grader'))
})
test('stream retains content only and requires an explicit terminator',async()=>{
 const res=await decode(new Response('data: {"choices":[{"delta":{"reasoning_content":"不可下发"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"哪项信息？"}}]}\n\ndata: [DONE]\n\n'),'B')
 assert.equal(res.value,'哪项信息？')
})
