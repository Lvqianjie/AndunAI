import { z } from 'zod'
import { HeadBucketCommand, PutObjectCommand, GetObjectCommand, CreateBucketCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { app, admin, conflict, invalid, reject, audit, id } from './core'
import { client, Bucket, publicUrl, mediaSource } from './storage'
import { rows, one, tx, type Client } from '../../../packages/runtime/src/db'
import { env } from '../../../packages/runtime/src/env'
import { redis } from '../../../packages/runtime/src/queue'
import { listAssets, storeAsset, snapshot } from '../../../packages/runtime/src/knowledge'
import {
  asset,
  hashAsset,
  hashSet,
  warnings,
  regress,
  type Asset,
} from '../../../packages/skills-registry/src/managed'
import { digest } from '../../../packages/skills-registry/src/index'
import { validateCaseGraph } from '@andun/sim-engine'
const base = '/api/admin/kb/versions',
  url = base + '/:vid'
const revision = z.number().int().nonnegative()
const live = (c?: Client) => one("select * from kb_versions where status='published'", [], c)
async function version(req: any, c?: Client) {
  const v = await one('select * from kb_versions where id=$1' + (c ? ' for update' : ''), [req.params.vid], c)
  if (!v) reject(404, 'NOT_FOUND', '版本不存在')
  if (c && (v.status !== 'draft' || revision.parse(req.body.expected_version) !== v.revision)) conflict()
  return v
}
async function file(key: string) {
  const res = await client.send(new GetObjectCommand({ Bucket, Key: key }), {
    abortSignal: AbortSignal.timeout(5000),
  })
  if (!res.Body || !res.ContentLength || res.ContentLength > 5 * 1024 * 1024) invalid()
  return Buffer.from(await res.Body!.transformToByteArray())
}
async function checkPictures(assets: Asset[]) {
  const refs = assets.filter((a) => a.asset_type === 'visual_example')
  if (!refs.length) return false
  const checks = await Promise.all(
    refs.map(async (a) => {
      if (!a.media_url) return false
      if (a.media_url.startsWith('seed/')) return !!(await mediaSource(a.media_url))
      return 'knowledge/' + digest(await file(a.media_url)).slice(7) + '.webp' === a.media_url
    }),
  )
  return checks.every(Boolean)
}
app.get(base, admin, async () => rows('select * from kb_versions order by created_at desc'))
app.post(base, admin, async (req: any) =>
  tx(async (c) => {
    const x = z
      .object({
        version_code: z.string().regex(/^[a-zA-Z0-9_.-]{1,60}$/),
        summary: z.string().max(300).default(''),
      })
      .parse(req.body)
    const parent = await live(c)
    const v = await one(
      "insert into kb_versions(version_code,summary,status,created_by,base_id) values($1,$2,'draft',$3,$4) returning *",
      [x.version_code, x.summary, req.claims.sub, parent?.id],
      c,
    )
    if (parent) for (const a of await listAssets(parent.id, c)) await storeAsset(c, v.id, a)
    return v
  }),
)
app.get(url + '/assets', admin, async (req: any) => {
  const v = await version(req)
  return { version: v, assets: await listAssets(v.id) }
})
app.get(url + '/preview', admin, async (req: any) => {
  const a = (await listAssets((await version(req)).id)).find((x) => x.kb_ref === req.query.ref)
  if (!a?.media_url) return invalid()
  return { src: await mediaSource(a.media_url) }
})
app.post(url + '/uploads/presign', admin, async (req: any) => {
  const v = await version(req)
  if (v.status !== 'draft') conflict()
  const Key = 'staging/' + v.id + '/' + id() + '.jpg'
  try {
    await client.send(new HeadBucketCommand({ Bucket }))
  } catch (e: any) {
    if (e.$metadata?.httpStatusCode !== 404) throw e
    await client.send(new CreateBucketCommand({ Bucket }))
  }
  return {
    object_key: Key,
    url: await publicUrl(
      await getSignedUrl(client, new PutObjectCommand({ Bucket, Key, ContentType: 'image/jpeg' }), {
        expiresIn: 180,
      }),
      'PUT',
      180,
    ),
  }
})
for (const method of ['POST', 'DELETE', 'PATCH'] as const)
  app.route({
    method,
    url: url + '/assets',
    ...admin,
    handler: async (req: any) => {
      let a = method === 'DELETE' ? null : asset.parse(req.body)
      const ref = a?.kb_ref ?? z.string().parse(req.body.kb_ref)
      if (a && req.body.upload) {
        const key = z
          .string()
          .regex(/^staging\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/)
          .parse(req.body.upload)
        if (!key.startsWith('staging/' + req.params.vid + '/') || (await version(req)).status !== 'draft') reject()
        const { default: sharp } = await import('sharp')
        const bytes = await sharp(await file(key), { limitInputPixels: 20000000 })
          .rotate()
          .resize({ width: 1920, withoutEnlargement: true })
          .webp({ quality: 88 })
          .toBuffer()
        a.media_url = 'knowledge/' + digest(bytes).slice(7) + '.webp'
        await client.send(
          new PutObjectCommand({ Bucket, Key: a.media_url, Body: bytes, ContentType: 'image/webp' }),
        )
      }
      return tx(async (c) => {
        const v = await version(req, c)
        const existing = await one('select * from kb_assets where kb_version_id=$1 and kb_ref=$2', [v.id, ref], c)
        if (method === 'POST' ? !!existing : !existing) conflict()
        if (existing && existing.asset_type !== a?.asset_type && a) invalid()
        if (a?.media_url && !req.body.upload && a.media_url !== existing?.media_url) reject()
        if (existing) await c.query('delete from kb_assets where id=$1', [existing.id])
        if (a) await storeAsset(c, v.id, a)
        await c.query('update kb_versions set revision=revision+1 where id=$1', [v.id])
        return { revision: v.revision + 1, asset: a }
      })
    },
  })
async function compare(v: any, c?: Client) {
  const prod = await live(c)
  const [draft, original] = await Promise.all([listAssets(v.id, c), prod ? listAssets(prod.id, c) : []])
  const diff = [...new Set([...draft, ...original].map((a) => a.kb_ref))].flatMap((k) => {
    const before = original.find((a) => a.kb_ref === k),
      after = draft.find((a) => a.kb_ref === k)
    if (before && after && hashAsset(before) === hashAsset(after)) return []
    return [{ kb_ref: k, before, after }]
  })
  return {
    diff,
    revision: v.revision,
    stale: v.base_id !== prod?.id,
    warnings: warnings(draft),
    checks: regress(draft),
    hash: hashSet(draft),
  }
}
app.get(url + '/diff', admin, async (req: any) => compare(await version(req)))
app.post(url + '/publish', admin, async (req: any) => {
  const draft = await version(req)
  if (draft.status !== 'draft') conflict()
  const assets = await listAssets(draft.id)
  if (warnings(assets).length) reject(409, 'KB_GUARD_BLOCKED', '存在隔离误配或无效标注')
  if (!(await checkPictures(assets))) reject(409, 'KB_MEDIA_INVALID', '案例图校验未通过')
  const result = await tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(62711)')
    const v = await version(req, c),
      report = await compare(v, c)
    if (report.stale || report.hash !== req.body.hash || report.hash !== hashSet(assets)) conflict()
    if (report.warnings.length || report.checks.some((x) => !x.ok))
      reject(409, 'KB_GUARD_BLOCKED', '隔离或回归校验未通过')
    await c.query("update kb_versions set status='archived' where status='published'")
    await c.query(
      "update kb_versions set status='published',published_by=$2,published_at=now(),content_hash=$3 where id=$1",
      [v.id, req.claims.sub, report.hash],
    )
    return { kb_version: v.version_code, kb_content_hash: report.hash, checks: report.checks }
  })
  await audit(req, 'publish', 'knowledge', draft.id, result)
  return result
})
app.get('/api/admin/health/preflight', admin, async () => preflight())
export async function preflight() {
  const probes = {
    PostgreSQL: async () => !!(await one('select 1')),
    Redis: async () => (await redis.ping()) === 'PONG',
    MinIO: async () =>
      !!(await client.send(new HeadBucketCommand({ Bucket }), { abortSignal: AbortSignal.timeout(4000) })),
    AI: async () => {
      if (!env.DEEPSEEK_API_KEY) return false
      const cfg = (await one('select config from settings where id=1')).config
      if (!cfg.skills.includes('grader') || cfg.daily_tokens <= 0) return false
      const res = await fetch(env.DEEPSEEK_BASE_URL.replace(/\/+$/, '') + '/models', {
        headers: { Authorization: 'Bearer ' + env.DEEPSEEK_API_KEY },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      })
      return res.ok && (await res.json()).data?.some((x) => x.id === cfg.model)
    },
    kb_version: async () => {
      const s = await snapshot()
      return !warnings(s.assets).length && regress(s.assets).every((x) => x.ok) && s.version
    },
    案例图: async () => checkPictures((await snapshot()).assets),
    无头试跑: async () => {
      const all = await rows(
        "select schema_json,override_json from case_versions v left join variant_patches p on p.base_case_version_id=v.id and p.status='published' where v.status='published'",
      )
      return (
        !!all.length &&
        all.every(
          (x) => validateCaseGraph(x.schema_json).ok && validateCaseGraph(x.schema_json, x.override_json ?? {}).ok,
        )
      )
    },
  }
  const checks = await Promise.all(
    Object.entries(probes).map(async ([name, run]) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        const result = await Promise.race([
          run(),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(false), 6500)
          }),
        ])
        return { name, ok: !!result, value: typeof result === 'string' ? result : undefined }
      } catch {
        return { name, ok: false }
      } finally {
        clearTimeout(timer)
      }
    }),
  )
  return { ok: checks.every((x) => x.ok), checks }
}
