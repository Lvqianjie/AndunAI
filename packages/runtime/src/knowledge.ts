import {
  asset,
  hashAsset,
  hashSet,
  regress,
  warnings,
  type Asset,
  type Snapshot,
} from '../../skills-registry/src/managed'
import { paths, readSkill } from '../../skills-registry/src/index'
import { criteria } from '../../sim-engine/src/case'
import { one, rows, type Client } from './db'
export const listAssets = async (id: string, c?: Client) =>
  zAssets(await rows('select * from kb_assets where kb_version_id=$1 order by kb_ref', [id], c))
function zAssets(data: any[]) {
  return data.map((d) => {
    const a = asset.parse(d)
    if (d.content_hash !== hashAsset(a)) throw Error('KB_ASSET_INTEGRITY')
    return a
  })
}
export async function storeAsset(c: Client, id: string, a: Asset) {
  const data = { ...a, content_hash: hashAsset(a) }
  const keys = Object.keys(data)
  await c.query(
    'insert into kb_assets(kb_version_id,' +
      keys.join(',') +
      ') values($1,' +
      keys.map((_, i) => '$' + (i + 2)).join(',') +
      ')',
    [id, ...Object.values(data).map((v, i) => (keys[i] === 'annotations_json' ? JSON.stringify(v) : v))],
  )
}
export async function snapshot(id?: string): Promise<Snapshot> {
  const v = await one(
    'select * from kb_versions where ' + (id ? "id=$1 and status<>'draft'" : "status='published'"),
    id ? [id] : [],
  )
  if (!v) throw Error('KB_VERSION_MISSING')
  const assets = await listAssets(v.id)
  if (hashSet(assets) !== v.content_hash) throw Error('KB_VERSION_INTEGRITY')
  return { assets, hash: v.content_hash, version: v.version_code }
}
export async function seedKnowledge(c: Client, admin: string) {
  if (await one("select 1 from kb_versions where status='published'", [], c)) return
  const manifest = JSON.parse(await readSkill('kb/manifest.json'))
  const assets: Asset[] = []
  for (const [key, file] of Object.entries(paths)) {
    const raw = await readSkill('kb/' + file)
    for (const part of raw.split(/^## /m).slice(1)) {
      const [section, ...lines] = part.trim().split(/\r?\n/)
      assets.push(
        asset.parse({
          kb_ref: file + '#' + section,
          title: raw.split('\n')[0].slice(2).trim() + ' · ' + section,
          content_text: lines.join(' '),
          asset_type: { reg: 'regulation', std: 'standard', process: 'process_card', cases: 'hazard_case' }[key],
          allow_in_coach: key !== 'cases',
          allow_in_exam: section === 'records',
          applicable_roles: section === 'desk' ? ['operator'] : section === 'field' ? ['safety'] : undefined,
        }),
      )
    }
  }
  for (const group of ['images', 'course', 'rendered']) {
    const info = JSON.parse(await readSkill('kb/visual-examples/' + group + '/annotation.json'))
    for (const s of info.samples)
      assets.push(
        asset.parse({
          kb_ref: 'visual/' + group + '/' + s.image,
          asset_type: 'visual_example',
          title: s.objects[0].tag + ' · ' + s.image,
          media_url: 'seed/' + group + '/' + s.image,
          device_tags: [...new Set(s.objects.flatMap((o) => o.tag.split(' / ')))],
          annotations_json: s.objects,
          allow_in_grader: false,
        }),
      )
  }
  for (const r of criteria)
    assets.push(
      asset.parse({
        kb_ref: 'rubric/' + r.id,
        asset_type: 'rubric',
        title: '评分细则 · ' + r.id,
        content_text: r.text,
      }),
    )
  assets.push(
    asset.parse({
      kb_ref: 'question/inspect',
      asset_type: 'question',
      title: '乙醇泵区巡检',
      content_text: '请提交观察记录、判断依据与本岗位的处置建议。',
      allow_in_grader: false,
    }),
  )
  assets.push(
    asset.parse({
      kb_ref: 'answer_key/inspect',
      asset_type: 'answer_key',
      title: '巡检研判依据',
      content_text:
        '以记录的位号、现场现象或有效读数为依据，独立核实，区分观察和推断，按岗位权限报告并说明复判理由。',
    }),
  )
  if (warnings(assets).length || regress(assets).some((r) => !r.ok))
    throw Error(JSON.stringify([warnings(assets), regress(assets)]))
  const v = await one(
    "insert into kb_versions(version_code,status,summary,created_by) values($1,'draft','乙醇外输 · 首版教学资产',$2) returning id",
    [manifest.version, admin],
    c,
  )
  for (const a of assets) await storeAsset(c, v.id, a)
  await c.query(
    "update kb_versions set status='published',content_hash=$2,published_by=$3,published_at=now() where id=$1",
    [v.id, hashSet(assets), admin],
  )
  await c.query('update attempts set kb_version_id=$1 where kb_version_id is null', [v.id])
}
