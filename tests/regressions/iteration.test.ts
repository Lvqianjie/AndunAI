import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runCoach,validateB,validateGrade} from '../../packages/skills-registry/src/pipeline'
import {select,paths} from '../../packages/skills-registry/src/index'
const context={role:'safety' as const,mode:'train' as const,case_code:'ethanol_export' as const,tags:['GD-101'],hazards:['safety_accessory'],answer:['我没有发现需要关注的异常。'],signals:{'GD-101':{value:0}}}
test('bc_sample_04_0 and bc_sample_10_0 keep unseen devices out of B and constrain A',async()=>{
 const prompts:string[]=[]
 await runCoach(context,async(p,k)=>{
 prompts.push(p)
 return k==='A'?{gap_type:'missed_clue',missing_refs:[],selected_followup_id:'describe_visible_condition'}:'你的观察依据是什么？'
 })
 assert(prompts[0].includes('"selected_followup_id"'))
 assert(prompts[0].includes('"missing_refs":[]'))
 assert(!prompts[1].includes('GD-101'))
 assert(prompts[1].includes(context.answer[0]))
 assert.throws(()=>validateB('GD-101 读数是多少？',context.answer,['confirm_trend'],['record']))
 assert.throws(()=>validateB('你能直接拆开仪表确认吗？',context.answer,['confirm_trend'],['record']))
})
test('cold start loads the source case, unrelated pressure checks do not',()=>{
 assert(select({...context,tags:['P-101'],hazards:['cold_start']},'grader').includes(paths.cases+'#cold'))
 assert(!select({...context,tags:['FT-101'],hazards:['process_param']},'grader').includes(paths.cases+'#cold'))
})
test('bc_quote verbatim extraction cannot certify a paraphrase or cross-field join',()=>{
 const grade=(quote:string)=>validateGrade({verdict:'hit',rubric_item_id:'clue',confidence:.99,quote,reason:'已记录'},'clue',['PI-101A　指针偏高','出口压力'],[])
 assert.equal(grade('PI-101A 指针偏高').quote,'PI-101A　指针偏高')
 assert.equal(grade('偏高 出口').verdict,'uncertain')
})
test('bc_scene_renderer initialized before accessing shadows',async()=>{
 const code=await readFile('apps/web/src/plant/world.js','utf8')
 assert(code.indexOf('this.r=new T.WebGLRenderer')<code.indexOf('this.r.shadowMap'))
})
test('bc_perf event loop probe has finer granularity than twenty millisecond gate',async()=>{
 const code=await readFile('apps/api/src/core.ts','utf8')
 assert(Number(code.match(/resolution:\s*(\d+)/)?.[1])<20)
})
test('bc_browser wait for exam list and service worker control',async()=>{
 const code=await readFile('tools/browser-smoke.mjs','utf8')
 assert(code.includes('await exam.waitFor('))
 assert(!code.includes('!!navigator.serviceWorker.getRegistration()'))
})
