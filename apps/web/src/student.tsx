import React,{useState,useEffect,useRef,lazy,Suspense} from 'react'
import {createRoot} from 'react-dom/client'
import {fetchEventSource} from '@microsoft/fetch-event-source'
import {Shell,State,Empty,Button,api,post,headers,go,useData,nowId,roleName,date,Gallery,msg} from '@andun/ui-kit'
import {devices,kinds,labels,reading,type Tag} from '@andun/shared-schema'
import './base.css'
const View=lazy(()=>import('./viewport'))
const prefix='student/attempts/'
const tagName=(tag:string)=>devices[tag]?.[0]??tag
async function start(task_id:string,role:string,variant=false){
 const a=await post('student/attempts',{task_id,role,variant})
 go('workstation/'+role+'/'+a.id)
}
function Tasks(){
 useEffect(()=>{void import('./viewport').then(()=>import('./plant/parts.js')).then(m=>m.preload()).catch(()=>undefined)},[])
 const q=useData('student/tasks'),[filter,set]=useState('all'),[code,input]=useState(''),[active,find]=useState('')
 const tasks=q.data?.filter(t=>active?t.id===active:filter==='all'||filter===t.mode||filter==='done'&&t.attempts.some(x=>x.status!=='in_progress'))
 return <><div className="row spread"><h1>我的任务</h1><div className="row"><input placeholder="输入六位任务码" value={code} onChange={e=>input(e.target.value)} maxLength={6}/><Button run={async()=>{const r=await post('student/tasks/join',{task_code:code});find(r.task_id);q.refresh()}}>加入任务</Button></div></div><div className="tabs row">{Object.entries({all:'全部',train:'训练',exam:'考试',done:'已完成'}).map(([k,v])=><button key={k} className={!active&&filter===k?'':'secondary'} onClick={()=>{find('');set(k)}}>{v}</button>)}</div>
 <State query={q}><div className="cards">{tasks?.length===0&&<Empty text="暂无任务，可输入任务码加入"/>}{tasks?.map(t=><section className="card task" key={t.id}><div className="row spread"><span className={'tag '+t.mode}>{t.mode==='exam'?'考试':'训练'}</span><small>{t.class_name}　{t.course}</small></div><h2>{t.title}</h2><p>截止时间　{date(t.end_at)}</p><div className="pair">{['safety','operator'].map(role=>{
 const prev=t.attempts.find(a=>a.role===role),done=prev&&prev.status!=='in_progress'
 return <div key={role}><img src={role==='safety'?'./patrol.jpg':'./control.jpg'}/><h3>{roleName(role)}</h3><div className="row">{(!done||t.mode==='train')&&<Button run={()=>start(t.id,role)}>{!prev?'开始任务':done?'再练一次':'继续作答'}</Button>}{done&&<button className="secondary" onClick={()=>go('report/'+prev.id)}>查看结果</button>}</div></div>
 })}</div></section>)}</div></State></>
}
function listen(path:string,send:(m:any)=>void,error:(s:string)=>void){
 const controller=new AbortController()
 fetchEventSource('./api/'+path+'/events/stream',{headers:headers(),signal:controller.signal,openWhenHidden:true,onmessage(e){if(e.data)send({type:e.event,...JSON.parse(e.data)})},onerror(e){throw e},onclose(){throw Error('事件连接中断')}}).catch(()=>{if(!controller.signal.aborted)error('事件连接中断，请重连')})
 return ()=>controller.abort()
}
const initial={judgment:'',reason:'',action:''}
function Work({id}:any){
 const path=prefix+id,q=useData(path)
 if(!q.data)return <State query={q}/>
 if(q.data.status!=='in_progress'){go('report/'+id);return null}
 return <Active initialData={q.data} path={path}/>
}
function Active({initialData,path}:any){
 const [data,set]=useState(initialData),[err,fail]=useState(''),[tag,select]=useState<Tag>(data.role==='operator'?'PT-101':'PI-101A'),[method,check]=useState(data.role==='operator'?'dcs_trend':'visual'),[hazard,categorize]=useState('process_param'),[note,noteSet]=useState(''),[tool,equip]=useState('none'),[capture,mark]=useState<any>(),[draft,edit]=useState(initial),[coach,tell]=useState(data.reply?.body?.text??data.reply?.body?.error_code??''),[busy,lock]=useState(false),[refresh,retry]=useState(0),[hint,prompt]=useState(false),[confirm,request]=useState(false)
 const pending=useRef<string>(),version=useRef(data.version),writing=useRef(false),waiting=useRef(false)
 const train=data.mode==='train',desk=data.role==='operator',s=data.signal
 useEffect(()=>listen(path,m=>{
 if(m.type==='signal')set(d=>m.version===d.version&&m.signal.signal_time>d.signal.signal_time?{...d,signal:m.signal,history:[...d.history.slice(-29),m.signal]}:d)
 if(m.event_id&&pending.current&&m.event_id!==pending.current)return
 if(train&&m.type==='token')tell(t=>t==='正在核对信息…'?m.delta:t+m.delta)
 if(train&&m.type==='done'){waiting.current=false;tell(m.text)}
 if(train&&m.type==='error'){waiting.current=false;tell(m.cause??m.error_code);api(path).then(v=>set(d=>v.version>=d.version?v:d)).catch(e=>fail(msg(e)))}
 },fail),[data.version,refresh])
 async function send(kind:string,values:any={}){
 if(writing.current)throw Error('请等待本次操作完成')
 writing.current=true;lock(true)
 try{
 const event_id=nowId();if(kind==='coach')pending.current=event_id
 const x=await post(path+'/'+kind,{event_id,expected_version:version.current,...values})
 version.current=x.version
 if(kind==='submit'){go('report/'+data.id);return x}
 const latest=await api(path)
 set(latest);version.current=latest.version
 if(latest.reply&&kind==='coach'&&latest.reply.body.event_id===x.event_id){waiting.current=false;tell(latest.reply.body.text??latest.reply.body.error_code)}
 return x
 }finally{writing.current=false;lock(false)}
 }
 useEffect(()=>{
 if(!train||data.evidence.length||data.step>1)return
 const timer=setTimeout(()=>{if(document.querySelector('.dragging')||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName??''))return
 send('intervene',{kind:'stall_detected'}).then(r=>prompt(r.show)).catch(e=>fail(msg(e)))},61000)
 return()=>clearTimeout(timer)
 },[data.step,data.evidence.length])
 const left=Math.max(0,Math.ceil((Date.parse(initialData.deadline)-initialData.now)/1000)-(s.signal_time-initialData.signal.signal_time))
 useEffect(()=>{if(!train&&data.deadline&&left<=0&&!writing.current)send('submit').catch(e=>fail(msg(e)))},[left])
 const save=async()=>{
 if(!note.trim())throw Error('请记录本次观察')
 let object_key
 if(capture?.shot){
 const upload=await post(path+'/uploads/presign',{})
 const response=await fetch(upload.url,{method:'PUT',body:await (await fetch(capture.shot)).blob(),headers:{'content-type':'image/jpeg'}})
 if(!response.ok)throw Error('截图上传未完成，请重试')
 object_key=upload.object_key
 }
 await send('evidence',{step:data.step,signal_time:capture?.time??s.signal_time,source_id:tag,inspection_method:method,hazard_category:hazard,note,tool,object_key,camera_or_tag:capture?.name,pose:capture?.pose,box:capture?.area?[Math.max(0,capture.u-capture.area[0]/2),Math.max(0,capture.v-capture.area[1]/2),...capture.area]:undefined})
 noteSet('');mark(null)
 }
 const ask=async()=>{
 if(waiting.current)return
 tell('正在核对信息…');waiting.current=true;prompt(false)
 try{await send('coach')}catch(e){waiting.current=false;tell('');throw e}
 }
 const operation=async x=>{if(train&&!data.checked&&x.action==='set_pid'&&!confirm){const r=await send('intervene',{kind:'skip'});if(r.show){request(true);return}}request(false);await send('operation',{...x,step:data.step,signal_time:s.signal_time})}
 const decide=async()=>{await send('step',{step:data.step,signal_time:s.signal_time,...draft});edit(initial);mark(null);if(train&&data.step===0&&!waiting.current)await ask()}
 const tools={none:'未选工具',infrared:'红外测温枪',vibration:'听音棒与测振仪',gas:'便携气体检测仪'}
 const tip={visual:'观察表盘、设备与周边环境。',audio_smell:'挥发、刺激或剧毒介质严禁靠近嗅闻。',inquire:'核对天气、负荷、交接和未完事项。',instrument_check:'使用匹配的专用工具，先空手模拟操作。',dcs_trend:'核对趋势、报警时间和联锁状态。'}
 return <><div className="row spread stepbar"><div><b>{data.title}</b>　{roleName(data.role)}　{train?'训练':'考试'}</div><div className="row">{['01 找证据','02 做决定','03 看错因再练'].map((k,i)=><span key={k} className={(data.step?1:0)===i?'currentStep':''}>{k}</span>)}</div><div className="row">{!train&&<b>{Math.floor(left/60)} 分 {left%60} 秒</b>}<button className="secondary" onClick={()=>go('tasks')}>保存退出</button><Button disabled={busy} run={()=>send('submit')}>交卷</Button></div></div>
 <section className="handover"><div><b>工况</b>　乙醇外输　{data.weather}　PT-101　0.28–0.35 MPa(g)　FT-101　16–22 m³/h</div><div><b>交接</b>　{data.handover}</div><div><b>职责</b>　{desk?'监控、对讲与授权范围内的调节，联锁仅核查':'现场巡检、留证与报告，无中控操作权限'}</div></section>
 {err&&<p className="error">{err} <button onClick={()=>{fail('');retry(refresh+1)}}>重连</button></p>}
 <div className="workstation"><Suspense fallback={<div className="skeleton">载入巡检单元…</div>}><View data={data} choose={select} tool={tool} mark={mark} operate={data.step<2?operation:null}/></Suspense>
 <aside className="side">{confirm&&<div className="notice">尚未记录独立核实。再次写入将保留操作记录。</div>}
 {data.step<2&&<section className="card"><div className="row spread"><h3>01　现场记录</h3><span className="tag">已存 {data.evidence.length} 条</span></div>
 {!desk&&<label>工具<select value={tool} onChange={e=>{const k=e.target.value;equip(k);if(k!=='none'){check('instrument_check');select(k==='gas'?'GD-101':k==='infrared'?'TT-101':'VT-101')}}}>{Object.entries(tools).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
 <label>位号<select value={tag} onChange={e=>select(e.target.value as Tag)}>{Object.keys(devices).map(k=><option value={k} key={k}>{k}　{tagName(k)}</option>)}</select></label>
 <div className="readout">{reading(s.values[tag])}</div>
 <div className="pair"><label>检查方式<select value={method} onChange={e=>check(e.target.value)}>{Object.entries(labels).filter(([k])=>desk?['dcs_trend','inquire','visual'].includes(k):k!=='dcs_trend').map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label><label>隐患类别<select value={hazard} onChange={e=>categorize(e.target.value)}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 {train&&<p className="muted">{tip[method]}</p>}<textarea placeholder="观察记录" aria-label="观察记录" value={note} onChange={e=>noteSet(e.target.value)}/>
 {capture&&<div className="row"><img width="94" src={capture.shot}/><button className="secondary" onClick={()=>mark(null)}>移除截图</button></div>}
 <div className="row"><Button disabled={busy} run={save}>保存证据</Button><Button disabled={busy} kind="secondary" run={()=>operation({action:'radio',tag})}>对讲核实</Button></div>
 {data.operations.some(o=>o.payload.action==='radio')&&<p>对讲请求已记录{data.feedback?'，回执见下方':'，等待回执'}</p>}
 {data.evidence.map(v=><details key={v.event_id}><summary>{v.source_id}　{labels[v.inspection_method]}</summary>{v.note}　{reading(v.signal_snapshot.values[v.source_id])}</details>)}</section>}
 <section className="card"><h3>02　{data.step?'复判':'初判'}</h3>
 {data.feedback&&<p className="notice">{data.feedback}</p>}{data.changes.map(e=><details key={e.event_id}><summary>{e.step?'复判':'初判'}记录</summary>{e.payload.judgment}　{e.payload.reason}　{e.payload.action}</details>)}
 {data.step<2?<>{Object.entries({judgment:'风险判断',reason:'判断依据',action:'岗位处置'}).map(([k,v])=><textarea key={k} aria-label={v} placeholder={v} value={draft[k]} onChange={e=>edit({...draft,[k]:e.target.value})}/>)}<Button disabled={busy} run={decide}>{data.step?'提交复判':'提交初判'}</Button></>:<Button run={()=>send('submit')}>确认交卷</Button>}</section>
 {train&&data.step<2&&<section className="card"><h3>AI 追问</h3>{coach&&<p aria-live="polite">{coach}</p>}<Button disabled={busy} kind="secondary" run={ask}>{hint?'查看提示':coach?.includes('_')?'重试':'发起追问'}</Button>{coach?.includes('_')&&data.can_skip&&<Button kind="secondary" run={async()=>{await send('intervene',{kind:'coach_unavailable'});tell('已记录追问服务不可用')}}>记录失败并跳过</Button>}</section>}</aside></div></>
}
function Report({id}:any){
 const q=useData(prefix+id+'/report'),d=q.data,[reason,set]=useState(''),[other,view]=useState(false),[error,fail]=useState('')
 useEffect(()=>{if(d?.ai_status==='pending')return listen(prefix+id,e=>{if(e.type.startsWith('grade_')||e.type==='ready'&&e.ai_status!=='pending')q.refresh()},fail)},[d?.ai_status])
 return <State query={q}>{d&&<><div className="row spread"><h1>03　{d.release?'看错因再练':'已交卷'}</h1><button onClick={()=>go('tasks')}>返回任务</button></div><section className="card"><h2>{{pending:'评阅中',failed:'评阅失败，待教师复核',completed:'评阅完成'}[d.ai_status]}</h2>{error&&<button onClick={q.refresh}>重新获取结果</button>}{!d.release?'考试结果尚未开放':<><p>规则分　{d.rule_score} / 60　　综合分　{d.final_score??'待确认'}　　安全红线　{d.redline_hits.length} 项</p>{d.redline_hits.map(r=><p className="error" key={r.event_id}>{r.reason}</p>)}<table><thead><tr><th>层次</th><th>环节</th><th>判定</th><th>依据与原话</th></tr></thead><tbody>{d.assessments.map((v,i)=><tr key={i}><td>{{ai:'AI',teacher:'教师',rule:'规则'}[v.layer]}</td><td>{{clue:'异常线索',risk:'判断依据',duty:'岗位职责',trace:'观察记录',verify:'核实',review:'复判',safety:'安全边界',...labels}[v.rubric_item_id]}</td><td>{{hit:'达到',miss:'遗漏',uncertain:'存疑'}[v.verdict]}</td><td>{v.reason} <mark>{v.quote_text}</mark></td></tr>)}</tbody></table></>}</section>
 {d.release&&<><div className="row tabs"><button onClick={()=>view(!other)}>{other?'收起对面岗位':'查看对面岗位此刻视角'}</button>{d.mode==='train'&&<Button run={()=>start(d.task_id,d.role,true)}>低温交接变式补练</Button>}<input placeholder="申诉理由" value={reason} onChange={e=>set(e.target.value)}/><Button kind="secondary" run={async()=>{await post(prefix+id+'/appeals',{reason,event_id:nowId(),expected_version:d.version});set('');q.refresh()}}>提交申诉</Button></div>{other&&<Suspense fallback="载入中"><View readonly data={{...d,role:d.role==='operator'?'safety':'operator'}}/></Suspense>}{d.mode==='train'&&<Gallery path={prefix+id+'/images'}/>}</>}</>}</State>
}
function Profile(){
 const q=useData('student/profile')
 return <State query={q}><h1>能力记录</h1>{q.data?.length?<section className="card"><div className="row spread">{Object.entries({clue:'识别',verify:'核实',risk:'研判',duty:'职责',review:'复判'}).map(([k,v])=><div key={k}>{v}<svg width="140" height="44"><polyline stroke="#12796c" strokeWidth="2" fill="none" points={q.data.slice().reverse().map((a,i)=>[i*135/Math.max(1,q.data.length-1),a.hits.includes(k)?6:36].join(',')).join(' ')}/></svg></div>)}</div><table><tbody>{q.data.map(a=><tr key={a.id}><td>{a.title}</td><td>{roleName(a.role)}</td><td>{date(a.submitted_at)}</td><td>{a.final_score??'待评分'}</td><td>{a.needs_review?'待复核':a.redline_failed?'红线待处置':'待教学确认'}</td><td><button onClick={()=>go('report/'+a.id)}>详情</button></td></tr>)}</tbody></table></section>:<Empty/>}</State>
}
createRoot(document.getElementById('root')!).render(<Shell role="student" nav={{tasks:'我的任务',profile:'能力记录'}}>{(route:string)=>{const [page,k,id]=route.split('/');return page==='workstation'?<Work id={id}/>:page==='report'?<Report id={k}/>:page==='profile'?<Profile/>:<Tasks/>}}</Shell>)


if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')