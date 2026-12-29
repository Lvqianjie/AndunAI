import React, { useState, useEffect, Suspense, lazy } from 'react'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import { headers } from '@andun/ui-kit'
import { createRoot } from 'react-dom/client'
import { Shell, State, Empty, Button, useData, api, post, go, nowId, roleName, date, Gallery } from '@andun/ui-kit'
import './base.css'
import { Plane, nodes } from './maps'
import { devices } from '@andun/shared-schema'
import { Kpis } from '@andun/ui-kit'
const root = 'teacher/'
const View = lazy(() => import('./viewport'))
function Tasks() {
  const [group, filter] = useState(''),
    [drawer, show] = useState(false)
  const q = useData(root + 'tasks'),
    cls = useData(root + 'classes'),
    cases = useData(root + 'cases'),
    [form, edit] = useState<any>({
      title: '乙醇外输岗位实训',
      mode: 'train',
      course: '化工安全生产',
      duration: 45,
      variant: false,
      release: false,
      start_at: null,
      end_at: null,
    }),
    [error, fail] = useState('')
  const list = q.data?.filter((x) => !group || x.class_id === group) ?? []
  return (
    <>
      <div className="row spread">
        <h1>任务发布</h1>
        <div className="row">
          <select aria-label="选择班级" onChange={(e) => filter(e.target.value)}>
            <option value="">全部班级</option>
            {cls.data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              edit({ ...form, class_id: group || undefined })
              show(true)
            }}
          >
            ＋ 新建任务
          </button>
        </div>
      </div>
      {q.data && (
        <Kpis
          data={{
            班级任务: list.length,
            训练: list.filter((t) => t.mode === 'train').length,
            考试: list.filter((t) => t.mode === 'exam').length,
            完成答卷: list.reduce((s, t) => s + Number(t.completed), 0),
          }}
        />
      )}
      <State query={q}>
        <State query={cls}>
          <State query={cases}>
            {drawer && (
              <div className="drawer">
                <section className="card">
                  <div className="row spread">
                    <h2>新建班级任务</h2>
                    <button className="secondary" onClick={() => show(false)}>
                      关闭
                    </button>
                  </div>
                  <div className="pair">
                    <label>
                      任务名称
                      <input value={form.title} onChange={(e) => edit({ ...form, title: e.target.value })} />
                    </label>
                    {['start_at', 'end_at'].map((k) => (
                      <label key={k}>
                        {k === 'start_at' ? '开始时间' : '截止时间'}
                        <input
                          type="datetime-local"
                          onChange={(e) =>
                            edit({ ...form, [k]: e.target.value ? new Date(e.target.value).toISOString() : null })
                          }
                        />
                      </label>
                    ))}
                    <label>
                      班级
                      <select
                        value={form.class_id ?? cls.data?.[0]?.id ?? ''}
                        onChange={(e) => edit({ ...form, class_id: e.target.value })}
                      >
                        {cls.data?.map((c) => (
                          <option value={c.id} key={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      审核案例
                      <select
                        value={form.case_version_id ?? cases.data?.find((c) => c.status === 'published')?.id ?? ''}
                        onChange={(e) => edit({ ...form, case_version_id: e.target.value })}
                      >
                        {cases.data
                          ?.filter((c) => c.status === 'published')
                          .map((c) => (
                            <option value={c.id} key={c.id}>
                              V{c.version}　{c.title}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      模式
                      <select value={form.mode} onChange={(e) => edit({ ...form, mode: e.target.value })}>
                        <option value="train">训练</option>
                        <option value="exam">考试</option>
                      </select>
                    </label>
                    <label>
                      关联课程
                      <input value={form.course} onChange={(e) => edit({ ...form, course: e.target.value })} />
                    </label>
                    <label>
                      时限（分钟）
                      <input
                        type="number"
                        min="1"
                        max="720"
                        value={form.duration}
                        onChange={(e) => edit({ ...form, duration: +e.target.value })}
                      />
                    </label>
                    <label>
                      变式
                      <select
                        value={String(form.variant)}
                        onChange={(e) => edit({ ...form, variant: e.target.value === 'true' })}
                      >
                        <option value="false">基准工况</option>
                        <option value="true">低温交接变式</option>
                      </select>
                    </label>
                    <label>
                      成绩开放
                      <select
                        value={String(form.release)}
                        onChange={(e) => edit({ ...form, release: e.target.value === 'true' })}
                      >
                        <option value="false">暂不发布</option>
                        <option value="true">交卷后开放</option>
                      </select>
                    </label>
                  </div>
                  {error && <p className="error">{error}</p>}
                  <Button
                    run={async () => {
                      try {
                        const t = await post(root + 'tasks', {
                          ...form,
                          class_id: form.class_id ?? cls.data[0]?.id,
                          case_version_id:
                            form.case_version_id ?? cases.data.find((c) => c.status === 'published')?.id,
                        })
                        q.refresh()
                        show(false)
                        fail('任务已发布　代码 ' + t.task_code)
                      } catch (e) {
                        fail((e as Error).message)
                      }
                    }}
                  >
                    发布任务
                  </Button>
                </section>
              </div>
            )}
          </State>
        </State>
      </State>
      {!drawer && error && <p>{error}</p>}
      <section className="card">
        <h2>本班任务</h2>
        <table>
          <thead>
            <tr>
              {['任务', '班级', '模式', '任务码 · 点击复制', '完成答卷', '截止时间', '复核入口'].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td>{t.title}</td>
                <td>{t.name}</td>
                <td>
                  <span className={'tag ' + t.mode}>{t.mode === 'train' ? '训练' : '考试'}</span>
                </td>
                <td>
                  <Button
                    kind="secondary"
                    run={async () => {
                      await navigator.clipboard.writeText(t.task_code)
                      fail('任务码已复制')
                    }}
                  >
                    {t.task_code}
                  </Button>
                </td>
                <td>{t.completed}</td>
                <td>{date(t.end_at)}</td>
                <td>
                  {['safety', 'operator'].map((role) => (
                    <button key={role} className="secondary" onClick={() => go('reviews/' + t.id + '/' + role)}>
                      {roleName(role)}
                    </button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <Empty />}
      </section>
    </>
  )
}
function Reviews({ route }: any) {
  const [, task, role] = route.split('/')
  const [playing, play] = useState(false),
    [filter, set] = useState(task ? 'all' : ''),
    q = useData(root + 'reviews?filter=' + filter),
    [selected, select] = useState<any>(),
    [speed, multiply] = useState(1),
    [position, at] = useState(0),
    [decision, review] = useState<any>({}),
    [error, fail] = useState('')
  const q2 = useData(selected ? root + 'attempts/' + selected.id + '/replay' : '')
  const rows = q2.data?.events ?? [],
    event = rows[position],
    list = q.data?.filter((x) => !task || (x.task_id === task && x.role === role))
  useEffect(() => {
    if (!selected) return
    const c = new AbortController()
    fetchEventSource('./api/' + root + 'attempts/' + selected.id + '/replay/stream', {
      headers: headers(),
      signal: c.signal,
      onmessage(m) {
        if (m.event.startsWith('grade_')) q2.refresh()
      },
      onerror(e) {
        throw e
      },
    }).catch(() => {
      if (!c.signal.aborted) fail('回放通知中断，请刷新')
    })
    return () => c.abort()
  }, [selected?.id])
  useEffect(() => {
    if (!playing) return
    if (position >= rows.length - 1 || rows.length < 2) {
      play(false)
      return
    }
    const timer = setTimeout(
      () => at((n) => Math.min(rows.length - 1, n + 1)),
      Math.max(80, (1000 * (rows[position + 1].signal_time - event.signal_time)) / speed),
    )
    return () => clearTimeout(timer)
  }, [position, speed, rows.length, playing])
  async function save(id: string) {
    const e = decision[id]
    if (!e || e.score === '' || !e.reason.trim()) {
      fail('请填写分数与改判理由')
      return
    }
    const v = {
      event_id: nowId(),
      expected_version: q2.data.version,
      rubric_item_id: id,
      verdict: e.verdict,
      score: +e.score,
      reason: e.reason,
    }
    try {
      await post(root + 'attempts/' + selected.id + '/review', v)
      fail('已保存人工复核')
      q.refresh()
      q2.refresh()
    } catch (x) {
      fail((x as Error).message)
    }
  }
  return (
    <>
      <div className="row spread">
        <h1>教师复核</h1>
        <div className="row">
          <select
            value={filter}
            onChange={(e) => {
              set(e.target.value)
              select(null)
              at(0)
              play(false)
            }}
          >
            {[
              ['', '需复核'],
              ['safe', '高置信度无异常'],
              ['all', '全部已交'],
              ['failed', 'AI失败'],
              ['uncertain', 'AI存疑'],
              ['redline', '安全红线'],
              ['appeal', '申诉'],
            ].map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <Button
            disabled={!list?.some((x) => x.eligible)}
            run={async () => {
              const items = list
                .filter((x) => x.eligible)
                .map((x) => ({ id: x.id, event_id: nowId(), expected_version: x.version }))
              const out = await post(root + 'reviews/batch', { items })
              fail(
                '已确认 ' +
                  out.filter((x) => x.ok).length +
                  ' 份，跳过 ' +
                  out.filter((x) => !x.ok).length +
                  ' 份',
              )
              select(null)
              q.refresh()
            }}
          >
            批量确认 {list?.filter((x) => x.eligible).length ?? 0} 份
          </Button>
          <button className="secondary" onClick={q.refresh}>
            刷新
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="review">
        <section className="card">
          <h3>待处理　{list?.length ?? 0}</h3>
          {list?.map((x) => (
            <button
              className="reviewItem"
              key={x.id}
              onClick={() => {
                select(x)
                at(0)
                review({})
                play(false)
                fail('')
              }}
            >
              <span className="tag">
                {x.redline_failed
                  ? '红线'
                  : x.appeal
                    ? '申诉'
                    : x.uncertain
                      ? '存疑'
                      : x.budget_block
                        ? '额度熔断'
                        : x.ai_status === 'failed'
                          ? '失败'
                          : x.eligible
                            ? '高置信度'
                            : '常规'}
              </span>{' '}
              <b>{x.display_name}</b>　{roleName(x.role)}
              <br />
              {x.title}
              <br />
              <small>
                规则分 {x.rule_score ?? '—'}　
                {x.ai_status === 'failed' ? 'AI失败' : x.needs_review ? '待复核' : '已提交'}
              </small>
            </button>
          ))}
          {!list?.length && <Empty />}
        </section>
        <section className="card">
          <h3>{selected ? roleName(selected.role) + '　作答回放' : '选择一份答卷'}</h3>
          {selected && (
            <State query={q2}>
              <>
                <div className="timeline">
                  <button
                    onClick={() => {
                      if (position === rows.length - 1) at(0)
                      play(!playing)
                    }}
                  >
                    {playing ? '暂停' : '播放'}
                  </button>
                  <input
                    type="range"
                    aria-label="事件位置"
                    min="0"
                    max={Math.max(0, rows.length - 1)}
                    value={position}
                    onChange={(e) => {
                      play(false)
                      at(+e.target.value)
                    }}
                  />
                </div>
                <div className="timeline">
                  {rows.map((e, i) => (
                    <button key={e.event_id} className={i === position ? '' : 'secondary'} onClick={() => at(i)}>
                      {String(i + 1).padStart(2, '0')}　
                      {{
                        open: '进入',
                        evidence: '取证',
                        operation: '操作',
                        step: '决策',
                        coach: '追问',
                        intervene: '提示',
                        submit: '交卷',
                      }[e.op_type] ?? e.op_type}
                    </button>
                  ))}
                </div>
                {event && (
                  <div className="row spread">
                    <button className="secondary" onClick={() => at(Math.max(0, position - 1))}>
                      上一条
                    </button>
                    <div>
                      {date(event.created_at)}　{roleName(selected.role)}　信号秒 {event.signal_time}
                    </div>
                    <button className="secondary" onClick={() => at(Math.min(rows.length - 1, position + 1))}>
                      下一条
                    </button>
                  </div>
                )}
                <div className="row">
                  {[1, 5, 10, 15, 20].map((n) => (
                    <button key={n} className={n === speed ? '' : 'secondary'} onClick={() => multiply(n)}>
                      {n}×
                    </button>
                  ))}
                  <span>
                    {selected.ai_status === 'failed' ? 'AI 评阅失败，等待人工复核' : '独立评阅结果可逐条复核'}
                  </span>
                </div>
                {event && (
                  <section className="reviewRecord">
                    <Plane
                      tag={event.payload.source_id}
                      trail={rows
                        .slice(0, position + 1)
                        .map((e) => e.payload.source_id)
                        .filter(Boolean)}
                      done={rows.slice(0, position + 1).map((e) => e.payload.source_id)}
                    />
                    <Suspense fallback={<p>正在还原作答视角…</p>}>
                      <View
                        key={selected.id}
                        readonly
                        pose={event.payload.pose}
                        data={{
                          ...q2.data,
                          signal: event.signal,
                          operations: rows.slice(0, position + 1).filter((x) => x.op_type === 'operation'),
                          history: rows.slice(0, position + 1).map((x) => x.signal),
                        }}
                      />
                    </Suspense>
                    <p>
                      {[
                        event.payload.source_id,
                        event.payload.note,
                        event.payload.judgment,
                        event.payload.reason,
                        event.payload.action,
                        event.payload.receipt,
                      ]
                        .filter(Boolean)
                        .join('　')}
                    </p>
                    <details>
                      <summary>采集位号、信号快照与溯源</summary>
                      <pre>
                        {JSON.stringify(
                          {
                            payload: event.payload,
                            signals: event.signal?.values,
                            invocations: q2.data.invocations,
                          },
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                    {q2.data.appeals.map((x, i) => (
                      <p key={i}>
                        申诉　{x.reason}　{x.status}
                      </p>
                    ))}
                  </section>
                )}
                <div className="row">
                  {q2.data?.invocations?.map((x: any, i: number) => (
                    <span className="tag" key={i}>
                      {x.node_role}　{x.model_name}　{x.status}　{x.latency_ms} ms
                    </span>
                  ))}
                </div>
                {q2.data?.evidence?.map((x: any) => (
                  <details key={x.event_id}>
                    <summary>
                      {x.source_id}　{roleName(selected.role)}　{date(x.created_at)}
                    </summary>
                    <p>{x.note}</p>
                    {x.url && <img className="evidence" src={x.url} />}
                  </details>
                ))}
                <table>
                  <thead>
                    <tr>
                      <th>环节</th>
                      <th>AI 初评</th>
                      <th>学生原话</th>
                      <th>人工改判</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['clue', 'risk', 'duty'].map((id) => {
                      const item = q2.data?.assessments?.filter((x: any) => x.rubric_item_id === id).at(-1),
                        d = decision[id] ?? { verdict: 'uncertain', score: '', reason: '' }
                      return (
                        <tr key={id}>
                          <td>{{ clue: '异常线索', risk: '风险依据', duty: '岗位职责' }[id]}</td>
                          <td>{item ? item.verdict + '　' + item.reason : '待评阅'}</td>
                          <td>{item?.quote_text}</td>
                          <td>
                            <select
                              value={d.verdict}
                              onChange={(e) => review({ ...decision, [id]: { ...d, verdict: e.target.value } })}
                            >
                              <option value="hit">达到</option>
                              <option value="miss">遗漏</option>
                              <option value="uncertain">待核实</option>
                            </select>
                            <input
                              aria-label="score"
                              type="number"
                              min="0"
                              max="100"
                              value={d.score}
                              onChange={(e) => review({ ...decision, [id]: { ...d, score: e.target.value } })}
                            />
                            <textarea
                              aria-label="复核理由"
                              placeholder="说明复核依据"
                              value={d.reason}
                              onChange={(e) => review({ ...decision, [id]: { ...d, reason: e.target.value } })}
                            />
                            <Button run={() => save(id)}>保存该项</Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <Gallery path={root + 'attempts/' + selected.id + '/images'} />
              </>
            </State>
          )}
        </section>
      </div>
    </>
  )
}
function Cases() {
  const q = useData(root + 'cases'),
    [node, pick] = useState(nodes[0]),
    [schema, edit] = useState(''),
    [patch, set] = useState(''),
    [message, say] = useState('')
  const base = q.data?.find((x) => x.status === 'published')
  useEffect(() => {
    if (base) {
      edit(JSON.stringify(base.schema_json, null, 2))
      set(JSON.stringify(base.override_json, null, 2))
    }
  }, [base?.id])
  return (
    <>
      <h1>设备档案与案例</h1>
      <State query={q}>
        <div className="kbCols">
          <section className="card scrollList">
            {nodes.map((n) => (
              <button className={node === n ? '' : 'secondary'} onClick={() => pick(n)} key={n.tag}>
                {n.tag}　{n.label}
              </button>
            ))}
          </section>
          <section className="card">
            <h2>
              {node.tag} · {node.label}
            </h2>
            <div className="pair">
              <img className="casePhoto" src={node.equip_thumb} />
              <div>
                <h3>工艺卡片</h3>
                <p>参考范围　{devices[node.tag][2]}</p>
                <p>单位　{devices[node.tag][1]}</p>
                <p>
                  {base?.title} · V{base?.version}
                </p>
              </div>
            </div>
            <div className="pair">
              <label>
                主案例
                <textarea value={schema} onChange={(e) => edit(e.target.value)} />
              </label>
              <label>
                变式补丁
                <textarea value={patch} onChange={(e) => set(e.target.value)} />
              </label>
            </div>
            <Button
              run={async () => {
                const v = await post(root + 'cases', {
                  title: base.title,
                  schema_json: JSON.parse(schema),
                  override_json: JSON.parse(patch),
                })
                say('草稿 V' + v.version + ' 已提交审核')
                q.refresh()
              }}
            >
              提交草稿
            </Button>{' '}
            {message}
          </section>
        </div>
      </State>
    </>
  )
}
function Analytics() {
  const tasks = useData(root + 'tasks'),
    [task, pick] = useState(''),
    [show, expand] = useState(false),
    [message, say] = useState('')
  const current =
    tasks.data?.find((x) => x.id === task) ?? tasks.data?.find((x) => +x.completed > 0) ?? tasks.data?.[0]
  const lesson = useData(current ? root + 'lesson/' + current.id : ''),
    d = lesson.data
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  const q = useData(root + 'analytics')
  return (
    <State query={q}>
      <div className="row spread">
        <h1>班级分析</h1>
        <Button
          run={async () => {
            const r = await fetch('./api/teacher/exports/admission', { headers: headers() })
            if (!r.ok) throw Error('无法导出本班成绩')
            const a = document.createElement('a')
            a.href = URL.createObjectURL(await r.blob())
            a.download = '教学准入.csv'
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 1000)
          }}
        >
          导出准入记录
        </Button>
      </div>
      {q.data && (
        <Kpis
          data={{
            任务数: q.data.length,
            作答: q.data.reduce((s, x) => s + Number(x.total_attempts), 0),
            交卷: q.data.reduce((s, x) => s + Number(x.completed_attempts), 0),
            待复核: q.data.reduce((s, x) => s + Number(x.review_pending_count), 0),
          }}
        />
      )}
      <section className={show ? 'projector' : ''}>
        <div className="row spread">
          <h2>课堂讲评</h2>
          <div className="row">
            <select aria-label="选择讲评任务" value={current?.id} onChange={(e) => pick(e.target.value)}>
              {tasks.data?.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.name} · {t.title}
                </option>
              ))}
            </select>
            <button onClick={() => expand(!show)}>{show ? '退出投屏' : '课堂讲评投屏'}</button>
          </div>
        </div>
        {current ? (
          <State query={lesson}>
            {d && (
              <div className="pair">
                <section className="card classmap">
                  <h3>漏检位号热力图 · {d.total} 份答卷</h3>
                  <Plane heat={d.heat} />
                  <p>
                    {Object.entries(d.heat)
                      .sort((a: any, b: any) => b[1] - a[1])
                      .slice(0, 5)
                      .map(([t, n]) => t + ' × ' + n)
                      .join('　') || '暂无漏检记录'}
                  </p>
                  <small>按岗位观察清单统计未留证次数</small>
                </section>
                <section className="card">
                  <h3>安全红线 Top 3</h3>
                  {d.lines.length ? (
                    d.lines.map(([line, n]) => (
                      <p key={line}>
                        {line}　{n} 份
                      </p>
                    ))
                  ) : (
                    <Empty text="暂无触线记录" />
                  )}
                  <h3>共性错因</h3>
                  {d.gaps.map((g) => (
                    <p key={g.name}>
                      {{ clue: '漏线索', risk: '依据不足', duty: '岗位错位' }[g.name]}　{g.n} 次
                    </p>
                  ))}
                  {!show && (
                    <Button
                      run={async () => {
                        const t = await post(root + 'tasks', {
                          title: current.title + ' · 低温补练',
                          mode: 'train',
                          duration: 45,
                          case_version_id: current.case_version_id,
                          class_id: current.class_id,
                          variant: true,
                          release: false,
                          course: current.config_json.course,
                          start_at: null,
                          end_at: null,
                        })
                        say('已下发 · ' + t.task_code)
                        tasks.refresh()
                        q.refresh()
                      }}
                    >
                      下发低温变式补练
                    </Button>
                  )}{' '}
                  {message}
                  <h3>匿名现场截图与标准标注</h3>
                  {d.pair ? (
                    <div className="pair compare">
                      <img src={d.pair.student} />
                      <div>
                        <div className="photo">
                          <img src={d.pair.standard} />
                          {d.pair.objects.map((o, i) => (
                            <i
                              key={i}
                              style={{
                                left: o.box[0] * 100 + '%',
                                top: o.box[1] * 100 + '%',
                                width: o.box[2] * 100 + '%',
                                height: o.box[3] * 100 + '%',
                              }}
                            />
                          ))}
                        </div>
                        {d.pair.tag}
                      </div>
                    </div>
                  ) : (
                    <Empty text="没有可配对的现场截图" />
                  )}
                </section>
              </div>
            )}
          </State>
        ) : (
          <Empty />
        )}
      </section>
      {q.data?.length ? (
        <section className="card">
          <table>
            <thead>
              <tr>
                <th>班级任务</th>
                <th>提交人数</th>
                <th>需复核</th>
                <th>综合均分</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((v) => (
                <tr key={v.task_id}>
                  <td>{v.title}</td>
                  <td>{v.completed_attempts}</td>
                  <td>{v.review_pending_count}</td>
                  <td>{v.avg_score ?? '待统计'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <Empty text="尚无可统计答卷" />
      )}
    </State>
  )
}
createRoot(document.getElementById('root')!).render(
  <Shell
    role="teacher"
    nav={{ tasks: '任务发布', reviews: '复核与回放', analytics: '学情分析', cases: '设备与案例' }}
  >
    {(r: string) =>
      r.startsWith('cases') ? (
        <Cases />
      ) : r.startsWith('reviews') ? (
        <Reviews route={r} />
      ) : r.startsWith('analytics') ? (
        <Analytics />
      ) : (
        <Tasks />
      )
    }
  </Shell>,
)
