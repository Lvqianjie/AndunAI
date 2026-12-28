import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compileCase,ethanol,winter,getSignalsAt,evaluateRules,validateCaseGraph} from '../src/index'
import {devices} from '@andun/shared-schema'
const c=compileCase(ethanol)
test('主线和补丁信号映射，零与缺测不同',()=>{
 assert(validateCaseGraph(c).ok)
 for(const stage of [0,1,2]){
 const shot=getSignalsAt(c,stage,45)
 assert.deepEqual(shot,getSignalsAt(c,stage,45))
 assert.deepEqual(Object.keys(shot.values).sort(),Object.keys(devices).sort())
 assert.equal(shot.values['GD-101'].value,0)
 assert.equal(getSignalsAt(compileCase(c,winter),stage,45).values['GD-101'].value,null)
 }
})
for(const [name,change] of Object.entries({UNREACHABLE_NODE:{nodes:[...c.nodes,{id:'orphan',next:[],rubric:'trace'}]},MISSING_RUBRIC:{rubric:{}},DANGLING_REDLINE:{redlines:[]},DEAD_END:{nodes:[]}}))test(name,()=>assert(validateCaseGraph({...c,...change}).errors.some(x=>x.code===name)))
test('禁止改变几何或分支拓扑',()=>assert(!validateCaseGraph(c,{nodes:[]}).ok))
test('红线不可由自报权限移除',()=>{
 const e=[{inspection_method:'audio_smell'},{inspection_method:'instrument_check',tool:'none'},{action:'cut',authorized:true},{action:'set_pid'}].map((payload,i)=>({event_id:String(i),step:0,signal_time:0,op_type:i<2?'evidence':'operation',payload}))
 assert.deepEqual(evaluateRules(c,e).redline_hits.map(x=>x.rule_id),['sniff','tool','cut','adjust'])
 assert(evaluateRules(c,[]).rule_score<60)
})
