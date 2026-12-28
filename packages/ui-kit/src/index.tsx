import React,{useState,useEffect} from 'react'
import './theme.css'
import {motion} from 'framer-motion'
export const access=()=>sessionStorage.getItem('andun')??''
export const headers=()=>({authorization:'Bearer '+access()})
export const post=(path:string,data:any,method='POST')=>api(path,{method,body:JSON.stringify(data),headers:{'content-type':'application/json'}})
export async function api(path:string,init:RequestInit={}){
 const res=await fetch('./api/'+path,{...init,headers:{...headers(),...(init.headers as any)}})
 if(res.status===401&&path!=='auth/login'){sessionStorage.removeItem('andun');location.replace('./student.html')}
 const data=await res.json()
 if(!res.ok)throw Error(data.message||'请求未成功')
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
export const go=(name:string)=>location.hash=name
export const nowId=()=>crypto.randomUUID()
export const jobs={safety:'安全员',operator:'中控员'}
export const roleName=(role:string)=>jobs[role]??role
export const date=(s:any)=>s?new Date(s).toLocaleString('zh-CN',{hour12:false}):'不限'
export const msg=(e:any)=>e?.message??'服务不可用'
export const logout=()=>{sessionStorage.removeItem('andun');location.replace('./student.html')}
export function useData(path:string){
 const [entry,store]=useState<{key:string,value:any}>(),set=(value:any)=>store({key:path,value}),data=entry?.key===path?entry.value:undefined,[error,fail]=useState(''),[n,bump]=useState(0)
 useEffect(()=>{let active=true;fail('');if(path)api(path).then(d=>active&&set(d)).catch(e=>active&&fail(msg(e)));return()=>{active=false}},[path,n])
 return {data,set,error,refresh:()=>bump(n=>n+1)}
}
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
 const login=async(account=user,password=pass)=>{set(true);fail('');try{const v=await post('auth/login',{account,password});sessionStorage.setItem('andun',v.token);const route=v.user.role==='admin'?'users':'tasks';if(location.pathname.endsWith('/'+v.user.role+'.html')){history.replaceState(null,'','#'+route);signed(route)}else location.replace('./'+v.user.role+'.html#'+route)}catch(e){fail(msg(e))}finally{set(false)}}
 const quick=(account:string)=>{setUser(account);void login(account,pass||'Andun!2026')}
 return <main className="login"><aside><img src="./mark.svg" width="48"/><h1>安盾 AI</h1><p>化工安全生产情境训练与能力评价</p><div className="loginLabel">乙醇外输单元　/　双岗位实训</div></aside><form className="card" onSubmit={e=>{e.preventDefault();void login()}}><h2>登录工作台</h2><label>账号<input autoComplete="username" value={user} required onChange={e=>setUser(e.target.value)}/></label><label>密码<input type="password" autoComplete="current-password" required value={pass} onChange={e=>setPass(e.target.value)}/></label>{error&&<p className="error">{error}</p>}<button disabled={busy}>{busy?'正在验证…':'登录'}</button>{__ANDUN_DEV__&&<section className="devLogin"><h3>开发快捷登录</h3><p>使用本地种子账号，通过正常登录接口验证。</p><div className="row">{[['student','学生端'],['teacher','教师端'],['admin','管理员端']].map(([account,label])=><button type="button" className="secondary" disabled={busy} key={account} onClick={()=>quick(account)}>{label}</button>)}</div></section>}</form></main>
}
export function Shell({role,nav,children}:any){
 const [route,set]=useState(location.hash.slice(1)||Object.keys(nav)[0])
 const session=useData(access()?'auth/me':'')
 useEffect(()=>{const change=()=>set(location.hash.slice(1)||Object.keys(nav)[0]);window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)},[])
 const u=session.data?.user
 if(!access())return <Login signed={name=>{set(name);session.refresh()}}/>
 if(!u)return <State query={session}/>
 if(u.role!==role){location.replace('./'+u.role+'.html');return null}
 const page=route.split('/')[0],key=page in nav?page:Object.keys(nav)[0]
 return <><header className="topbar"><b className="brand"><img src="./mark.svg" width="31"/>安盾 AI <span>{{student:'学生端',teacher:'教师端',admin:'管理员端'}[role]}</span></b><nav>{Object.entries(nav).map(([k,v]:any)=><button key={k} className={k===key?'current':''} onClick={()=>go(k)}>{v}</button>)}</nav><div>{u.display_name}　<button onClick={logout}>退出</button></div></header><motion.main className="content" key={route} initial={matchMedia('(prefers-reduced-motion:reduce)').matches?false:{opacity:0}} animate={{opacity:1}} transition={{duration:.22,ease:[.32,.72,0,1]}}>{children(route,u,key)}</motion.main></>
}
export function Gallery({path}:any){
 const [open,set]=useState(false)
 const q=useData(open?path+'?view=index':'')
 const [i,select]=useState(0),s=q.data?.[i]
 const preview=useData(open&&s?path+'?view=image&sample='+i:'')
 return <section className="card"><button className="secondary" onClick={()=>set(!open)}>{open?'收起':'展开'}标准对照图</button>{open&&<State query={q}>{s&&<><select value={i} onChange={e=>select(+e.target.value)}>{q.data.map((x,j)=><option key={x.image} value={j}>{x.objects.map(o=>o.tag).join(' / ')}　{x.page?'课件第 '+x.page+' 页':'场景图'}</option>)}</select><State query={preview}><div className="photo"><img src={preview.data?.src} alt={s.image}/>{s.objects.map((o,j)=><i key={j} style={{left:o.box[0]*100+'%',top:o.box[1]*100+'%',width:o.box[2]*100+'%',height:o.box[3]*100+'%'}}/>)}</div></State>{s.objects.map(o=><p key={o.description}>{o.tag}　{o.description} <small>{o.standard_ref}</small></p>)}</>}</State>}</section>
}
