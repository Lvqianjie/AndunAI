import { Site } from './plant/world.js'
import { fixtures } from './plant/accessories.js'
import { instruments } from './plant/signals.js'
export const clock = (n: number) => new Date(1000 * (8 * 3600 + 43 * 60 + n)).toISOString().slice(11, 19)
const row = (shot: any) => ({
  ...Object.fromEntries(Object.entries(instruments).map(([id, v]) => [v[0], shot.values[id].value])),
  tick: shot.signal_time,
  time: clock(shot.signal_time).slice(0, 5),
  clock: clock(shot.signal_time),
  pump: shot.values['P-101A'].value ? 'A' : 'B',
})
export function state(data: any) {
  const signal = data.signal,
    r = row(signal)
  const alarms = Object.values<any>(signal.values)
    .filter((v) => v.level)
    .map((v) => ({
      tag: v.tag,
      name: v.level,
      ack: data.operations?.some((e) => e.payload.action === 'ack' && e.payload.tag === v.tag),
    }))
  return {
    row: r,
    rows: data.history?.map(row) ?? [r],
    time: r.time,
    activePump: r.pump,
    alarms,
    marking: !!data.materials[7],
    op: signal.values['FV-101'].value,
    offline: signal.values['GD-101'].value == null,
    beacon: alarms.find((x) => x.tag === 'GD-102') ? 2 : alarms.find((x) => x.tag === 'GD-101') ? 1 : 0,
  }
}
import { takeCanvas } from './gpu'
let parked: { key: string; site: any; expiry: number } | undefined
function clearParked() {
  if (!parked) return
  window.clearTimeout(parked.expiry)
  parked.site.dispose()
  parked = undefined
}
window.addEventListener('pagehide', clearParked)
export function mount(
  host: HTMLDivElement,
  mode: string,
  data: any,
  on: (k: string, v?: any) => void,
  readonly: boolean,
) {
  const key = readonly || !data.id ? '' : JSON.stringify([data.id, data.mode, mode, data.materials])
  if (!key || parked?.key !== key || parked?.site.r.getContext().isContextLost()) clearParked()
  const cached = parked
  parked = undefined
  const canvas: HTMLCanvasElement = cached?.site.canvas ?? takeCanvas()
  canvas.className = 'world'
  canvas.setAttribute('aria-label', '三维巡检场景')
  delete canvas.dataset.ready
  host.replaceChildren(canvas)
  const site: any = cached?.site ?? new Site(canvas, on)
  if (cached) {
    window.clearTimeout(cached.expiry)
    site.resume(on)
  } else fixtures(site, data.materials)
  site.switch(mode, 'A', state(data))
  if (!cached && mode === 'field') site.r.compile(site.factory.scene, site.cam)
  const observer = new ResizeObserver(() => site.resize())
  observer.observe(canvas)
  site.release = () => {
    observer.disconnect()
    if (!key) {
      site.dispose()
      return
    }
    clearParked()
    site.pause()
    site.release = null
    parked = { key, site, expiry: window.setTimeout(clearParked, 45000) }
  }
  site.update = (d: any) => {
    site.state = state(d)
    site.factory.set('A', site.state)
    site.measure()
    site.refresh = true
  }
  return site
}
