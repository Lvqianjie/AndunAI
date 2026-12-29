import assert from 'node:assert/strict'
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { compileCase, ethanol, getSignalsAt, winter } from '@andun/sim-engine'
import { devices } from '@andun/shared-schema'
import layout from '../apps/web/src/config/map-layout.json'
import jobs from './visual-prompts.json'
const unit = z.number().min(0).max(1),
  xy = z.tuple([unit, unit]),
  xyz = z.array(z.number().finite()).length(3)
const key = z.string().regex(/^[a-z_]+$/)
z.object({
  version: z.literal('1.0'),
  assets: z
    .object({
      pfd_base: z.literal('/visual/pfd-isometric-base.webp'),
      minimap_base: z.literal('/visual/minimap-topdown.webp'),
    })
    .strict(),
  zones: z.array(
    z
      .object({
        id: key,
        label: z.enum(['储罐区', '外输泵房', '管廊带']),
        minimap_bounds: z.array(unit).length(4),
      })
      .strict(),
  ),
  nodes: z.array(
    z
      .object({
        tag: z.string(),
        label: z.string(),
        zone: key,
        pfd_xy: xy,
        minimap_xy: xy,
        three_pos: xyz,
        three_preset: z.object({ pos: xyz, target: xyz }).strict(),
        equip_thumb: z.string(),
      })
      .strict(),
  ),
  pipes: z.array(
    z
      .object({
        id: key,
        medium: z.literal('ethanol'),
        color: z.literal('#22C55E'),
        points_pfd: z.array(xy).min(2),
      })
      .strict(),
  ),
})
  .strict()
  .parse(layout)
for (const v of [{}, winter])
  assert.deepEqual(
    layout.nodes.map((n) => n.tag).sort(),
    Object.keys(getSignalsAt(compileCase(ethanol, v), 0, 0).values).sort(),
  )
for (const n of layout.nodes) {
  assert.equal(n.label, devices[n.tag][0])
  assert(
    n.equip_thumb.startsWith('/visual/equip/') &&
      jobs.some((j) => n.equip_thumb === '/visual/' + j.name + '.webp'),
  )
  const [x, y, w, h] = layout.zones.find((z) => z.id === n.zone)!.minimap_bounds
  assert(n.minimap_xy[0] >= x && n.minimap_xy[0] <= x + w && n.minimap_xy[1] >= y && n.minimap_xy[1] <= y + h)
  assert.deepEqual(n.three_pos, n.three_preset.target)
}
const sw = await readFile('apps/web/public/sw.js', 'utf8')
let bytes = 0
for (const j of jobs) {
  const file = 'visual/' + j.name + '.webp'
  const buf = await readFile('apps/web/public/' + file)
  assert.deepEqual(buf, await readFile('apps/web/dist/' + file))
  const m = await sharp(buf).metadata()
  assert(
    sw.includes(file) &&
      m.format === 'webp' &&
      m.width === j.width &&
      m.height === j.height &&
      buf.length <= j.kb * 1000,
    file,
  )
  bytes += buf.length
}
assert(bytes <= 2200000 && jobs.length === 7)
console.log({ mapped: layout.nodes.length, bytes })
