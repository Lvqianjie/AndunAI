import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {loadKnowledge,guardExam} from '../../packages/skills-registry/src/index'
import {compileCase,ethanol,evaluateRules,verified} from '../../packages/sim-engine/src/index'
test('exam knowledge excludes incident conclusions and annotated examples',async()=>{
const x=await loadKnowledge(['visual-examples/images/annotation.json','hazards/inspection-cases.md','regulation/daily-inspection.md'],'exam')
assert(!x.refs.some(r=>/hazards|visual|answer|rubric/.test(r)))
assert(!guardExam('正 确 答 案为切除联锁'))
const exam=await loadKnowledge(['regulation/daily-inspection.md','standards/piping-and-safety.md','process/ethanol-export.md'],'exam')
assert(guardExam(exam.content))
assert(exam.refs.every(r=>r.endsWith('#records')))
})
test('manifest verifies each delivered digest and includes sourced image annotations',async()=>{
const m=JSON.parse(await readFile('packages/skills-registry/kb/manifest.json','utf8'))
await Promise.all(m.files.map(async f=>{assert(!f.path.endsWith('manifest.json'));assert.equal('sha256:'+createHash('sha256').update(await readFile(f.path)).digest('hex'),f.sha256)}))
assert(m.files.some(f=>f.path.endsWith('annotation.json')))
assert(m.files.some(f=>f.path.endsWith('.png')))
assert(m.files.some(f=>f.path.endsWith('.pdf')))
})
test('wrong instrument cannot be treated as independent process confirmation',()=>{
const events=[{event_id:'evt1',op_type:'evidence',step:0,signal_time:0,payload:{inspection_method:'instrument_check',source_id:'TT-101',tool:'gas'}}]
assert.equal(verified(events),false)
assert(evaluateRules(compileCase(ethanol),[...events,{...events[0],op_type:'operation',payload:{action:'set_pid'}}]).redline_hits.some(r=>r.rule_id==='adjust'))
})
