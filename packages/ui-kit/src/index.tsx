import React,{useState,useEffect} from 'react'
import './theme.css'
import './workbench.css'
import {motion} from 'framer-motion'
export const access=()=>sessionStorage.getItem('andun')??''
export const headers=()=>({authorization:'Bearer '+access()})
export const post=(path:string,data:any,method='POST')=>api(path,{method,body:JSON.stringify(data),headers:{'content-type':'application/json'}})
export async function api(path:string,init:RequestInit={}){
 const res=await fetch('./api/'+path,{...init,headers:{...headers(),...(init.headers as any)}})
 if(res.status===401&&path!=='auth/login'){sessionStorage.removeItem('andun');location.replace(appRoot+'login')}
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.message||'请求未成功'),{code:data.error_code,status:res.status})
 if(data?.signal&&Array.isArray(data.trail)){
 const tags=Object.keys(data.signal.values)
 data.history=data.trail.map(([signal_time,...cells]:any[])=>({signal_time,values:Object.fromEntries(tags.map((tag,i)=>{
 const [value,level,alarm]=cells[i]
 return [tag,{tag,unit:data.signal.values[tag].unit,value,level,alarm:alarm??undefined}]
 }))}))
 data.history.push(data.signal)
 delete data.trail
 }
 return data
}
const appRoot=new URL(document.baseURI).pathname
const appPath=()=>'/'+location.pathname.slice(appRoot.length)
const domain=()=>appPath().match(/^\/(student|teacher|admin)(?:\/|\.html)/)?.[1]??'student'
const locationRoute=()=>location.hash.slice(1)||appPath().replace(/^\/(student|teacher|admin)\//,'').replace(/^attempts\/([^/]+)\/report$/,'report/$1').replace(/^model$/,'ai-config')
function navigate(name:string,role=domain(),replace=false){
 const route=name.replace(/^report\/([^/]+)$/,'attempts/$1/report')
 history[replace?'replaceState':'pushState'](null,'',appRoot+role+'/'+route)
 dispatchEvent(new Event('popstate'))
}
export const go=(name:string)=>navigate(name)
export const nowId=()=>crypto.randomUUID()
export const jobs={safety:'安全员',operator:'中控员'}
export const roleName=(role:string)=>jobs[role]??role
export const date=(s:any)=>s?new Date(s).toLocaleString('zh-CN',{hour12:false}):'不限'
export const msg=(e:any)=>e?.message??'服务不可用'
export const logout=()=>{sessionStorage.removeItem('andun');location.replace(appRoot+'login')}
export function useData(path:string){
 const [entry,store]=useState<{key:string,value:any}>(),set=(value:any)=>store({key:path,value}),data=entry?.key===path?entry.value:undefined,[error,fail]=useState(''),[n,bump]=useState(0)
 useEffect(()=>{let active=true;fail('');if(path)api(path).then(d=>active&&set(d)).catch(e=>active&&fail(msg(e)));return()=>{active=false}},[path,n])
 return {data,set,error,refresh:()=>bump(n=>n+1)}
}
export function Kpis({data}:any){return <div className="kpis">{Object.entries<any>(data).map(([k,v])=><section className="card" key={k}><small>{k}</small><b>{v??'—'}</b></section>)}</div>}
export function State({query,children}:any){
 return query.error?<p className="error">{query.error} <button onClick={query.refresh}>重试</button></p>:query.data==null?<div className="skeleton">正在加载…</div>:children
}
export const Empty=({text='暂无记录'}:{text?:string})=><p className="empty">{text}</p>
export function Button({run,children,kind='',disabled=false}:any){
 const [busy,set]=useState(false),[error,fail]=useState('')
 return <><button type="button" className={kind} disabled={disabled||busy} onClick={async()=>{set(true);fail('');try{await run()}catch(e){fail(msg(e))}finally{set(false)}}}>{busy?'处理中…':children}</button>{error&&<span role="alert" className="error">{error}</span>}</>
}
function Login({signed}:{signed:(route:string)=>void}){
 const [user,setUser]=useState(''),[pass,setPass]=useState(__ANDUN_DEV__?'Andun!2026':''),[error,fail]=useState(''),[busy,set]=useState(false)
 const login=async(account=user,password=pass)=>{set(true);fail('');try{const v=await post('auth/login',{account,password});sessionStorage.setItem('andun',v.token);const route=v.user.role==='admin'?'users':'tasks';const target=domain()===v.user.role&&appPath().startsWith('/'+v.user.role+'/')?locationRoute():route
 if(domain()===v.user.role){navigate(target,v.user.role,true);signed(target)}else location.replace(appRoot+v.user.role+'/'+target)}catch(e){fail(msg(e))}finally{set(false)}}
 const quick=(account:string)=>{setUser(account);void login(account,pass||'Andun!2026')}
 return <main className="login"><aside><img src="./mark.svg" width="48"/><h1>安盾 AI</h1><p>化工安全生产情境训练与能力评价</p><div className="loginLabel">乙醇外输单元　/　双岗位实训</div></aside><form className="card" onSubmit={e=>{e.preventDefault();void login()}}><h2>登录工作台</h2><label>账号<input autoComplete="username" value={user} required onChange={e=>setUser(e.target.value)}/></label><label>密码<input type="password" autoComplete="current-password" required value={pass} onChange={e=>setPass(e.target.value)}/></label>{error&&<p className="error">{error}</p>}<button disabled={busy}>{busy?'正在验证…':'登录'}</button>{__ANDUN_DEV__&&<section className="devLogin"><h3>开发快捷登录</h3><p>使用本地种子账号，通过正常登录接口验证。</p><div className="row">{[['student','学生端'],['teacher','教师端'],['admin','管理员端']].map(([account,label])=><button type="button" className="secondary" disabled={busy} key={account} onClick={()=>quick(account)}>{label}</button>)}</div></section>}</form></main>
}
const menuSymbols:Record<string,string>={
 tasks:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z M8 14l3 3 5-6',
 profile:'M12 2l8 4v6c0 5-5 9-8 10-3-1-8-5-8-10V6z M8 12l3 3 5-6',
 reviews:'M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4 M7 7h8M7 11h3 M20 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 18l3 3',
 analytics:'M3 3v17h18M8 16v-5m5 5V5m5 11V8',
 cases:'M3 20V5Q7 2 12 5q5-3 9 0v15q-4-3-9 0-5-3-9 0zM12 5v15',
 users:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M17 4a4 4 0 0 1 0 8m1 3q4 1 4 6',
 knowledge:'M3 6a9 3.5 0 1 0 18 0A9 3.5 0 1 0 3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
 'ai-config':'M3 3h7v6H3zM14 15h7v6h-7zM6 9v7a2 2 0 0 0 2 2h6M10 6h6a2 2 0 0 1 2 2v3m-3-2 3 3 3-3',
 audit:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2',
 logout:'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5'
}
function MenuIcon({name}:{name:string}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={menuSymbols[name]}/></svg>
}
export function Shell({role,nav,children}:any){
 const [route,set]=useState(locationRoute()||Object.keys(nav)[0])
 const session=useData(access()?'auth/me':'')
 useEffect(()=>{const change=()=>set(locationRoute()||Object.keys(nav)[0]);window.addEventListener('popstate',change);window.addEventListener('hashchange',change);return()=>{window.removeEventListener('popstate',change);window.removeEventListener('hashchange',change)}},[])
 const u=session.data?.user
 useEffect(()=>{if(u&&u.role===role&&(/\.html$/.test(appPath())||appPath()==='/login'))navigate(location.hash.slice(1)||Object.keys(nav)[0],role,true)},[u])
 if(!access())return <Login signed={name=>{set(name);session.refresh()}}/>
 if(!u)return <State query={session}/>
 if(u.role!==role){location.replace('./'+u.role+'.html');return null}
 const page=route.split('/')[0],key=page in nav?page:Object.keys(nav)[0]
 if(role==='student'&&page==='workstation')return <main key={route} className="play">{children(route,u,key)}</main>
 return <div className={role==='student'?'learner':'staff'}><header className="topbar"><b className="brand"><img src="./mark.svg" width="31"/>安盾 AI <span>{{student:'学生端',teacher:'教师端',admin:'管理员端'}[role]}</span></b><nav aria-label="工作台导航">{Object.entries(nav).map(([k,v]:any)=><button key={k} className={k===key?'current':''} aria-current={k===key?'page':undefined} title={v} onClick={()=>go(k)}><MenuIcon name={k}/><span>{v}</span></button>)}</nav><div><span>{u.display_name}</span><button title="退出" onClick={logout}><MenuIcon name="logout"/><span>退出</span></button></div></header><motion.main className="content" key={route} initial={matchMedia('(prefers-reduced-motion:reduce)').matches?false:{opacity:0}} animate={{opacity:1}} transition={{duration:.22,ease:[.32,.72,0,1]}}>{children(route,u,key)}</motion.main></div>
}
export function Gallery({path,initial=false,tag}:any){
 const [open,set]=useState(initial)
 const q=useData(open?path+'?view=index':'')
 const [i,select]=useState(0),s=q.data?.[i]
 useEffect(()=>{if(q.data&&tag)select(Math.max(0,q.data.findIndex(a=>a.objects.some(o=>o.tag.includes(tag)))))},[q.data,tag])
 const preview=useData(open&&s?path+'?view=image&sample='+i:'')
 return <section className="card"><button className="secondary" onClick={()=>set(!open)}>{open?'收起':'展开'}标准对照图</button>{open&&<State query={q}>{s&&<><select value={i} onChange={e=>select(+e.target.value)}>{q.data.map((x,j)=><option key={x.image} value={j}>{x.objects.map(o=>o.tag).join(' / ')}　{x.page?'课件第 '+x.page+' 页':'场景图'}</option>)}</select><State query={preview}><div className="photo"><img src={preview.data?.src} alt={s.image}/>{s.objects.map((o,j)=><i key={j} style={{left:o.box[0]*100+'%',top:o.box[1]*100+'%',width:o.box[2]*100+'%',height:o.box[3]*100+'%'}}/>)}</div></State>{s.objects.map(o=><p key={o.description}>{o.tag}　{o.description} <small>{o.standard_ref}</small></p>)}</>}</State>}</section>
}
