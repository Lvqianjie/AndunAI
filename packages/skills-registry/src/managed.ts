import { z } from 'zod'
import { devices, hazards, job } from '@andun/shared-schema'
import { budget, digest, select, paths, type Audience, type Selection } from './index'
const ref = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_./#-]{0,159}$/)
const coord = z.number().min(0).max(1)
export const annotation = z.object({
  box: z
    .tuple([coord, coord, coord.positive(), coord.positive()])
    .refine(([x, y, w, h]) => x + w <= 1.00001 && y + h <= 1.00001),
  tag: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(600),
  standard_ref: ref,
  redline: z.string().optional(),
})
export const asset = z.object({
  kb_ref: ref,
  asset_type: z.enum([
    'regulation',
    'standard',
    'process_card',
    'sop',
    'hazard_case',
    'visual_example',
    'question',
    'answer_key',
    'rubric',
  ]),
  title: z.string().trim().min(1).max(180),
  content_text: z.string().max(8000).default(''),
  media_url: z
    .string()
    .regex(/^(seed\/(images|course|rendered)\/[\w-]+\.(png|jpg)|knowledge\/[a-f0-9]{64}\.webp)$/)
    .nullable()
    .default(null),
  annotations_json: z.array(annotation).max(32).default([]),
  case_codes: z.array(ref).default(['ethanol_export']),
  device_tags: z.array(z.string().refine((t) => Object.hasOwn(devices, t))).default([]),
  hazard_tags: z.array(hazards.or(z.literal('cold_start'))).default([]),
  applicable_roles: z.array(job).min(1).default(['operator', 'safety']),
  allow_in_coach: z.boolean().default(false),
  allow_in_exam: z.boolean().default(false),
  allow_in_grader: z.boolean().default(true),
})
export type Asset = z.infer<typeof asset>
export type Snapshot = { version: string; hash: string; assets: Asset[] }
export const hashAsset = (a: Asset) => digest(JSON.stringify(asset.parse(a)))
export const hashSet = (assets: Asset[]) =>
  digest(
    JSON.stringify(assets.map((a) => [a.kb_ref, hashAsset(a)]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  )
const restricted = (a: Asset) =>
  ['rubric', 'answer_key', 'hazard_case', 'visual_example', 'question'].includes(a.asset_type) ||
  /^(rubric|answer_key|hazards|visual|question)[/#.]/i.test(a.kb_ref)
export function warnings(assets: Asset[]) {
  const clauses = new Set(
    assets
      .filter((a) => !restricted(a) || a.asset_type === 'hazard_case')
      .map((a) => a.kb_ref),
  )
  return assets.flatMap((a) => {
    const issues: string[] = []
    if (rubricRefs.includes(a.kb_ref) && a.asset_type !== 'rubric') issues.push('评分细则的类型不匹配')
    if (restricted(a) && (a.allow_in_coach || a.allow_in_exam)) issues.push('敏感资产禁止开放给助教或考试')
    if (a.asset_type === 'visual_example') {
      if (!a.media_url || !a.annotations_json.length) issues.push('需上传图片并完成标注')
      if (a.annotations_json.some((o) => !clauses.has(o.standard_ref))) issues.push('标注缺少有效关联条款')
    } else if (!a.content_text.trim() || a.media_url || a.annotations_json.length)
      issues.push('正文为空或包含图片字段')
    return issues.map((reason) => ({ kb_ref: a.kb_ref, reason }))
  })
}
export const rubricRefs = ['rubric/clue', 'rubric/duty', 'rubric/risk']
export function extract(snapshot: Snapshot, c: Selection, a: Audience) {
  const keys = [...select(c, a), ...(a === 'grader' ? rubricRefs : [])],
    parts: string[] = [],
    refs: string[] = []
  const matches = (tags: string[], seen: string[]) => !tags.length || tags.some((t) => seen.includes(t))
  const ordered = snapshot.assets
    .filter(
      (x) =>
        x.asset_type !== 'visual_example' &&
        x.applicable_roles.includes(c.role) &&
        matches(x.case_codes, [c.case_code]) &&
        matches(x.device_tags, c.tags) &&
        matches(x.hazard_tags, c.hazards) &&
        (a === 'grader'
          ? x.allow_in_grader
          : x.allow_in_coach && !restricted(x) && (c.mode !== 'exam' || x.allow_in_exam)),
    )
    .sort((x, y) => (x.kb_ref < y.kb_ref ? -1 : 1))
  const seed = Object.values(paths)
  for (const item of [
    ...ordered.filter((x) => keys.includes(x.kb_ref)),
    ...ordered.filter((x) => !keys.includes(x.kb_ref) && !seed.includes(x.kb_ref.split('#')[0])),
  ]) {
    const part = '[' + item.kb_ref + '] ' + item.content_text
    if (Buffer.byteLength([...parts, part].join('\n')) > budget) continue
    refs.push(item.kb_ref)
    parts.push(part)
  }
  const content = parts.join('\n')
  return {
    content,
    refs,
    hash: snapshot.hash,
    version: snapshot.version,
    budget_upper_bound: Buffer.byteLength(content),
  }
}
export function regress(assets: Asset[]) {
  const snap = { assets, version: 'draft', hash: hashSet(assets) }
  const scenarios: [Selection['role'], Selection['mode'], Audience, string[], string[]][] = [
    ['operator', 'train', 'coach', ['LSLL-101'], ['interlock']],
    ['safety', 'train', 'coach', ['GD-101', 'PI-101A'], ['safety_accessory']],
    ['safety', 'exam', 'coach', ['FL-101'], ['leak']],
    ['safety', 'train', 'grader', ['P-101B', 'FL-101'], ['cold_start', 'leak']],
    ['operator', 'exam', 'grader', ['PT-101', 'L-101'], ['design_mismatch']],
  ]
  return scenarios.map(([role, mode, audience, tags, hazards]) => {
    const c: Selection = { role, mode, tags, hazards, case_code: 'ethanol_export' }
    const r = extract(snap, c, audience)
    const required = mode === 'exam' && audience === 'coach' ? [paths.reg + '#records'] : select(c, audience)
    if (audience === 'grader') required.push(...rubricRefs)
    const missing = required.filter((k) => !r.refs.includes(k))
    const exposed = assets.some(
      (i) =>
        r.refs.includes(i.kb_ref) &&
        audience === 'coach' &&
        (restricted(i) || (mode === 'exam' && !i.allow_in_exam)),
    )
    return {
      role,
      mode,
      audience,
      tags,
      missing,
      ok: !missing.length && !exposed && r.budget_upper_bound <= budget,
    }
  })
}
