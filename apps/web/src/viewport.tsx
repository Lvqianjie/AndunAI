import React, { useRef, useState, useEffect, Suspense } from 'react'
import { preload } from './plant/parts.js'
import { mount, clock } from './scene'
import { stops, stations } from './plant/access.js'
import { channels } from './plant/signals.js'
import { devices, reading, type Tag } from '@andun/shared-schema'
import { Button } from '@andun/ui-kit'
const AssetViewer = React.lazy(() => import('./asset-viewer'))
export function Diagram({ data, choose }: any) {
  const s = data.signal.values
  const tile = (tag: string) => (
    <button key={tag} className={'meter ' + s[tag].alarm} onClick={() => choose(tag)}>
      {tag}
      <b>{reading(s[tag])}</b>
    </button>
  )
  const history = data.history ?? [data.signal]
  const pathFor = (tag: string, i: number) =>
    history
      .map((x, j) => {
        const value = x.values[tag].value
        if (value == null) return ''
        return (
          (j === 0 || history[j - 1].values[tag].value == null ? 'M' : 'L') +
          (j * 620) / Math.max(1, history.length - 1) +
          ' ' +
          (95 - Math.min(90, Math.max(0, (value - (i ? 0 : 0.15)) * (i ? 3.2 : 290))))
        )
      })
      .join(' ')
  return (
    <section className="diagram">
      <div className="row spread">
        <b>外输单元　PFD</b>
        <span>{clock(data.signal.signal_time)}</span>
      </div>
      <div className="pipes">
        <svg viewBox="0 0 620 150" preserveAspectRatio="none">
          <path stroke="#54c4b8" d="M32 34 H193 V77 H610 M32 114 H193 V77" fill="none" strokeWidth="5" />
          <path stroke="#e3ac51" d="M440 118 V77 H540" fill="none" strokeWidth="3" />
          <path fill="#54c4b8" d="m600 64 20 13-20 13z" />
        </svg>
        <div>
          {tile('LT-101')}
          {tile('LT-102')}
        </div>
        <div>
          {tile('PI-101A')}
          {tile('PI-101B')}
        </div>
        <div>
          {tile('PT-101')}
          {tile('FT-101')}
        </div>
        <div>
          {tile('FV-101')}
          {tile('GD-101')}
        </div>
      </div>
      <div className="row spread">
        <span>乙醇　→　外输</span>
        <span>PT-101　{data.limits?.map((v, i) => ['LL', 'L', 'H', 'HH'][i] + ' ' + v).join('　')}</span>
      </div>
      <svg className="trend" viewBox="0 0 620 100" preserveAspectRatio="none">
        {[20, 50, 80].map((v) => (
          <path key={v} d={'M0 ' + v + ' H620'} stroke="#354654" />
        ))}
        {['PT-101', 'FT-101'].map((tag, i) => (
          <path key={tag} stroke={i ? '#efbc6c' : '#65dbc9'} strokeWidth="2" fill="none" d={pathFor(tag, i)} />
        ))}
      </svg>
      <div className="row spread">
        <span className="teal">PT-101　0.15 – 0.46 MPa</span>
        <span className="amber">FT-101　0 – 28 m³/h</span>
        <span>最近 {history.length} 秒</span>
      </div>
    </section>
  )
}
export default function Viewport({
  data,
  choose,
  tool = 'none',
  mark,
  operate,
  pose,
  readonly = false,
  bridge,
  notify,
}: any) {
  const host = useRef<HTMLDivElement>(null),
    world = useRef<any>(),
    room = data.role === 'operator'
  const [asset, changeAsset] = useState('plant')
  const [message, say] = useState(''),
    [first, setFirst] = useState(true),
    [follow, setFollow] = useState(localStorage.getItem('etoh-follow') !== 'off'),
    [seated, sit] = useState(false),
    [camera, cam] = useState(1),
    [quality, qualitySet] = useState(localStorage.getItem('etoh-quality') ?? 'lite'),
    [assetOpen, showAsset] = useState(false)
  const [tag, setTag] = useState<Tag>(),
    [frame, framing] = useState(false),
    [error, fail] = useState(''),
    [retry, reload] = useState(0)
  const fresh = useRef({ choose, mark, data, notify })
  fresh.current = { choose, mark, data, notify }
  function select(t: Tag) {
    setTag(t)
    fresh.current.choose?.(t)
  }
  function seat(active: boolean) {
    world.current.sit(active)
    sit(active)
    world.current.clearInput()
  }
  function tune(q: string) {
    const p = world.current
    p.quality = q
    localStorage.setItem('etoh-quality', q)
    qualitySet(q)
    if (q === 'high' && !p.fb) p.screenFx()
    p.resize()
  }
  useEffect(() => {
    const site = world.current
    if (!site || !assetOpen) return
    const enabled = site.enabled
    site.clearInput()
    site.walk.stop()
    site.enabled = false
    site.paused = true
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') showAsset(false)
    }
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      site.paused = false
      site.enabled = enabled
      site.refresh = true
    }
  }, [assetOpen])
  useEffect(() => {
    if (!host.current) return
    let start = performance.now(),
      frames = 0,
      active = true
    preload()
      .then(() => {
        if (!active || !host.current) return
        const p = (world.current = mount(
          host.current,
          room ? 'room' : 'field',
          data,
          (kind, value) => {
            if (kind === 'frame') {
              if (bridge?.current) fresh.current.notify?.(bridge.current)
              const c = world.current?.canvas
              if (c) c.dataset.ready = 'true'
              if (world.current?.quality === 'high' && world.current.keys.size) {
                frames++
                if (performance.now() - start > 3000) {
                  if (frames < 65) tune('lite')
                  frames = 0
                  start = performance.now()
                }
              } else {
                frames = 0
                start = performance.now()
              }
            } else if (kind === 'mark') {
              const k = value.name.split(' ')[0].replace(/^T-/, 'LT-')
              if (bridge) return
              if (k in devices) select(k)
              fresh.current.mark?.({
                ...value,
                source_id: k in devices ? k : undefined,
                time: fresh.current.data.signal.signal_time,
              })
              say(value.name + '　' + value.reading)
            } else if (kind === 'miss') say(value)
            else if (kind === 'seat') seat(true)
            else if (kind === 'cam') setFirst(value)
            else if (kind === 'follow') setFollow(value)
            else if (kind === 'framed') framing(false)
            else if (kind === 'focus') {
              setFirst(true)
              select(value)
            }
          },
          readonly,
        ))
        if (bridge) {
          bridge.current = p
          p.canvas.onclick = () => {
            if (!p.enabled || p.mode !== 'field' || p.framing || document.pointerLockElement) return
            Promise.resolve(p.canvas.requestPointerLock?.()).catch(() => say('鼠标未锁定，可拖动转向'))
          }
        }
        if (readonly) p.enabled = false
        if (pose) p.restore(pose)
        if (room && (readonly || bridge)) seat(true)
      })
      .catch((e) => {
        if (active) fail('3D 画面加载失败，请确认浏览器支持 WebGL 2。' + String(e))
      })
    return () => {
      active = false
      world.current?.release()
      if (bridge) bridge.current = null
      world.current = undefined
    }
  }, [room, retry, data.id, data.mode, readonly])
  useEffect(() => {
    world.current?.update(data)
    if (pose) world.current?.restore(pose)
  }, [data.signal, pose])
  const instrument = { infrared: 'TT-101', vibration: 'VT-101', gas: tag === 'GD-102' ? 'GD-102' : 'GD-101' }[tool]
  const s = data.signal.values
  return (
    <div className={'sceneBlock ' + (bridge ? 'embedded' : '')}>
      <div className="row controls">
        {!readonly && (
          <>
            {room ? (
              <button onClick={() => seat(!seated)}>{seated ? '离开席位' : '进入监控席位'}</button>
            ) : (
              <>
                <select
                  aria-label="行进路线"
                  defaultValue=""
                  onChange={(e) => {
                    world.current.go(e.target.value)
                    e.target.value = ''
                  }}
                >
                  <option disabled value="">
                    沿通道行进
                  </option>
                  {stops.map((x) => (
                    <option key={x} value={x}>
                      {stations[x].name}
                    </option>
                  ))}
                </select>
                <button className="secondary" onClick={() => world.current.walk.stop()}>
                  停步
                </button>
                <button className="secondary" onClick={() => world.current.targetMeter()}>
                  对表 G
                </button>
                <button
                  className={frame ? '' : 'secondary'}
                  onClick={() => {
                    world.current.framing = !frame
                    framing(!frame)
                  }}
                >
                  框选取证
                </button>
              </>
            )}
            {!seated && (
              <>
                <button
                  className="secondary"
                  onClick={() => {
                    world.current.switchCam()
                    setFirst(!first)
                  }}
                >
                  {first ? '第一' : '第三'}人称 V
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    world.current.toggleFollow()
                    setFollow(!follow)
                  }}
                >
                  跟随{follow ? '开' : '关'} C
                </button>
              </>
            )}
          </>
        )}
        <button className="secondary" onClick={() => tune(quality === 'high' ? 'lite' : 'high')}>
          {quality === 'high' ? '高清' : '流畅'}
        </button>
        {data.mode === 'train' && (
          <button
            className="secondary"
            onClick={() => {
              changeAsset(room ? 'control' : 'plant')
              showAsset(true)
            }}
          >
            查看 V1.1 原始模型
          </button>
        )}
      </div>
      <div className={'viewport ' + (seated ? 'seated' : '')}>
        <div ref={host} style={{ width: '100%', height: '100%' }} />
        {error ? (
          <div className="hud">
            {error}
            <button
              onClick={() => {
                fail('')
                reload(retry + 1)
              }}
            >
              重试
            </button>
          </div>
        ) : seated ? (
          <div className="desk">
            <Diagram data={data} choose={select} />
            <div className="camera">
              <canvas id="livefeed" data-channel={camera} width="1024" height="576" />
              <div className="switches">
                {channels.map((c) => (
                  <button
                    className={camera === c.id ? '' : 'secondary'}
                    title={String(c.name)}
                    key={c.id}
                    onClick={() => cam(c.id)}
                  >
                    V{c.id}
                  </button>
                ))}
              </div>
              <div className="row">
                <span>{channels[camera - 1].name}</span>
                {!readonly && (
                  <Button
                    run={async () => {
                      const shot = await world.current.takeFeed(camera)
                      if (!shot) throw Error('该机位无有效画面')
                      mark({ shot, pose: world.current.pose(), name: 'V' + camera, time: data.signal.signal_time })
                      say('已引用 V' + camera)
                    }}
                  >
                    引用此帧
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="hud">
              {room ? '中控室' : '乙醇外输泵区'}　{clock(data.signal.signal_time)}
            </div>
            {!readonly && room && (
              <button className="seatPrompt" onClick={() => seat(true)}>
                点击显示屏进入监控席位　E
              </button>
            )}
            {!room && instrument && (
              <>
                <div className={'aim ' + tool} />
                <div className="toolRead">
                  {instrument}　{reading(s[instrument])}
                </div>
              </>
            )}
            {!room && tag && (
              <div className="device">
                <button onClick={() => setTag(undefined)}>×</button>
                <b>
                  {tag}　{devices[tag][0]}
                </b>
                <p>
                  工艺卡　{devices[tag][2]} {devices[tag][1]}
                </p>
                {reading(s[tag])}　{data.mode === 'train' ? '可记录当前观察' : ''}
              </div>
            )}
            {!readonly && (
              <div className="hint">{message || 'WASD 移动　拖动观察　滚轮缩放　Shift 或双击 W 跑动　空格跳跃'}</div>
            )}
          </>
        )}
      </div>
      {data.mode === 'train' && assetOpen && (
        <div className="assetViewModal" role="dialog" aria-modal="true" aria-label="V1.1 三维资产">
          <section>
            <header>
              <div>
                <b>乙醇外输 · V1.1 结构查看</b>
                <small>静态模型仅供训练观察，实时工况以实训台为准</small>
              </div>
              <nav className="row">
                {Object.entries({ plant: '外输泵区', control: '中控室', inspector: '安全员' }).map(([k, name]) => (
                  <button
                    key={k}
                    aria-pressed={asset === k}
                    className={asset === k ? '' : 'secondary'}
                    onClick={() => changeAsset(k)}
                  >
                    {name}
                  </button>
                ))}
              </nav>
              <button className="secondary" onClick={() => showAsset(false)}>
                关闭
              </button>
            </header>
            <Suspense fallback={<div className="skeleton">载入压缩模型…</div>}>
              <AssetViewer asset={asset} key={asset} />
            </Suspense>
          </section>
        </div>
      )}
      {room && operate && <Console data={data} operate={operate} select={select} />}
    </div>
  )
}
export function Console({ data, operate, select }: any) {
  const s = data.signal.values,
    [mode, set] = useState('AUTO'),
    [sp, target] = useState(0.31),
    [op, output] = useState(62),
    [show, toggle] = useState(false)
  const alarms = Object.values<any>(s).filter(
    (v) =>
      v.level ||
      data.history.some((x) => x.values[v.tag].level) ||
      data.operations.some((e) => e.payload.action === 'ack' && e.payload.tag === v.tag),
  )
  return (
    <section className="card console">
      <div>
        <b>报警记录</b>
        {alarms.length === 0 ? (
          <p>当前无报警</p>
        ) : (
          alarms.map((v) => {
            const ack = data.operations.findLast((e) => e.payload.action === 'ack' && e.payload.tag === v.tag)
            const active =
              !ack ||
              !v.level ||
              data.history.some((x) => x.signal_time > ack.signal_time && !x.values[v.tag].level)
            return (
              <div className="row" key={v.tag}>
                <button className="secondary" onClick={() => select(v.tag)}>
                  {v.tag} {v.level}
                </button>
                {v.level ? (
                  active ? (
                    <Button run={() => operate({ action: 'ack', tag: v.tag })}>确认</Button>
                  ) : (
                    '已确认'
                  )
                ) : (
                  '已消警'
                )}
              </div>
            )
          })
        )}
      </div>
      <div>
        <b>FV-101 调节　PV {reading(s['PT-101'])}</b>
        <div className="row">
          <select value={mode} onChange={(e) => set(e.target.value)}>
            <option>AUTO</option>
            <option>MAN</option>
          </select>
          {mode === 'AUTO' ? (
            <>
              SP
              <input
                aria-label="SP"
                type="number"
                step=".001"
                min=".28"
                max=".35"
                value={sp}
                onChange={(e) => target(+e.target.value)}
              />
            </>
          ) : (
            <>
              OP
              <input
                aria-label="OP"
                type="number"
                value={op}
                min="0"
                max="100"
                onChange={(e) => output(+e.target.value)}
              />
            </>
          )}
          <Button
            run={() => operate({ tag: 'FV-101', action: 'set_pid', mode, ...(mode === 'AUTO' ? { sp } : { op }) })}
          >
            写入
          </Button>
        </div>
      </div>
      <div>
        <button className={s['LSLL-101'].value ? 'green' : 'warning'} onClick={() => toggle(!show)}>
          LSLL-101　{reading(s['LSLL-101'])}
        </button>
        {show && (
          <div className="lock">
            状态 {s['LSLL-101'].value ? 'ON' : 'OFF'}　权限　核查<p>LT-101 ≤ 10%</p>
            {['restore', 'cut'].map((x) => (
              <Button
                key={x}
                kind={x === 'cut' ? 'warning' : ''}
                run={() => operate({ tag: 'LSLL-101', action: x })}
              >
                {x === 'cut' ? '切除' : '投入'}
              </Button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
