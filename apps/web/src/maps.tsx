import React, { useState } from 'react'
import layout from './config/map-layout.json'
import { reading } from '@andun/shared-schema'
const asset = (url: string) => new URL('.' + url, document.baseURI).href
export const nodes = layout.nodes.map((n) => ({ ...n, equip_thumb: asset(n.equip_thumb) }))
export const at = (p: number[]) => ({ left: p[0] * 100 + '%', top: p[1] * 100 + '%' })
export function Plane({ large, select, tag, pose, done = [], trail = [], heat }: any) {
  const [filter, set] = useState('')
  const [x, z, angle] = pose ?? []
  const anchors = pose
    ? nodes.map((n) => {
        const dx = x - n.three_pos[0],
          dz = z - n.three_pos[2]
        return {
          weight: 1 / (0.4 + dx * dx + dz * dz) ** 2,
          pos: [n.minimap_xy[0] + dx / 38, n.minimap_xy[1] + dz / 38],
        }
      })
    : []
  const total = anchors.reduce((s, p) => s + p.weight, 0)
  const position = pose
    ? [0, 1].map((i) =>
        Math.max(0.04, Math.min(0.96, anchors.reduce((s, p) => s + p.pos[i] * p.weight, 0) / total)),
      )
    : []
  const route = trail.map((t) => nodes.find((n) => n.tag === t)?.minimap_xy).filter(Boolean)
  const peak = Math.max(1, ...Object.values<number>(heat ?? {}))
  return (
    <div className={large ? 'fullmap' : 'compactmap'}>
      {large && (
        <div className="row">
          <h2>厂区平面图</h2>
          <select aria-label="筛选区域" onChange={(e) => set(e.target.value)}>
            <option value="">全部区域</option>
            {layout.zones.map((z) => (
              <option value={z.id} key={z.id}>
                {z.label}
              </option>
            ))}
          </select>
          <button onClick={() => select()}>收起 M</button>
        </div>
      )}
      <div className="plane" style={{ backgroundImage: 'url(' + asset(layout.assets.minimap_base) + ')' }}>
        {route.length > 1 && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline
              points={route.map((p) => p.map((x) => x * 100).join(',')).join(' ')}
              stroke="#24ecbd"
              strokeWidth=".55"
              fill="none"
            />
          </svg>
        )}
        {nodes
          .filter((n) => !filter || n.zone === filter)
          .map((n) => {
            const count = heat?.[n.tag],
              checked = done.includes(n.tag)
            if (heat && !count) return null
            return (
              <button
                key={n.tag}
                title={n.tag + ' ' + n.label}
                className={
                  'pin ' + (checked ? 'checked ' : '') + (tag === n.tag ? 'selected ' : '') + (heat ? 'heat' : '')
                }
                style={{
                  ...at(n.minimap_xy),
                  ...(heat
                    ? {
                        background: 'rgba(237,70,25,' + (0.3 + (0.7 * count) / peak) + ')',
                        boxShadow: '0 0 ' + (10 + (count / peak) * 28) + 'px #ff563b',
                      }
                    : {}),
                }}
                onClick={() => select?.(large ? n.tag : undefined)}
              >
                {heat ? count : checked ? '✓' : ''}
              </button>
            )
          })}
        {pose && (
          <i
            className="cone"
            style={{ ...at(position), transform: 'translate(-50%,-50%) rotate(' + -angle + 'rad)' }}
          />
        )}
      </div>
      {large && (
        <aside>
          {nodes
            .filter((n) => !filter || n.zone === filter)
            .map((n) => (
              <button key={n.tag} onClick={() => select(n.tag)}>
                {done.includes(n.tag) ? '✓ ' : ''}
                {n.tag}　{n.label}
              </button>
            ))}
        </aside>
      )}
    </div>
  )
}
const labels: Record<string, number[]> = {
  'LT-101': [0.13, 0.32],
  'LT-102': [0.735, 0.39],
  'PI-101A': [0.385, 0.31],
  'PI-101B': [0.54, 0.35],
  'PT-101': [0.885, 0.51],
  'FT-101': [0.805, 0.245],
  'GD-101': [0.395, 0.84],
  'GD-102': [0.895, 0.817],
  'LSLL-101': [0.14, 0.72],
  'FV-101': [0.726, 0.8],
  'P-101A': [0.301, 0.729],
  'P-101B': [0.532, 0.88],
}
export function Process({ data, tag, select, focus }: any) {
  const point = nodes.find((n) => n.tag === tag)
  const center = focus && point ? point.pfd_xy : [0.5, 0.5]
  const signals = data.signal.values
  const active = signals['FT-101'].value > 0
  return (
    <div
      className="process"
      style={{
        transform:
          'translate(' +
          (0.5 - center[0]) * 43 +
          '%,' +
          (0.5 - center[1]) * 48 +
          '%) scale(' +
          (focus ? 1.18 : 1) +
          ')',
        backgroundImage: 'url(' + asset(layout.assets.pfd_base) + ')',
      }}
    >
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {layout.pipes.map((p) => (
          <polyline
            key={p.id}
            points={p.points_pfd.map((q) => q.map((x) => x * 1000).join(',')).join(' ')}
            fill="none"
            stroke={p.color}
            strokeWidth="4"
            className={active && (p.id !== 'standby' || signals['P-101B'].value) ? 'flow' : 'quiet'}
          />
        ))}
        {nodes.map(
          (n) =>
            labels[n.tag] && (
              <line
                key={n.tag}
                x1={n.pfd_xy[0] * 1000}
                y1={n.pfd_xy[1] * 1000}
                x2={labels[n.tag][0] * 1000}
                y2={labels[n.tag][1] * 1000}
                stroke="#9abacc"
                strokeWidth="1.1"
              />
            ),
        )}
      </svg>
      {nodes.map((n) => {
        const s = signals[n.tag],
          pos = labels[n.tag]
        return (
          <React.Fragment key={n.tag}>
            <button
              title={n.tag + ' ' + n.label}
              className={'spot ' + (tag === n.tag ? 'lit' : '')}
              style={at(n.pfd_xy)}
              onClick={() => select(n.tag)}
            />
            {pos && (
              <button
                onClick={() => select(n.tag)}
                style={at(pos)}
                className={
                  'meter ' +
                  (s.value == null ? 'lost' : n.tag === 'LSLL-101' && !s.value ? 'critical' : s.alarm) +
                  ' ' +
                  (tag === n.tag ? 'lit' : '')
                }
              >
                {n.tag}　{s.level}
                <b>{n.tag.startsWith('P-') && s.value != null ? (s.value ? '运行' : '备用') : reading(s)}</b>
              </button>
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}
