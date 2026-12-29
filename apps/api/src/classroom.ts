import { z } from 'zod'
import { change, uuid } from '@andun/shared-schema'
import { evaluateRules } from '@andun/sim-engine'
import { one, rows } from '../../../packages/runtime/src/db'
import { scenario, lookup } from '../../../packages/runtime/src/context'
import { enqueue } from '../../../packages/runtime/src/queue'
import { app, teacher, mutate, conflict, reject, audit, id } from './core'
import { eligible } from './eligibility'
import { picture, mediaSource } from './storage'
import { snapshot } from '../../../packages/runtime/src/knowledge'
app.post('/api/teacher/reviews/batch', teacher, async (req: any) => {
  const { items } = z
    .object({
      items: z
        .array(change.extend({ id: uuid }))
        .min(1)
        .max(200),
    })
    .parse(req.body)
  const results: any[] = []
  for (const input of items) {
    try {
      const item = await mutate(
        { claims: req.claims, params: { id: input.id } },
        'batch-review',
        input,
        async (a, c) => {
          if (!(await one('select 1 from attempts a where a.id=$1 and ' + eligible, [a.id], c))) conflict()
          await c.query(
            `insert into assessments(attempt_id,layer,rubric_item_id,verdict,score,confidence,reason,reviewer_id) select attempt_id,'teacher',rubric_item_id,verdict,$2,confidence,'教师批量确认高置信度初评',$3 from assessments where attempt_id=$1 and layer='ai'`,
            [a.id, a.final_score, req.claims.sub],
          )
          await c.query("update attempts set status='reviewed',version=version+1 where id=$1", [a.id])
          return { body: { id: a.id, ok: true }, job: await audit(req, 'batch-review', 'attempt', a.id, input, c) }
        },
      )
      results.push(item)
    } catch (e: any) {
      if (![403, 409].includes(e.status)) throw e
      results.push({ id: input.id, ok: false, error_code: e.code })
    }
  }
  await enqueue('stats', {}, id())
  return results
})
app.get('/api/teacher/lesson/:task', teacher, async (req: any) => {
  const task = await one(
    "select t.* from tasks t join class_members m on t.class_id=m.class_id and m.role='teacher' where t.id=$1 and m.user_id=$2",
    [req.params.task, req.claims.sub],
  )
  if (!task) reject()
  const data = await rows(lookup + " where t.id=$1 and a.status<>'in_progress' order by submitted_at desc", [
    task.id,
  ])
  const events = await rows(
    'select e.* from attempt_events e join attempts a on e.attempt_id=a.id where a.task_id=$1 order by e.seq',
    [task.id],
  )
  const gaps = await rows(
    `select s.rubric_item_id name,count(*)::int n from assessments s join attempts a on s.attempt_id=a.id where a.task_id=$1 and s.verdict='miss' and s.layer='ai' group by 1 order by 2 desc`,
    [task.id],
  )
  const lines: Record<string, number> = {},
    heat: Record<string, number> = {}
  let pair: any = null
  for (const a of data) {
    const log = events.filter((e) => e.attempt_id === a.id)
    const hits = evaluateRules(scenario(a), log).redline_hits
    for (const reason of new Set(hits.map((h) => h.reason))) lines[reason] = (lines[reason] ?? 0) + 1
    const tags = new Set(log.filter((e) => e.op_type === 'evidence').map((e) => e.payload.source_id))
    for (const tag of a.role === 'safety'
      ? ['PI-101A', 'GD-101', 'FL-101', 'PSV-101', 'TT-101', 'VT-101', 'P-101B', 'L-101']
      : ['PT-101', 'FT-101', 'GD-101', 'LSLL-101', 'FV-101'])
      if (!tags.has(tag)) heat[tag] = (heat[tag] ?? 0) + 1
    if (!pair && (hits.length || a.needs_review || (a.rule_score != null && Number(a.rule_score) < 60))) {
      const photo = log.find((e) => e.op_type === 'evidence' && e.payload.object_key)
      if (photo) {
        const standard = (await snapshot(a.kb_version_id)).assets.find(
          (x) => x.asset_type === 'visual_example' && x.device_tags.includes(photo.payload.source_id),
        )
        if (standard?.media_url)
          pair = {
            tag: photo.payload.source_id,
            student: await picture(photo.payload.object_key),
            standard: await mediaSource(standard.media_url),
            objects: standard.annotations_json,
          }
      }
    }
  }
  return {
    total: data.length,
    heat,
    lines: Object.entries(lines)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3),
    gaps,
    pair,
  }
})
