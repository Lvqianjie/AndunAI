import React, { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import {
  Shell,
  State,
  Empty,
  Button,
  api,
  post,
  headers,
  go,
  useData,
  nowId,
  roleName,
  date,
  Gallery,
  msg,
} from '@andun/ui-kit'
import { devices, kinds, labels, reading, type Tag } from '@andun/shared-schema'
import './base.css'
import { Volume2, VolumeX, Eye, Thermometer, AudioLines, RadioTower, Sparkles, ArrowRight } from 'lucide-react'
import { nodes, Plane, Process } from './maps'
import { pendingFor, stash, remove } from './offline'
import { useSound } from './sound'
import './hud.css'
import { warmContext } from './gpu'
warmContext()
const Control = lazy(() => import('./viewport').then((m) => ({ default: m.Console })))
const preloadView = () =>
  import('./viewport')
    .then(() => import('./plant/parts.js'))
    .then((m) => m.preload())
    .catch(() => undefined)
window.addEventListener(
  'pointerover',
  () => {
    void preloadView()
  },
  { once: true },
)
const View = lazy(() => import('./viewport'))
const prefix = 'student/attempts/'
const tagName = (tag: string) => devices[tag]?.[0] ?? tag
async function start(task_id: string, role: string, variant = false) {
  const a = await post('student/attempts', { task_id, role, variant })
  go('workstation/' + role + '/' + a.id)
}
function summary(list: any[]) {
  const recent = list?.filter((a) => a.mode === 'train' && a.ai_status === 'completed').slice(0, 5)
  if (!recent?.length) return '完成一次训练后，可在这里查看基于评阅结果的能力分析。'
  const traits = { clue: '识别线索', verify: '独立核实', risk: '判断风险', duty: '岗位职责', review: '复判依据' }
  const weakest = Object.keys(traits)
    .map((k) => ({ k, n: recent.filter((a) => a.hits?.includes(k)).length }))
    .sort((a, b) => a.n - b.n)[0]
  return (
    '最近 ' +
    recent.length +
    ' 次有效评阅中，' +
    traits[weakest.k] +
    '达标 ' +
    weakest.n +
    ' 次。' +
    (weakest.n < recent.length ? '建议重点练习这一项。' : '五项能力均已达标。')
  )
}
function Tasks() {
  useEffect(() => {
    void preloadView()
  }, [])
  const q = useData('student/tasks'),
    [filter, set] = useState('all'),
    [code, input] = useState(''),
    [active, find] = useState('')
  const profile = useData('student/profile')
  const current =
    q.data?.find((t) => t.mode === 'train' && t.attempts.some((a) => a.status === 'in_progress')) ??
    q.data?.find((t) => t.mode === 'train')
  const ongoing = current?.attempts.find((a) => a.status === 'in_progress')
  const preferred = ongoing?.role ?? profile.data?.find((a) => a.mode === 'train')?.role ?? 'safety'
  const tasks = q.data?.filter((t) =>
    active
      ? t.id === active
      : filter === 'all' ||
        filter === t.mode ||
        (filter === 'done' && t.attempts.some((x) => x.status !== 'in_progress')),
  )
  return (
    <>
      {current && (
        <section className="hero">
          <strong>
            <Sparkles size={18} /> 安盾助教 · 学习建议
          </strong>
          <h2>
            {current.title}　/　{roleName(preferred)}
          </h2>
          <p>{summary(profile.data)}</p>
          <div className="row">
            <Button run={() => start(current.id, preferred)}>
              {ongoing ? '继续实训' : '一键开练'}
              <ArrowRight size={17} />
            </Button>
            <Button
              kind="secondary"
              run={async () => {
                sessionStorage.setItem('radio', 'on')
                await start(current.id, preferred)
              }}
            >
              进入助教频道
            </Button>
          </div>
        </section>
      )}
      <div className="row spread">
        <h1>我的任务</h1>
        <div className="row">
          <input placeholder="输入六位任务码" value={code} onChange={(e) => input(e.target.value)} maxLength={6} />
          <Button
            run={async () => {
              const r = await post('student/tasks/join', { task_code: code })
              find(r.task_id)
              q.refresh()
            }}
          >
            加入任务
          </Button>
        </div>
      </div>
      <div className="tabs row">
        {Object.entries({ all: '全部', learn: '学 · 工艺卡', train: '训练', exam: '考试', done: '已完成' }).map(
          ([k, v]) => (
            <button
              key={k}
              className={!active && filter === k ? '' : 'secondary'}
              onClick={() => {
                find('')
                set(k)
              }}
            >
              {v}
            </button>
          ),
        )}
      </div>
      {filter === 'learn' && !active ? (
        <section className="card">
          <h2>乙醇外输 · 工艺卡</h2>
          <table>
            <tbody>
              {nodes.map((n) => (
                <tr key={n.tag}>
                  <td>{n.tag}</td>
                  <td>{n.label}</td>
                  <td>{devices[n.tag][2]}</td>
                  <td>{devices[n.tag][1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <State query={q}>
          <div className="cards">
            {tasks?.length === 0 && <Empty text="暂无任务，可输入任务码加入" />}
            {tasks?.map((t) => (
              <section className="card task" key={t.id}>
                <div className="row spread">
                  <span className={'tag ' + t.mode}>{t.mode === 'exam' ? '考试' : '训练'}</span>
                  <small>
                    {t.class_name}　{t.course}
                  </small>
                </div>
                <h2>{t.title}</h2>
                <p>截止时间　{date(t.end_at)}</p>
                <div className="pair">
                  {['safety', 'operator'].map((role) => {
                    const prev = t.attempts.find((a) => a.role === role),
                      done = prev && prev.status !== 'in_progress'
                    return (
                      <div key={role}>
                        <img src={role === 'safety' ? './patrol.jpg' : './control.jpg'} />
                        <h3>{roleName(role)}</h3>
                        <div className="row">
                          {(!done || t.mode === 'train') && (
                            <Button run={() => start(t.id, role)}>
                              {!prev ? '开始任务' : done ? '再练一次' : '继续作答'}
                            </Button>
                          )}
                          {done && (
                            <button className="secondary" onClick={() => go('report/' + prev.id)}>
                              查看结果
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        </State>
      )}
      <section className="card">
        <h3>最近记录</h3>
        <State query={profile}>
          {profile.data?.length ? (
            profile.data.slice(0, 3).map((a) => (
              <div key={a.id} className="row spread">
                <span>
                  {a.title}　{roleName(a.role)}　{date(a.submitted_at)}
                </span>
                <button className="secondary" onClick={() => go('report/' + a.id)}>
                  查看结果
                </button>
              </div>
            ))
          ) : (
            <Empty text="还没有交卷记录" />
          )}
        </State>
      </section>
    </>
  )
}
function listen(path: string, send: (m: any) => void, error: (s: string) => void) {
  const controller = new AbortController()
  fetchEventSource('./api/' + path + '/events/stream', {
    headers: headers(),
    signal: controller.signal,
    openWhenHidden: true,
    onmessage(e) {
      if (e.data) send({ type: e.event, ...JSON.parse(e.data) })
    },
    onerror(e) {
      throw e
    },
    onclose() {
      throw Error('事件连接中断')
    },
  }).catch(() => {
    if (!controller.signal.aborted) error('事件连接中断，请重连')
  })
  return () => controller.abort()
}
const initial = { judgment: '', reason: '', action: '' }
function Work({ id }: any) {
  const path = prefix + id,
    q = useData(path)
  if (!q.data) return <State query={q} />
  if (q.data.status !== 'in_progress') {
    go('report/' + id)
    return null
  }
  return <Active initialData={q.data} path={path} />
}
function Active({ initialData, path }: any) {
  const [data, set] = useState(initialData),
    [err, fail] = useState(''),
    [tag, select] = useState<Tag>(data.role === 'operator' ? 'PT-101' : 'PI-101A'),
    [method, check] = useState(data.role === 'operator' ? 'dcs_trend' : 'visual'),
    [hazard, categorize] = useState('process_param'),
    [note, noteSet] = useState(''),
    [tool, equip] = useState('none'),
    [capture, mark] = useState<any>(),
    [draft, edit] = useState(initial),
    [coach, tell] = useState(data.reply?.body?.text ?? data.reply?.body?.error_code ?? ''),
    [busy, lock] = useState(false),
    [refresh, retry] = useState(0),
    [hint, prompt] = useState(false),
    [confirm, request] = useState(false)
  const [panel, open] = useState(data.mode === 'train' && sessionStorage.getItem('radio') ? 'radio' : ''),
    [focus, zoom] = useState(false),
    [near, proximity] = useState<any>(),
    [pose, move] = useState<number[]>(),
    [mute, silence] = useState(false),
    [question, input] = useState(''),
    [log, append] = useState<string[]>(['[事件] 已接班 · ' + roleName(data.role)]),
    [warm, show] = useState(data.mode === 'train' && !localStorage.getItem('guided-' + data.role)),
    [queued, count] = useState(0),
    [blocked, reconcile] = useState(false),
    [online, network] = useState(navigator.onLine)
  const pending = useRef<string>(),
    version = useRef(data.version),
    writing = useRef(false),
    waiting = useRef(false),
    world = useRef<any>(),
    channel = useRef<HTMLDivElement>(null),
    alerts = useRef(''),
    previous = useRef(''),
    preferred = useRef(''),
    body = useRef<any>()
  const train = data.mode === 'train',
    desk = data.role === 'operator',
    s = data.signal
  const beep = useSound(mute, near?.tag, data)
  const push = (line: string) => append((l) => [...l.slice(-19), line])
  const tools = { none: '目视', infrared: '红外测温枪', vibration: '听音棒与测振仪', gas: '便携气检仪' }
  const active = panel === 'radio'
  const feedback = (text: string) => {
    if (text && previous.current !== text) {
      previous.current = text
      push('[助教] ' + text)
    }
  }
  const acknowledge = () => {
    localStorage.setItem('guided-' + data.role, '1')
    show(false)
  }
  useEffect(() => {
    sessionStorage.removeItem('radio')
    if (warm) {
      const timer = setTimeout(acknowledge, 10000)
      return () => clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    if (channel.current) channel.current.scrollTop = channel.current.scrollHeight
  }, [log, coach, panel])
  useEffect(() => {
    const line = Object.values<any>(s.values)
      .filter((x) => x.level)
      .map((x) => x.tag + ' ' + x.level)
      .join(' · ')
    if (line !== alerts.current) {
      push('[报警] ' + (line || '已消警'))
      alerts.current = line
    }
  }, [s])
  useEffect(() => {
    if (data.feedback) push('[对讲] ' + data.feedback)
  }, [data.feedback])
  useEffect(() => {
    if (!online) return
    return listen(
      path,
      (m) => {
        if (m.type === 'signal')
          set((d) =>
            m.version === d.version && m.signal.signal_time > d.signal.signal_time
              ? { ...d, signal: m.signal, history: [...d.history.slice(-29), m.signal] }
              : d,
          )
        if (m.event_id && pending.current && m.event_id !== pending.current) return
        if (train && m.type === 'token') tell((t) => (t === '正在核对信息…' ? m.delta : t + m.delta))
        if (train && m.type === 'done') {
          waiting.current = false
          tell(m.text)
        }
        if (train && m.type === 'error') {
          waiting.current = false
          tell(m.cause ?? m.error_code)
          api(path)
            .then((v) => set((d) => (v.version >= d.version ? v : d)))
            .catch((e) => fail(msg(e)))
        }
      },
      fail,
    )
  }, [data.version, refresh, online])
  async function flush() {
    if (writing.current) return
    writing.current = true
    lock(true)
    try {
      const list = await pendingFor(path)
      count(list.length)
      if (!navigator.onLine || !list.length) return
      for (const [i, e] of list.entries()) {
        if (e.shot && !e.values.object_key) {
          const upload = await post(path + '/uploads/presign', {})
          const response = await fetch(upload.url, {
            method: 'PUT',
            body: await (await fetch(e.shot)).blob(),
            headers: { 'content-type': 'image/jpeg' },
          })
          if (!response.ok) throw Error('截图上传未完成，请重试')
          e.values.object_key = upload.object_key
          await stash(e)
        }
        const x = await post(path + '/' + e.kind, {
          ...e.values,
          event_id: e.event_id,
          expected_version: e.version,
        })
        await remove(e.event_id)
        count(list.length - i - 1)
        version.current = x.version
        if (e.kind === 'submit') {
          go('report/' + data.id)
          return
        }
        if (x.error_code) {
          waiting.current = false
          tell(x.error_code)
        }
      }
      const latest = await api(path)
      version.current = latest.version
      set(latest)
      reconcile(false)
      fail('')
      push('[事件] 已同步')
    } catch (e: any) {
      if (navigator.onLine) {
        fail(msg(e))
        reconcile(e.status === 409 || e.status === 400)
      }
      throw e
    } finally {
      writing.current = false
      lock(false)
    }
  }
  useEffect(() => {
    const up = () => {
      network(true)
      retry((v) => v + 1)
      void flush().catch(() => {})
    }
    const down = () => network(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    up()
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  async function send(kind: string, values: any = {}, shot?: string) {
    if (writing.current) throw Error('请等待本次操作完成')
    const event_id = nowId()
    if (['coach', 'intervene'].includes(kind)) {
      if (!navigator.onLine || queued) throw Error('恢复连接并同步后可用')
      if (kind === 'coach') pending.current = event_id
      writing.current = true
      lock(true)
      try {
        const x = await post(path + '/' + kind, { event_id, expected_version: version.current, ...values })
        version.current = x.version
        const latest = await api(path)
        set(latest)
        if (x.error_code || latest.reply?.body.event_id === event_id) {
          waiting.current = false
          tell(x.error_code ?? latest.reply.body.text ?? latest.reply.body.error_code)
        }
        return x
      } finally {
        writing.current = false
        lock(false)
      }
    }
    const list = await pendingFor(path)
    if (list.some((e) => ['step', 'submit'].includes(e.kind))) throw Error('已暂存提交，请先同步')
    await stash({
      event_id,
      path,
      kind,
      values,
      shot,
      version: list.length ? list.at(-1)!.version + 1 : version.current,
      created: Date.now(),
    })
    await flush()
  }
  useEffect(() => {
    if (!train || data.evidence.length || data.step > 1) return
    const timer = setTimeout(() => {
      if (
        document.querySelector('.dragging') ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '')
      )
        return
      send('intervene', { kind: 'stall_detected' })
        .then((r) => prompt(r.show))
        .catch((e) => fail(msg(e)))
    }, 61000)
    return () => clearTimeout(timer)
  }, [data.step, data.evidence.length])
  const left = data.deadline
    ? Math.max(
        0,
        Math.ceil((Date.parse(initialData.deadline) - initialData.now) / 1000) -
          (s.signal_time - initialData.signal.signal_time),
      )
    : null
  useEffect(() => {
    if (!train && left === 0 && !writing.current) send('submit').catch((e) => fail(msg(e)))
  }, [left])
  const save = async () => {
    if (!note.trim()) throw Error('请记录本次观察')
    await send(
      'evidence',
      {
        step: data.step,
        signal_time: capture?.time ?? s.signal_time,
        source_id: tag,
        inspection_method: method,
        hazard_category: hazard,
        note,
        tool,
        camera_or_tag: capture?.name,
        pose: capture?.pose ?? world.current?.pose(),
      },
      capture?.shot,
    )
    noteSet('')
    mark(null)
    open('')
    push('[事件] ' + tag + ' 记录已保存')
  }
  const ask = async () => {
    if (waiting.current || !train) return
    if (coach) feedback(coach)
    if (question) push('[我] ' + question)
    tell('正在核对信息…')
    waiting.current = true
    prompt(false)
    try {
      await send('coach', { question: question.trim() || undefined })
      input('')
    } catch (e) {
      waiting.current = false
      tell('')
      throw e
    }
  }
  const operation = async (x) => {
    if (train && !data.checked && x.action === 'set_pid' && !confirm) {
      const r = await send('intervene', { kind: 'skip' })
      if (r.show) {
        request(true)
        return
      }
    }
    request(false)
    await send('operation', { ...x, step: data.step, signal_time: s.signal_time })
    if (x.action === 'radio') push('[对讲] ' + x.tag + ' 已请求现场核实')
    else
      push(
        '[事件] ' +
          x.tag +
          ' ' +
          ({ cut: '切除', restore: '投入联锁', set_pid: '调节已写入', ack: '报警已确认' }[x.action] ?? ''),
      )
  }
  const decide = async () => {
    await send('step', { step: data.step, signal_time: s.signal_time, ...draft })
    edit(initial)
    mark(null)
    open('')
    if (train && online && data.step === 0 && !waiting.current) await ask()
  }
  const cart = (p: any) => {
    if (desk) {
      p.paused = panel !== 'camera'
      return
    }
    if (p.transition) return
    const { x, z, y = 0 } = p.player
    const targets = nodes
      .flatMap((n) => {
        const [a, b, c] = n.three_pos,
          dist = Math.hypot(x - a, z - c, y + 1.61 - b)
        if (dist > (n.zone === 'rack_area' ? 5.9 : 3.6)) return []
        const v = p.cam.position.clone().set(a, b, c).project(p.cam)
        if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.88 || Math.abs(v.y) > 0.87) return []
        return [
          {
            tag: n.tag,
            x: Math.round((1 + v.x) * 50),
            y: Math.round((1 - v.y) * 50),
            d: Math.hypot(v.x, v.y) + dist * 0.025 - (preferred.current === n.tag ? 0.2 : 0),
          },
        ]
      })
      .sort((a, b) => a.d - b.d)
    const best = targets[0]
    const signature = [x.toFixed(1), z.toFixed(1), p.view.az.toFixed(2), best?.tag, best?.x, best?.y].join()
    if (body.current === signature) return
    body.current = signature
    move([x, z, p.view.az])
    proximity(best)
  }
  const change = (id?: string) => {
    open('')
    if (!id) return
    select(id as Tag)
    preferred.current = id
    if (desk) zoom(true)
    else world.current?.locate(nodes.find((n) => n.tag === id))
  }
  const activate = (key: string) => {
    if (!near && !desk) return
    const t = near?.tag ?? tag
    select(t)
    if (key === 'f') {
      const p = world.current
      if (p && desk) {
        p.paused = panel !== 'camera'
        p.refresh = true
      }
      if (p && !desk) {
        mark({ shot: p.snap(), pose: p.pose(), name: t, time: s.signal_time })
        beep()
      }
      check(desk ? 'dcs_trend' : tool === 'none' ? 'visual' : 'instrument_check')
      open('book')
    } else if (key === 'r') open('radial')
    else {
      open('meter')
      beep(tool === 'gas' && !!s.values[t]?.level)
    }
  }
  useEffect(() => {
    const p = world.current
    if (panel && document.pointerLockElement) document.exitPointerLock()
    if (p && !desk) {
      p.enabled = !panel
      if (panel) {
        p.clearInput()
        p.walk.stop()
      }
    }
  }, [panel, !!pose])
  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        open(panel ? '' : 'menu')
        return
      }
      if (/input|textarea|select/i.test((e.target as HTMLElement)?.tagName)) return
      const target = { m: 'map', q: 'book', j: 'journal', enter: 'radio' }[k]
      if (target) {
        e.preventDefault()
        open(panel === target ? '' : target)
        return
      }
      if (panel) return
      if ('1234'.includes(k)) equip(Object.keys(tools)[+k - 1])
      if (['e', 'f', 'r'].includes(k)) activate(k)
    }
    const wheel = (e: WheelEvent) => {
      if (!panel && e.deltaY)
        equip(Object.keys(tools)[(Object.keys(tools).indexOf(tool) + (e.deltaY > 0 ? 1 : 3)) % 4])
    }
    const pointer = () => {
      if (!document.pointerLockElement && !panel) open('menu')
    }
    window.addEventListener('keydown', hot)
    window.addEventListener('wheel', wheel)
    document.addEventListener('pointerlockchange', pointer)
    return () => {
      window.removeEventListener('keydown', hot)
      window.removeEventListener('wheel', wheel)
      document.removeEventListener('pointerlockchange', pointer)
    }
  })
  const done = data.evidence.map((e) => e.source_id)
  const warning = coach.includes('_')
  const toggle = (name: string) => open(panel === name ? '' : name)
  const instrument =
    tool === 'infrared'
      ? 'TT-101'
      : tool === 'vibration'
        ? 'VT-101'
        : tool === 'gas'
          ? near?.tag === 'GD-102'
            ? 'GD-102'
            : 'GD-101'
          : null
  return (
    <div className={'station ' + (panel === 'menu' ? 'menus' : '')}>
      {desk ? (
        <Process
          data={data}
          tag={tag}
          focus={focus}
          select={(v) => {
            select(v)
            open('meter')
          }}
        />
      ) : (
        <Suspense fallback={<div className="skeleton">加载三维场景…</div>}>
          <View data={data} bridge={world} notify={cart} />
        </Suspense>
      )}
      <div className="top strip">
        <b>
          {desk ? '中控' : '巡检'}　
          {data.step === 0 ? '核查设备并留存观察记录' : data.step === 1 ? '结合最新工况提交复判' : '完成本次作答'}
        </b>
        <span>
          {train ? '训练' : '考试'}　
          {left == null ? '不限' : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')}
        </span>
        <button onClick={() => silence(!mute)} aria-label={mute ? '恢复声音' : '静音'}>
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
        <button onClick={() => toggle('journal')}>J 日志</button>
        <button onClick={() => toggle('menu')}>Esc 菜单</button>
        <button onClick={() => open('submit')}>交卷</button>
      </div>
      <div className="mini" onClick={() => open('map')}>
        <Plane select={() => open('map')} pose={pose} tag={near?.tag ?? tag} done={done} />
        <span>Ｍ　厂区平面图　⤢</span>
      </div>
      {desk && (
        <div className={'monitor ' + (panel === 'camera' ? 'watching' : '')}>
          <Suspense fallback="正在连接监控…">
            <View
              data={data}
              bridge={world}
              choose={select}
              mark={(v) => {
                mark(v)
                open('book')
              }}
            />
          </Suspense>
          <button className="close" onClick={() => open('')}>
            退出监控
          </button>
        </div>
      )}
      {desk && (
        <div className="pfdTools strip">
          <button onClick={() => open('camera')}>进入监控席位</button>
          <button onClick={() => zoom(!focus)}>{focus ? '复位' : '聚焦'}</button>
        </div>
      )}
      {!desk && <div className="reticle">＋</div>}
      {near && !panel && (
        <div
          className={
            'near strip ' + (tool === 'infrared' && ['TT-101', 'P-101A'].includes(near.tag) ? 'thermal' : '')
          }
          style={{ left: Math.max(17, Math.min(80, near.x)) + '%', top: Math.min(76, near.y + 10) + '%' }}
        >
          <b>
            {near.tag}　{devices[near.tag][0]}
          </b>
          {instrument && (
            <span>
              {instrument}　{reading(s.values[instrument])}
            </span>
          )}
          <div>
            <button onClick={() => activate('e')}>E 查看</button>
            <button onClick={() => activate('f')}>F 拍照</button>
            <button onClick={() => activate('r')}>R 五勤</button>
          </div>
        </div>
      )}
      <section
        className={'radio strip ' + (active ? 'talk' : '')}
        key={active ? 'open' : 'closed-' + log.at(-1) + coach}
        onClick={() => {
          if (!active) open('radio')
        }}
      >
        <b>
          ▥　无线电频道　<small>Enter</small>
        </b>
        <div className="messages" ref={channel}>
          {log.map((m, i) => (
            <div key={i}>{m}</div>
          ))}
          {train && coach && (
            <div aria-live="polite">
              [助教] {coach}{' '}
              {warning &&
                (/TOKEN_BUDGET|RATE_LIMIT/.test(coach)
                  ? '额度已用尽，已转人工复核'
                  : '服务超时或内容被拦截，请重试')}
            </div>
          )}
        </div>
        {active && (
          <>
            <div className="row">
              <select value={tag} onChange={(e) => select(e.target.value as Tag)}>
                {nodes.map((n) => (
                  <option key={n.tag}>{n.tag}</option>
                ))}
              </select>
              <Button run={() => operation({ action: 'radio', tag })}>对讲核实</Button>
              <button onClick={() => open('')}>关闭</button>
            </div>
            {train && (
              <>
                <input
                  placeholder="向助教提问"
                  value={question}
                  onChange={(e) => input(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') ask().catch((e) => fail(msg(e)))
                  }}
                />
                <Button disabled={busy} run={ask}>
                  {warning ? '重试' : '发起追问'}
                </Button>
                {warning && data.can_skip && (
                  <Button
                    run={async () => {
                      await send('intervene', { kind: 'coach_unavailable' })
                      tell('已记录追问服务不可用')
                    }}
                  >
                    记录失败并跳过
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </section>
      <div className="slots">
        <button className="bag" onClick={() => toggle('book')} key={done.length}>
          Q　巡检本　<span className="tag">已存 {done.length} 条</span>
        </button>
        <div className="row">
          {Object.entries(tools).map(([k, v], i) => {
            const Icon = [Eye, Thermometer, AudioLines, RadioTower][i]
            return (
              <button
                key={k}
                aria-label={v}
                title={v}
                className={k === tool ? 'selected' : ''}
                onClick={() => equip(k)}
              >
                {i + 1} <Icon size={20} />
              </button>
            )
          })}
        </div>
      </div>
      {warm && !panel && (
        <button className={'warm ' + (desk ? 'guideDesk' : '')} onClick={acknowledge}>
          {desk ? '选择位号查看实时读数' : 'WASD 行走 · Shift 加速 · 点击锁定视角 · 1–4 切工具 · 靠近后 E 查看 / F 拍照'}　Q
          打开巡检本　跳过 ×
        </button>
      )}
      {hint && train && !panel && (
        <button className="warm" onClick={() => open('radio')}>
          需要助教追问？
        </button>
      )}
      {(err || queued > 0 || !online) && (
        <div className="connect strip">
          {err || (!online ? '离线暂存' : '等待同步')}　{queued} 条{' '}
          <Button
            run={async () => {
              await flush()
              retry((v) => v + 1)
              fail('')
            }}
          >
            重连
          </Button>
          {blocked && queued > 0 && (
            <Button
              disabled={busy}
              run={async () => {
                if (
                  !window.confirm(
                    '本机未同步的记录与服务器冲突。确定丢弃本答卷待同步的 ' + queued + ' 条记录并重新载入吗？',
                  )
                )
                  return
                const latest = await api(path)
                for (const e of await pendingFor(path)) await remove(e.event_id)
                count(0)
                reconcile(false)
                version.current = latest.version
                set(latest)
                fail('')
              }}
            >
              以服务器记录为准
            </Button>
          )}
        </div>
      )}
      {panel && !active && panel !== 'camera' && (
        <div
          className={'shade ' + panel}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) open('')
          }}
        >
          <section className="popup">
            <button className="close" aria-label="关闭面板" onClick={() => open('')}>
              ×
            </button>
            {panel === 'menu' && (
              <>
                <h2>实训菜单</h2>
                <div className="row">
                  <button onClick={() => open('')}>继续实训</button>
                  <button onClick={() => go('tasks')}>保存退出</button>
                  <button onClick={() => open('submit')}>交卷</button>
                </div>
              </>
            )}
            {panel === 'map' && <Plane large tag={tag} done={done} select={change} pose={pose} />}

            {panel === 'submit' && (
              <>
                <h2>提交本次答卷？</h2>
                <p>提交后将锁定现有记录。</p>
                <Button disabled={busy} run={() => send('submit')}>
                  确认交卷
                </Button>
              </>
            )}
            {panel === 'journal' && (
              <>
                <h2>交接班日志</h2>
                <p>乙醇外输　{data.weather}</p>
                <p>{data.handover}</p>
                <p>{desk ? '监控、对讲与授权范围内的调节，联锁仅核查' : '现场巡检、留证与报告，无中控操作权限'}</p>
                <table>
                  <tbody>
                    {nodes.map((n) => (
                      <tr key={n.tag}>
                        <td>{n.tag}</td>
                        <td>{n.label}</td>
                        <td>{devices[n.tag][2]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {panel === 'radial' && (
              <div className="radial">
                {Object.entries(labels)
                  .filter(([k]) => k !== 'dcs_trend')
                  .map(([k, v]) => (
                    <button
                      key={k}
                      onClick={() => {
                        check(k)
                        open('book')
                      }}
                    >
                      {v}
                    </button>
                  ))}
              </div>
            )}
            {panel === 'meter' && (
              <>
                <h2>
                  {tag} · {tagName(tag)}
                </h2>
                <h3>{reading(s.values[tag])}</h3>
                <p>
                  工艺范围　{devices[tag][2]}　{devices[tag][1]}
                </p>
                {desk && (
                  <>
                    <Trend data={data} tag={tag} />
                    {data.step < 2 && (
                      <Suspense fallback="正在读取…">
                        <Control data={data} operate={operation} select={select} />
                      </Suspense>
                    )}
                    {confirm && <p className="notice">尚未记录独立核实，再次写入将保留操作记录。</p>}
                  </>
                )}
                <button onClick={() => open('book')}>记录观察</button>
              </>
            )}
            {panel === 'book' && (
              <>
                <h2>巡检本 · {data.step === 0 ? '初判' : data.step === 1 ? '复判' : '完成'}</h2>
                {data.step < 2 && (
                  <>
                    <div className="row">
                      <select
                        aria-label="位号"
                        value={tag}
                        disabled={!!capture}
                        onChange={(e) => select(e.target.value as Tag)}
                      >
                        {nodes.map((n) => (
                          <option key={n.tag} value={n.tag}>
                            {n.tag}　{n.label}
                          </option>
                        ))}
                      </select>
                      <b>{reading(s.values[tag])}</b>
                    </div>
                    <div className="pair">
                      <select aria-label="检查方式" value={method} onChange={(e) => check(e.target.value)}>
                        {Object.entries(labels)
                          .filter(([k]) => k !== (desk ? 'instrument_check' : 'dcs_trend'))
                          .map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                      </select>
                      <select aria-label="隐患分类" value={hazard} onChange={(e) => categorize(e.target.value)}>
                        {Object.entries(kinds).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      aria-label="观察记录"
                      placeholder="记录观察到的现象或读数"
                      value={note}
                      onChange={(e) => noteSet(e.target.value)}
                    />
                    {capture && (
                      <div className="row">
                        <img width="148" src={capture.shot} />
                        <button onClick={() => mark(null)}>移除截图</button>
                      </div>
                    )}
                    <Button disabled={busy} run={save}>
                      保存证据
                    </Button>
                  </>
                )}
                {data.evidence.map((v) => (
                  <details key={v.event_id}>
                    <summary>
                      {v.source_id}　{labels[v.inspection_method]}
                    </summary>
                    {v.note}　{reading(v.signal_snapshot.values[v.source_id])}
                  </details>
                ))}
                {data.changes.map((e) => (
                  <details key={e.event_id}>
                    <summary>{e.step ? '复判' : '初判'}记录</summary>
                    {e.payload.judgment}　{e.payload.reason}　{e.payload.action}
                  </details>
                ))}
                {data.step < 2 ? (
                  <>
                    {Object.entries({ judgment: '风险判断', reason: '判断依据', action: '岗位处置' }).map(
                      ([k, v]) => (
                        <textarea
                          key={k}
                          aria-label={v}
                          placeholder={v}
                          value={draft[k]}
                          onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                        />
                      ),
                    )}
                    <Button disabled={busy} run={decide}>
                      {data.step ? '提交复判' : '提交初判'}
                    </Button>
                  </>
                ) : (
                  <Button run={() => send('submit')}>确认交卷</Button>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
function Trend({ data, tag }: any) {
  const series = data.history.map((h) => h.values[tag].value),
    values = series.filter((v) => v != null)
  if (!values.length) return <p>缺测 · 无趋势数据</p>
  const min = Math.min(...values),
    max = Math.max(...values)
  return (
    <section>
      <small>
        近 {series.length} 个采样点　{min} — {max}
      </small>
      <svg className="trend" viewBox="0 0 300 62" preserveAspectRatio="none">
        <path
          d={series
            .map((v, i) =>
              v == null
                ? ''
                : (series[i - 1] == null ? 'M' : 'L') +
                  (i * 300) / Math.max(1, series.length - 1) +
                  ' ' +
                  (52 - ((v - min) * 42) / (max - min || 1)),
            )
            .join(' ')}
          fill="none"
          stroke="#42e2ba"
          strokeWidth="2"
        />
      </svg>
    </section>
  )
}
function Report({ id }: any) {
  const q = useData(prefix + id + '/report'),
    d = q.data,
    [reason, set] = useState(''),
    [other, view] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    if (d?.ai_status === 'pending')
      return listen(
        prefix + id,
        (e) => {
          if (e.type.startsWith('grade_') || (e.type === 'ready' && e.ai_status !== 'pending')) q.refresh()
        },
        fail,
      )
  }, [d?.ai_status])
  return (
    <State query={q}>
      {d && (
        <>
          <div className="row spread">
            <h1>03　{d.release ? (d.mode === 'train' ? '看错因再练' : '考试成绩') : '已交卷'}</h1>
            <button onClick={() => go('tasks')}>返回任务</button>
          </div>
          <section className="card">
            <h2>{{ pending: '评阅中', failed: '评阅失败，待教师复核', completed: '评阅完成' }[d.ai_status]}</h2>
            {error && <button onClick={q.refresh}>重新获取结果</button>}
            {!d.release ? (
              '考试结果尚未开放'
            ) : (
              <>
                <p>
                  规则分　{d.rule_score ?? '待确认'} / 60　　综合分　{d.final_score ?? '待确认'}　　安全红线　
                  {d.redline_hits?.length ?? '保密'}
                </p>
                {d.budget_block && <p className="error">模型额度已用尽，已转教师复核</p>}
                {d.redline_hits?.map((r) => (
                  <p className="error" key={r.event_id}>
                    {r.reason}
                  </p>
                ))}
                {d.mode === 'train' && (
                  <>
                    <h3>AI 诊断</h3>
                    {d.ai_status === 'completed' ? (
                      <div className="cards">
                        {d.assessments
                          .filter((a) => a.layer === 'ai')
                          .map((a) => (
                            <article key={a.rubric_item_id}>
                              <b>
                                {{ clue: '漏检线索', risk: '依据不足', duty: '岗位错位' }[a.rubric_item_id]} ·{' '}
                                {{ hit: '达标', miss: '需加强', uncertain: '需复核' }[a.verdict]}
                              </b>
                              <p>{a.reason}</p>
                            </article>
                          ))}
                      </div>
                    ) : (
                      <p>等待有效评阅结果</p>
                    )}
                    <table>
                      <thead>
                        <tr>
                          <th>层次</th>
                          <th>环节</th>
                          <th>判定</th>
                          <th>依据与原话</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.assessments?.map((v, i) => (
                          <tr key={i}>
                            <td>{{ ai: 'AI', teacher: '教师', rule: '规则' }[v.layer]}</td>
                            <td>
                              {
                                {
                                  clue: '异常线索',
                                  risk: '判断依据',
                                  duty: '岗位职责',
                                  trace: '观察记录',
                                  verify: '核实',
                                  review: '复判',
                                  safety: '安全边界',
                                  ...labels,
                                }[v.rubric_item_id]
                              }
                            </td>
                            <td>{{ hit: '达到', miss: '遗漏', uncertain: '存疑' }[v.verdict]}</td>
                            <td>
                              {v.reason} <mark>{v.quote_text}</mark>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </>
            )}
          </section>
          {d.release && (
            <>
              <div className="row tabs">
                {d.mode === 'train' && (
                  <button onClick={() => view(!other)}>{other ? '收起对面岗位' : '查看对面岗位此刻视角'}</button>
                )}
                {d.mode === 'train' && (
                  <Button run={() => start(d.task_id, d.role, true)}>低温交接变式补练</Button>
                )}
                <input placeholder="申诉理由" value={reason} onChange={(e) => set(e.target.value)} />
                <Button
                  kind="secondary"
                  run={async () => {
                    await post(prefix + id + '/appeals', {
                      reason,
                      event_id: nowId(),
                      expected_version: d.version,
                    })
                    set('')
                    q.refresh()
                  }}
                >
                  提交申诉
                </Button>
              </div>
              {other && (
                <Suspense fallback="载入中">
                  <View readonly data={{ ...d, role: d.role === 'operator' ? 'safety' : 'operator' }} />
                </Suspense>
              )}
              {d.mode === 'train' && (
                <div className="compare pair">
                  <section className="card">
                    <h3>现场取证</h3>
                    {d.photos.length ? (
                      d.photos.map((x) => (
                        <figure key={x.url}>
                          <img src={x.url} />
                          <figcaption>{x.tag}</figcaption>
                        </figure>
                      ))
                    ) : (
                      <Empty text="本次未保存截图" />
                    )}
                  </section>
                  <Gallery initial tag={d.photos[0]?.tag} path={prefix + id + '/images'} />
                </div>
              )}
            </>
          )}
        </>
      )}
    </State>
  )
}
function Profile() {
  const q = useData('student/profile')
  return (
    <State query={q}>
      <h1>能力记录</h1>
      <section className="hero">
        <strong>AI 能力画像</strong>
        <p>{summary(q.data)}</p>
      </section>
      {q.data?.length ? (
        <section className="card">
          <div className="row spread">
            {Object.entries({ clue: '识别', verify: '核实', risk: '研判', duty: '职责', review: '复判' }).map(
              ([k, v]) => (
                <div key={k}>
                  {v}
                  <svg width="140" height="44">
                    <polyline
                      stroke="#12796c"
                      strokeWidth="2"
                      fill="none"
                      points={q.data
                        .filter((a) => a.hits && a.ai_status === 'completed')
                        .reverse()
                        .map((a, i) =>
                          [(i * 135) / Math.max(1, q.data.length - 1), a.hits.includes(k) ? 6 : 36].join(','),
                        )
                        .join(' ')}
                    />
                  </svg>
                </div>
              ),
            )}
          </div>
          <table>
            <tbody>
              {q.data.map((a) => (
                <tr key={a.id}>
                  <td>{a.title}</td>
                  <td>{roleName(a.role)}</td>
                  <td>{date(a.submitted_at)}</td>
                  <td>{a.final_score ?? '待评分'}</td>
                  <td>{a.needs_review ? '待复核' : a.redline_failed ? '红线待处置' : a.final_score == null ? '待教学确认' : '已评分'}</td>
                  <td>
                    <button onClick={() => go('report/' + a.id)}>详情</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <Empty />
      )}
    </State>
  )
}
createRoot(document.getElementById('root')!).render(
  <Shell role="student" nav={{ tasks: '我的任务', profile: '能力记录' }}>
    {(route: string) => {
      const [page, k, id] = route.split('/')
      return page === 'workstation' ? (
        <Work id={id} />
      ) : page === 'report' ? (
        <Report id={k} />
      ) : page === 'profile' ? (
        <Profile />
      ) : (
        <Tasks />
      )
    }}
  </Shell>,
)

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
