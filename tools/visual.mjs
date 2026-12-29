import sharp from 'sharp'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import jobs from './visual-prompts.json' with { type: 'json' }
const { IMAGE_API_BASE: base, IMAGE_API_KEY: key, IMAGE_MODEL: model } = process.env
const local = process.argv[2]
const out = 'apps/web/public/visual'
async function request(job) {
  if (!base || !model || !key) throw Error('IMAGE_API_BASE / IMAGE_API_KEY / IMAGE_MODEL required')
  const url = new URL(base)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('HTTPS origin required')
  url.pathname = (url.pathname.replace(/\/+$/, '') || '/v1') + '/images/generations'
  const response = await fetch(url, {
    redirect: 'error',
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: job.prompt,
      size: job.width === 1920 ? '2048x1152' : '1536x1152',
      n: 1,
      response_format: 'b64_json',
    }),
    signal: AbortSignal.timeout(300000),
  }).catch(() => null)
  if (!response?.ok) throw Error('IMAGE_REQUEST_FAILED ' + (response?.status ?? 'NETWORK'))
  const data = await response.json().catch(() => null)
  if (!data?.data?.[0]?.b64_json) throw Error('NO_IMAGE_DATA')
  return Buffer.from(data.data[0].b64_json, 'base64')
}

for (const job of jobs) {
  const { name, width, height, kb } = job
  console.log('Creating', name)
  const bytes = local ? await readFile(resolve(local, name + '.png')) : await request(job)
  let output
  for (let quality = 93; quality >= 45; quality -= 4) {
    output = await sharp(bytes).resize(width, height, { fit: 'cover' }).webp({ quality, effort: 5 }).toBuffer()
    if (output.length <= kb * 1000) break
  }
  if (output.length > kb * 1000) throw Error(name + ' exceeds budget')

  const f = resolve(out, name + '.webp')
  await mkdir(dirname(f), { recursive: true })
  await writeFile(f, output)
  console.log(name, output.length)
}
