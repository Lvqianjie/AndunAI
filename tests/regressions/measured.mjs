import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const p=JSON.parse(await readFile('metrics/platform-report.json','utf8'))
const b=p.browser.checks??p.browser
assert(b.warm_scene_ms<800,'warm reentry under 800 ms')
assert(b.motion.ms>=60000&&!b.motion.lost,'continuous GPU render')
assert(b.motion.fps>=(/NVIDIA|Radeon RX|Arc\(TM\) A/i.test(b.gpu)?60:30),'frame rate by GPU class')
assert(!b.exam_has_coach&&!b.exam_has_training_hint&&b.exam_asset_access===false,'exam isolation')
const m=p.class_load.measurements
for(const k of ['detail','reviews'])assert(m[k].p50_ms<15&&m[k].p95_ms<30&&m[k].p99_ms<80,k+' latency')
assert(p.class_load.enqueued===60&&m.submit.p95_ms<80,'60 submissions')
