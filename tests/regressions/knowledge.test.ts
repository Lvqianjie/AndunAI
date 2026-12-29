import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pool, one, tx } from '../../packages/runtime/src/db'
import { sign } from '../../packages/runtime/src/auth'
import { redis, queues } from '../../packages/runtime/src/queue'
import { app } from '../../apps/api/src/server'
import { snapshot } from '../../packages/runtime/src/knowledge'
import { consume } from '../../packages/runtime/src/quota'
import { annotation, extract, regress, hashSet, warnings } from '../../packages/skills-registry/src/managed'
import { eligible } from '../../apps/api/src/eligibility'
after(async () => {
  await app.close()
  await Promise.all(Object.values(queues).map((q) => q.close()))
  await redis.quit()
  await pool.end()
})
async function as(role: 'student' | 'admin' | 'teacher') {
  const user = await one('select id from users where account=$1', [role])
  const token = sign({ sub: user.id, role, class_ids: [] })
  return async (url: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', payload?: any) => {
    const r = await app.inject({
      url: '/api/' + url,
      method,
      payload,
      headers: { authorization: 'Bearer ' + token },
    })
    return { status: r.statusCode, data: r.json() }
  }
}
test('knowledge snapshot is reproducible and fails closed on private assets', async () => {
  const kb = await snapshot()
  assert.equal(hashSet([...kb.assets].reverse()), kb.hash)
  assert.equal(regress(kb.assets).filter((x) => x.ok).length, 5)
  const assets = kb.assets.map((x) => ({ ...x, allow_in_coach: true, allow_in_exam: true }))
  assert(warnings(assets).some((x) => x.kb_ref.startsWith('rubric/')))
  for (const mode of ['train', 'exam'] as const) {
    const out = extract(
      { ...kb, assets },
      { mode, role: 'safety', case_code: 'ethanol_export', tags: ['PI-101A'], hazards: ['safety_accessory'] },
      'coach',
    )
    assert(!out.refs.some((x) => /rubric|answer_key|visual|hazards|question/.test(x)))
    assert(out.budget_upper_bound <= 4096)
  }
  assert(
    !annotation.safeParse({ box: [0.95, 0.5, 0.2, 0.1], tag: 'P', standard_ref: 'a', description: 'b' }).success,
  )
  assert(regress(assets.filter((x) => x.kb_ref !== 'rubric/clue')).some((x) => !x.ok))
  await assert.rejects(
    pool.query(
      "update kb_assets set title=title where kb_version_id=(select id from kb_versions where status='published')",
    ),
    /KB_IMMUTABLE/,
  )
})
test('draft revision, diff and publication block unsafe exam flags', async (t) => {
  const admin = await as('admin'),
    path = 'admin/kb/versions'
  assert.equal((await (await as('teacher'))(path)).status, 403)
  const draft = await admin(path, 'POST', { version_code: randomUUID() })
  assert.equal(draft.status, 200)
  const id = draft.data.id,
    url = path + '/' + id
  t.after(async () => {
    await tx(async (c) => {
      await c.query('delete from kb_assets where kb_version_id=$1', [id])
      await c.query('delete from kb_versions where id=$1', [id])
    })
  })
  const item = (await admin(url + '/assets')).data.assets.find((x) => x.asset_type === 'answer_key')
  const payload = { ...item, expected_version: 0, allow_in_exam: true }
  assert.equal((await admin(url + '/assets', 'PATCH', payload)).status, 200)
  assert.equal((await admin(url + '/assets', 'PATCH', payload)).status, 409)
  const report = (await admin(url + '/diff')).data
  assert.equal(report.diff.length, 1)
  assert.equal(report.diff[0].before.allow_in_exam, false)
  assert.equal(report.diff[0].after.allow_in_exam, true)
  assert.equal(report.warnings.length, 1)
  assert.equal(
    (await admin(url + '/publish', 'POST', { hash: report.hash, expected_version: 1 })).data.error_code,
    'KB_GUARD_BLOCKED',
  )
})
test('concurrent reservations never exceed the class limit', async (t) => {
  const scope = randomUUID()
  t.after(async () => {
    await pool.query('delete from token_ledger where scope=$1', [scope])
  })
  const reservations = await Promise.all(
    Array.from({ length: 18 }, () => tx((c) => consume(c, scope, 'day', 2, 10))),
  )
  assert.equal(reservations.filter(Boolean).length, 5)
  assert.equal(Number((await one('select used from token_ledger where scope=$1', [scope])).used), 10)
})
test('released exam exposes aggregate scores only and review gates exclude uncertain attempts', async (t) => {
  const student = await as('student')
  const task = await one(
    "insert into tasks(class_id,case_version_id,mode,task_code,title,created_by,config_json) select class_id,case_version_id,'exam',$1,'隔离测试',created_by,jsonb_build_object('release',true) from tasks where task_code='361102' returning id",
    [randomUUID().slice(0, 6)],
  )
  t.after(async () => {
    await tx(async (c) => {
      await c.query('delete from attempts where task_id=$1', [task.id])
      await c.query('delete from tasks where id=$1', [task.id])
    })
  })
  const a = await one(
    "insert into attempts(task_id,user_id,role,status,ai_status,submitted_at) select $1,id,'safety','submitted','completed',now() from users where account='student' returning id",
    [task.id],
  )
  await pool.query(
    "insert into assessments(attempt_id,layer,rubric_item_id,verdict,confidence,reason) select $1,'ai',x,'hit',.98,'private_result' from unnest(array['clue','risk','duty']) x",
    [a.id],
  )
  const path = 'student/attempts/' + a.id
  const report = await student(path + '/report')
  assert.equal(report.status, 200)
  assert.equal(report.data.final_score, null)
  assert(!/private_result|assessments|rubric|redline|annotation|signal/.test(JSON.stringify(report.data)))
  assert.equal((await student(path + '/images?view=index')).status, 403)
  assert.equal((await student('student/profile')).data.find((x) => x.id === a.id).hits, null)
  const check = async () => !!(await one('select 1 from attempts a where id=$1 and ' + eligible, [a.id]))
  assert.equal(await check(), false)
  await pool.query('update attempts set final_score=90 where id=$1', [a.id])
  assert.equal(await check(), true)
  await pool.query("update assessments set verdict='uncertain' where attempt_id=$1 and rubric_item_id='risk'", [
    a.id,
  ])
  assert.equal(await check(), false)
})
