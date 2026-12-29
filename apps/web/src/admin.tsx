import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Shell, State, Empty, Button, useData, api, post, go, date } from '@andun/ui-kit'
import './base.css'
import Knowledge from './knowledge'
import { Kpis } from '@andun/ui-kit'
const prefix = 'admin/'
function Users({ user }: any) {
  const [batch, importText] = useState(''),
    q = useData(prefix + 'users'),
    [person, set] = useState<any>({ role: 'student' }),
    [password, secret] = useState('')
  return (
    <>
      <h1>账号与班级</h1>
      <State query={q}>
        {q.data && (
          <Kpis
            data={{
              账号: q.data.users.length,
              班级: q.data.classes.length,
              学生: q.data.users.filter((u) => u.role === 'student').length,
              停用: q.data.users.filter((u) => !u.is_active).length,
            }}
          />
        )}
        <div className="cards">
          <section className="card">
            <h2>创建账号</h2>
            {[
              ['account', '账号'],
              ['display_name', '姓名'],
            ].map(([k, v]) => (
              <label key={k}>
                {v}
                <input value={person[k] ?? ''} onChange={(e) => set({ ...person, [k]: e.target.value })} />
              </label>
            ))}
            <label>
              初始密码
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => secret(e.target.value)}
              />
            </label>
            <label>
              角色
              <select value={person.role} onChange={(e) => set({ ...person, role: e.target.value })}>
                {['student', 'teacher', 'admin'].map((x) => (
                  <option value={x} key={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            {person.role !== 'admin' && (
              <label>
                班级
                <select onChange={(e) => set({ ...person, class_id: e.target.value })}>
                  {q.data?.classes.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button
              run={async () => {
                await post(prefix + 'users', {
                  ...person,
                  password,
                  class_id: person.role === 'admin' ? undefined : (person.class_id ?? q.data.classes[0]?.id),
                })
                secret('')
                set({ role: 'student' })
                q.refresh()
              }}
            >
              创建账号
            </Button>
            <details>
              <summary>批量导入</summary>
              <textarea
                placeholder="每行输入账号、姓名、初始密码、角色，用英文逗号分隔"
                value={batch}
                onChange={(e) => importText(e.target.value)}
              />
              <Button
                run={async () => {
                  await post(
                    prefix + 'users',
                    batch
                      .trim()
                      .split(/\r?\n/)
                      .map((l) => {
                        const [account, display_name, password, role] = l.split(',')
                        return {
                          account,
                          display_name,
                          password,
                          role,
                          class_id: role === 'admin' ? undefined : (person.class_id ?? q.data.classes[0]?.id),
                        }
                      }),
                  )
                  importText('')
                  q.refresh()
                }}
              >
                导入所选班级
              </Button>
            </details>
          </section>
          <section className="card">
            <h2>本地账号</h2>
            <table>
              <thead>
                <tr>
                  <th>账号</th>
                  <th>角色</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {q.data?.users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.account}
                      <br />
                      {u.display_name}
                    </td>
                    <td>
                      <select
                        value={u.role}
                        disabled={u.id === user.id}
                        onChange={(e) =>
                          q.set({
                            ...q.data,
                            users: q.data.users.map((v) => (v.id === u.id ? { ...v, role: e.target.value } : v)),
                          })
                        }
                      >
                        {['student', 'teacher', 'admin'].map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td>{u.is_active ? '启用' : '停用'}</td>
                    <td>
                      {u.id !== user.id && (
                        <Button
                          run={async () => {
                            await post(
                              prefix + 'users',
                              {
                                id: u.id,
                                role: u.role,
                                version: u.version,
                                is_active: u.is_active,
                                class_id: person.class_id ?? q.data.classes[0]?.id,
                              },
                              'PATCH',
                            )
                            q.refresh()
                          }}
                        >
                          绑定所选班级
                        </Button>
                      )}
                      {u.id !== user.id && (
                        <Button
                          kind="secondary"
                          run={async () => {
                            await api(prefix + 'users', {
                              method: 'PATCH',
                              headers: { 'content-type': 'application/json' },
                              body: JSON.stringify({
                                id: u.id,
                                role: u.role,
                                is_active: !u.is_active,
                                version: u.version,
                              }),
                            })
                            q.refresh()
                          }}
                        >
                          {u.is_active ? '停用' : '启用'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </State>
    </>
  )
}
function Cases() {
  const q = useData(prefix + 'cases'),
    [selected, set] = useState<any>(),
    [output, message] = useState<any>()
  return (
    <>
      <h1>题本校验与发布</h1>
      <State query={q}>
        <div className="cards">
          {q.data?.map((c) => (
            <section className="card" key={c.id}>
              <span className="tag">
                V{c.version}　{c.status}
              </span>
              <h2>{c.title}</h2>
              <p>发布新版本时自动归档上一版，既有任务沿用原版</p>
              {c.status === 'draft' && (
                <div className="row">
                  <Button
                    run={async () => {
                      set(c.id)
                      message(null)
                      const x = await post(prefix + 'cases/' + c.id + '/validate', {})
                      message(x)
                    }}
                  >
                    运行结构校验
                  </Button>
                  <Button
                    disabled={selected !== c.id || !output?.ok}
                    run={async () => {
                      await post(prefix + 'cases/' + c.id + '/publish', {})
                      q.refresh()
                    }}
                  >
                    审核发布
                  </Button>
                  <Button
                    kind="secondary"
                    run={async () => {
                      if (window.confirm('确认归档该草稿？')) {
                        await post(prefix + 'cases/' + c.id + '/archive', {})
                        q.refresh()
                      }
                    }}
                  >
                    归档草稿
                  </Button>
                </div>
              )}
            </section>
          ))}
        </div>
      </State>
      {output && <pre className="card">{JSON.stringify(output, null, 2)}</pre>}
    </>
  )
}
function Model() {
  const [health, report] = useState<any>(),
    [job, jobId] = useState(''),
    [evaluation, result] = useState<any>()
  const q = useData(prefix + 'ai-config'),
    [config, set] = useState<any>()
  React.useEffect(() => {
    if (q.data && !config) set(q.data.config)
  }, [q.data])
  return (
    <State query={q}>
      <h1>AI 工作流配置</h1>
      <section className="card">
        <div className="row">
          <Button
            run={async () => {
              report(null)
              report(await api(prefix + 'health/preflight'))
            }}
          >
            一键考前体检
          </Button>
          {health && (
            <b className={health.ok ? 'teal' : 'error'}>{health.ok ? '检查通过 · 可以开考' : '暂缓开考'}</b>
          )}
        </div>
        <div className="row">
          {health?.checks.map((x) => (
            <p key={x.name} className={x.ok ? 'tag' : 'error'}>
              {x.name}　{x.ok ? (x.value ?? '正常') : '检查失败'}
            </p>
          ))}
        </div>
      </section>
      {config && (
        <section className="card">
          <p>
            API Key　{q.data.api_key_set ? '服务端已配置' : '未配置'}　思考模式　{q.data.thinking}
          </p>
          <label>
            模型名称
            <input value={config.model} onChange={(e) => set({ ...config, model: e.target.value })} />
          </label>
          <label>
            追问超时（毫秒）
            <input
              type="number"
              value={config.coach_ms}
              onChange={(e) => set({ ...config, coach_ms: +e.target.value })}
            />
          </label>
          <label>
            逐项评分超时（毫秒）
            <input
              type="number"
              value={config.grader_ms}
              onChange={(e) => set({ ...config, grader_ms: +e.target.value })}
            />
          </label>
          <div className="pair">
            <label>
              单班日 Token 预算
              <input
                type="number"
                min="0"
                value={config.daily_tokens}
                onChange={(e) => set({ ...config, daily_tokens: +e.target.value })}
              />
            </label>
            <label>
              单生每小时追问上限
              <input
                type="number"
                value={config.coach_per_hour}
                onChange={(e) => set({ ...config, coach_per_hour: +e.target.value })}
              />
            </label>
          </div>
          <label>
            补充禁用词，每行一个
            <textarea
              value={config.banned.join('\n')}
              onChange={(e) => set({ ...config, banned: e.target.value.split('\n') })}
            />
          </label>
          <div className="row">
            {['coach', 'grader'].map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={config.skills.includes(k)}
                  onChange={(e) =>
                    set({
                      ...config,
                      skills: e.target.checked ? [...config.skills, k] : config.skills.filter((s) => s !== k),
                    })
                  }
                />
                {k === 'coach' ? '启用追问' : '启用逐项初评'}
              </label>
            ))}
          </div>
          <Button
            run={async () => {
              await post(
                prefix + 'ai-config',
                {
                  version: q.data.version,
                  config: { ...config, banned: config.banned.map((b) => b.trim()).filter(Boolean) },
                },
                'PATCH',
              )
              q.refresh()
            }}
          >
            保存配置
          </Button>
          　
          {q.data.offline_eval ? (
            <Button
              kind="secondary"
              run={async () => {
                jobId((await post(prefix + 'eval-suite/run', {})).job_id)
                result(null)
              }}
            >
              安排真实评测
            </Button>
          ) : (
            <small>完整回归评测请在本地开发环境运行。</small>
          )}
          {job && (
            <Button run={async () => result(await api(prefix + 'eval-suite/run?id=' + job))}>查看评测结果</Button>
          )}
          {evaluation && (
            <pre>
              {JSON.stringify(
                { 状态: evaluation.status, 上次评测: evaluation.report?.metrics ?? evaluation.report?.totals },
                null,
                2,
              )}
            </pre>
          )}
        </section>
      )}
    </State>
  )
}
function Audit() {
  const [filters, set] = useState({}),
    [query, search] = useState('')
  const q = useData(prefix + 'audit?' + query)
  return (
    <State query={q}>
      <h1>安全审计</h1>
      <div className="row">
        {['prompt_version', 'skill_content_hash', 'kb_version'].map((k) => (
          <input key={k} placeholder={k} onChange={(e) => set({ ...filters, [k]: e.target.value })} />
        ))}
        <button
          onClick={() =>
            search(new URLSearchParams(Object.entries<string>(filters).filter(([, v]) => !!v)).toString())
          }
        >
          筛选
        </button>
      </div>
      {q.data && (
        <Kpis
          data={{
            人机一致率: q.data.agreement == null ? '—' : q.data.agreement + '%',
            待复核占比: +q.data.stats.total
              ? ((100 * q.data.stats.pending) / q.data.stats.total).toFixed(1) + '%'
              : '—',
            本页拦截: q.data.invocations.filter((x) => x.status === 'blocked').length,
            本页Token:
              q.data.invocations.length && q.data.invocations.every((x) => x.usage_json?.total_tokens != null)
                ? q.data.invocations.reduce((s, x) => s + x.usage_json.total_tokens, 0)
                : '—',
          }}
        />
      )}
      <div className="cards">
        <section className="card">
          <h3>事件操作</h3>
          <table>
            <tbody>
              {q.data?.logs.map((x) => (
                <tr key={x.id}>
                  <td>{x.actor_role}</td>
                  <td>
                    {x.action}　{x.target_type}
                  </td>
                  <td>{date(x.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h3>模型请求与溯源</h3>
          <table>
            <thead>
              <tr>
                <th>节点</th>
                <th>模型</th>
                <th>状态</th>
                <th>耗时</th>
                <th>请求标识</th>
              </tr>
            </thead>
            <tbody>
              {q.data?.invocations.map((x) => (
                <tr key={x.id}>
                  <td>
                    {x.node_role}　{x.usage_json?.stage}
                  </td>
                  <td>
                    {x.model_name}
                    <br />
                    {x.kb_version} · {x.usage_json?.total_tokens ?? '—'} Token
                  </td>
                  <td>
                    {x.status}　HTTP {x.usage_json?.http ?? '—'}
                  </td>
                  <td>{x.latency_ms}</td>
                  <td>{x.usage_json?.request_id ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <button className="secondary" onClick={() => go('cases')}>
        返回题本
      </button>
    </State>
  )
}
createRoot(document.getElementById('root')!).render(
  <Shell
    role="admin"
    nav={{
      users: '账号管理',
      cases: '题本审校',
      knowledge: '知识资产中心',
      'ai-config': '工作流与评测',
      audit: '审计记录',
    }}
  >
    {(r: string, u: any) =>
      r === 'users' ? (
        <Users user={u} />
      ) : r === 'cases' ? (
        <Cases />
      ) : r === 'knowledge' ? (
        <Knowledge />
      ) : r === 'ai-config' ? (
        <Model />
      ) : (
        <Audit />
      )
    }
  </Shell>,
)
