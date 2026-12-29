import React, { useEffect, useState, useRef } from 'react'
import { api, post, State, Button, Empty, useData } from '@andun/ui-kit'
const base = 'admin/kb/versions'
const types = {
  regulation: '规程法规',
  standard: '标准条款',
  process_card: '工艺卡',
  sop: '操作规程',
  hazard_case: '隐患案例',
  visual_example: '案例图',
  question: '题目',
  answer_key: '标准答案',
  rubric: '采分点',
}
const groups = [Object.keys(types).slice(0, 5), ['visual_example'], ['question', 'answer_key', 'rubric'], []]
const tabs = ['规程与标准', '案例与标注', '题库与评分', '版本发布']
function Picture({ a, edit, path, clauses, disabled }: any) {
  const [src, set] = useState(''),
    [error, fail] = useState('')
  const anchor = useRef<number[]>(),
    box = useRef<number[]>()
  const [draft, draw] = useState<number[]>()
  const q = useData(a.media_url ? path + '/preview?ref=' + encodeURIComponent(a.kb_ref) : '')
  useEffect(() => () => { if(src) URL.revokeObjectURL(src) },[src])
  const image = src || q.data?.src
  const pos = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v)))
  }
  const patch = (i: number, p: any) =>
    edit({ ...a, annotations_json: a.annotations_json.map((x, j) => (i === j ? { ...x, ...p } : x)) })
  async function upload(f: File) {
    if (!f) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5242880)
      throw Error('请上传 5 MB 以内的 JPG、PNG 或 WebP')
    const img = await createImageBitmap(f),
      canvas = document.createElement('canvas')
    canvas.width = Math.min(1920, img.width)
    canvas.height = (canvas.width * img.height) / img.width
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    img.close()
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('图片转换失败'))), 'image/jpeg', 0.93),
    )
    const ticket = await post(path + '/uploads/presign', {})
    if (blob.size > 5242880) throw Error('图片转换后超过 5 MB，请缩小图片')
    if (!(await fetch(ticket.url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob })).ok)
      throw Error('上传未成功，请重试')
    set(URL.createObjectURL(blob))
    edit({ ...a, media_url: null, upload: ticket.object_key, annotations_json: [] })
    fail('')
  }
  return (
    <>
      <label>
        上传图片 · 拖动框选异常区
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => upload(e.target.files![0]).catch((err) => fail(err.message))}
        />
      </label>
      {(error || q.error) && <p className="error">{error || q.error}</p>}
      {image && (
        <div
          className="drawing"
          onPointerDown={(e) => {
            if (disabled) return
            anchor.current = pos(e)
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!anchor.current) return
            const [x, y] = anchor.current,
              [u, v] = pos(e)
            box.current = [Math.min(x, u), Math.min(y, v), Math.abs(x - u), Math.abs(y - v)]
            draw(box.current)
          }}
          onPointerUp={() => {
            const b = box.current
            if (b && b[2] > 0.01 && b[3] > 0.01)
              edit({
                ...a,
                annotations_json: [
                  ...a.annotations_json,
                  { box: b, description: '', standard_ref: clauses[0]?.kb_ref, tag: a.device_tags[0] ?? '' },
                ],
              })
            anchor.current = box.current = undefined
            draw(undefined)
          }}
        >
          <img src={image} />
          {[...a.annotations_json.map((o) => o.box), draft].filter(Boolean).map(([x, y, w, h], i) => (
            <i
              key={i}
              style={{ left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }}
            />
          ))}
        </div>
      )}
      {a.annotations_json.map((o, i) => (
        <section key={i}>
          <label>
            标注 {i + 1} · 位号
            <input value={o.tag} onChange={(e) => patch(i, { tag: e.target.value })} />
          </label>
          <label>
            异常说明
            <input value={o.description} onChange={(e) => patch(i, { description: e.target.value })} />
          </label>
          <label>
            绑定条款
            <select value={o.standard_ref} onChange={(e) => patch(i, { standard_ref: e.target.value })}>
              {clauses.map((c) => (
                <option key={c.kb_ref} value={c.kb_ref}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <button
            className="secondary"
            onClick={() => edit({ ...a, annotations_json: a.annotations_json.filter((_, j) => i !== j) })}
          >
            删除标注 {i + 1}
          </button>
        </section>
      ))}
    </>
  )
}
export default function Knowledge() {
  const versions = useData(base),
    [vid, pick] = useState(''),
    [tab, switchTab] = useState(0),
    [a, edit] = useState<any>(),
    [newItem, create] = useState(false),
    [code, name] = useState(''),
    [notice, say] = useState(''),
    [dialog, show] = useState(false),
    [query, search] = useState('')
  const id = vid || versions.data?.find((x) => x.status === 'published')?.id
  const path = base + '/' + id,
    q = useData(id ? path + '/assets' : ''),
    diff = useData(tab === 3 && id ? path + '/diff' : '')
  const items = q.data?.assets ?? [],
    v = q.data?.version,
    draft = v?.status === 'draft',
    d = diff.data
  const list = items.filter(
    (x) => groups[tab].includes(x.asset_type) && (x.title + x.kb_ref).toLowerCase().includes(query.toLowerCase()),
  )
  const choose = (x?: any, fresh = false) => {
    edit(x)
    create(fresh)
  }
  useEffect(() => {
    choose(list[0])
  }, [tab, q.data])
  const refresh = () => {
    q.refresh()
    versions.refresh()
    diff.refresh()
  }
  const update = (k: string, value: any) => edit({ ...a, [k]: value })
  async function save(method: string) {
    if (method === 'DELETE' && !window.confirm('从本草稿删除 ' + a.title + '？')) return
    await post(path + '/assets', { ...a, expected_version: v.revision }, method)
    say(method === 'DELETE' ? '已从草稿删除' : '草稿已保存')
    refresh()
  }
  const blocked = d?.warnings.length || d?.stale || d?.checks.some((x) => !x.ok)
  return (
    <>
      <h1>AI 知识资产中心</h1>
      <State query={versions}>
        <section className="card row spread">
          <select
            aria-label="知识版本"
            value={id ?? ''}
            onChange={(e) => {
              pick(e.target.value)
              say('')
            }}
          >
            {versions.data?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.version_code} · {{ published: '线上', archived: '归档', draft: '草稿' }[v.status]}
              </option>
            ))}
          </select>
          <div className="row">
            <input placeholder="新版本号，如 kb-2.0" value={code} onChange={(e) => name(e.target.value)} />
            <Button
              run={async () => {
                const x = await post(base, { version_code: code })
                pick(x.id)
                name('')
                versions.refresh()
                say('已从线上版本复制草稿')
              }}
            >
              新建草稿
            </Button>
          </div>
        </section>
      </State>
      <div className="tabs">
        {tabs.map((t, i) => (
          <button
            key={t}
            className={i === tab ? '' : 'secondary'}
            onClick={() => {
              switchTab(i)
              search('')
              say('')
            }}
          >
            {t}
          </button>
        ))}
        <span>{notice}</span>
      </div>
      <State query={q}>
        {tab === 3 ? (
          <section className="card">
            <h2>
              {v?.version_code} · {draft ? '发布前检查' : '已冻结'}
            </h2>
            {!draft ? (
              <p style={{ overflowWrap: 'anywhere' }}>{v?.content_hash}</p>
            ) : (
              <State query={diff}>
                {d && (
                  <>
                    <p>
                      独立回归通过 {d.checks.filter((x) => x.ok).length} / 5　变更 {d.diff.length} 项　风险{' '}
                      {d.warnings.length} 项
                    </p>
                    {d.stale && <p className="error">线上版本已变化，请基于最新版新建草稿</p>}
                    {d.warnings.map((x, i) => (
                      <p key={i} className="error">
                        {x.kb_ref}　{x.reason}
                      </p>
                    ))}
                    <button onClick={() => show(true)}>查看 Diff 与发布</button>
                    {dialog && (
                      <div className="drawer">
                        <section className="card">
                          <div className="row spread">
                            <h2>线上与草稿差异</h2>
                            <button className="secondary" onClick={() => show(false)}>
                              关闭
                            </button>
                          </div>
                          {d.checks.map((x, i) => (
                            <p key={i} className={x.ok ? 'teal' : 'error'}>
                              {x.ok ? '✓' : '×'}　{x.role} · {x.mode} · {x.audience}　{x.tags.join(' / ')}　
                              {x.missing.join(' ')}
                            </p>
                          ))}
                          {d.warnings.map((x, i) => (
                            <p className="error" key={i}>
                              {x.kb_ref}　{x.reason}
                            </p>
                          ))}
                          {d.diff.map((x) => (
                            <details key={x.kb_ref} open>
                              <summary>
                                {!x.before ? '新增' : !x.after ? '删除' : '修改'}　{x.kb_ref}
                              </summary>
                              {Object.keys({ ...x.before, ...x.after })
                                .filter((k) => JSON.stringify(x.before?.[k]) !== JSON.stringify(x.after?.[k]))
                                .map((k) => (
                                  <p className="delta" key={k}>
                                    {k}
                                    <br />
                                    <del>{JSON.stringify(x.before?.[k])}</del> →{' '}
                                    <b>{JSON.stringify(x.after?.[k])}</b>
                                  </p>
                                ))}
                            </details>
                          ))}
                          <Button
                            disabled={!!blocked}
                            run={async () => {
                              const r = await post(path + '/publish', {
                                expected_version: d.revision,
                                hash: d.hash,
                              })
                              say(r.kb_version + ' 已发布')
                              show(false)
                              refresh()
                            }}
                          >
                            确认发布
                          </Button>
                        </section>
                      </div>
                    )}
                  </>
                )}
              </State>
            )}
          </section>
        ) : (
          <div className="kbCols">
            <section className="card scrollList">
              <div className="row">
                <input placeholder="按标题或编号查找" value={query} onChange={(e) => search(e.target.value)} />
                {draft && (
                  <button
                    onClick={() =>
                      choose(
                        {
                          asset_type: groups[tab][0],
                          title: '',
                          kb_ref: '',
                          content_text: '',
                          applicable_roles: ['operator', 'safety'],
                          case_codes: ['ethanol_export'],
                          device_tags: [],
                          hazard_tags: [],
                          annotations_json: [],
                          allow_in_grader: tab !== 1,
                          allow_in_coach: false,
                          allow_in_exam: false,
                        },
                        true,
                      )
                    }
                  >
                    ＋ 新增
                  </button>
                )}
              </div>
              <p>共 {list.length} 项</p>
              {list.map((x) => (
                <button
                  className={x.kb_ref === a?.kb_ref ? 'selected' : 'secondary'}
                  key={x.kb_ref}
                  onClick={() => choose(x)}
                >
                  {x.title}
                  <small>
                    {types[x.asset_type]} · {x.kb_ref}
                  </small>
                </button>
              ))}
            </section>
            <section className="card">
              {a ? (
                <>
                  <div className="row spread">
                    <h2>{newItem ? '新增资产' : a.title}</h2>
                    <span className="tag">{draft ? '草稿 · 可编辑' : '只读快照'}</span>
                  </div>
                  <fieldset disabled={!draft} style={{ border: 0, minWidth: 0, padding: 0 }}>
                    <div className="pair">
                      <label>
                        类型
                        <select
                          disabled={!newItem}
                          value={a.asset_type}
                          onChange={(e) => update('asset_type', e.target.value)}
                        >
                          {groups[tab].map((k) => (
                            <option key={k} value={k}>
                              {types[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        引用编号
                        <input
                          disabled={!newItem}
                          value={a.kb_ref}
                          onChange={(e) => update('kb_ref', e.target.value)}
                        />
                      </label>
                    </div>
                    <label>
                      标题
                      <input value={a.title} onChange={(e) => update('title', e.target.value)} />
                    </label>
                    {tab === 1 ? (
                      <Picture
                        key={id + (newItem ? 'new' : a.kb_ref)}
                        a={a}
                        edit={edit}
                        path={path}
                        clauses={items.filter((x) => ['regulation', 'standard', 'process_card', 'sop', 'hazard_case'].includes(x.asset_type))}
                        disabled={!draft}
                      />
                    ) : (
                      <label>
                        正文与适用范围
                        <textarea
                          value={a.content_text}
                          onChange={(e) => update('content_text', e.target.value)}
                        />
                      </label>
                    )}
                    <div className="pair">
                      {Object.entries({
                        applicable_roles: '岗位',
                        case_codes: '案例',
                        device_tags: '位号',
                        hazard_tags: '隐患标签',
                      }).map(([k, t]) => (
                        <label key={k}>
                          {t} · 逗号分隔
                          <input
                            value={a[k].join(',')}
                            onChange={(e) =>
                              update(k, e.target.value ? e.target.value.split(/[,，]/).map((s) => s.trim()) : [])
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <div className="row">
                      {Object.entries({
                        allow_in_coach: '助教',
                        allow_in_exam: '考试',
                        allow_in_grader: '评阅',
                      }).map(([k, t]) => (
                        <label className="row" key={k}>
                          <input type="checkbox" checked={a[k]} onChange={(e) => update(k, e.target.checked)} />
                          {t}
                        </label>
                      ))}
                    </div>
                    {['rubric', 'answer_key', 'hazard_case', 'visual_example', 'question'].includes(
                      a.asset_type,
                    ) &&
                      (a.allow_in_coach || a.allow_in_exam) && <p className="error">隔离误配，保存后将阻断发布</p>}
                  </fieldset>
                  {draft && (
                    <div className="row">
                      <Button run={() => save(newItem ? 'POST' : 'PATCH')}>保存草稿</Button>
                      {!newItem && (
                        <Button kind="warning" run={() => save('DELETE')}>
                          删除条目
                        </Button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <Empty />
              )}
            </section>
          </div>
        )}
      </State>
    </>
  )
}
