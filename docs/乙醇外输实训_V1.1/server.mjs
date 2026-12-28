import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual,randomInt} from 'node:crypto'
import {createReadStream,existsSync,statSync,mkdirSync} from 'node:fs'
import {dirname,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {client,mutate,assess,titles} from './engine.mjs'
const root=dirname(fileURLToPath(import.meta.url))
const mem=process.argv.includes('--sandbox')
const port=Number(process.env.PORT)||(mem?8212:8211)
if(!mem)mkdirSync(join(root,'data'),{recursive:true})
const db=new DatabaseSync(mem?':memory:':join(root,'data','classroom.sqlite'))
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, kind TEXT, payload TEXT)')
const one=db.prepare('SELECT payload FROM docs WHERE id=?')
const many=db.prepare('SELECT payload FROM docs WHERE kind=? ORDER BY rowid DESC')
const upsert=db.prepare('INSERT INTO docs(id,kind,payload) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload')
const get=id=>JSON.parse(one.get(String(id))?.payload||'null'), save=(kind,o)=>upsert.run(o.id,kind,JSON.stringify(o))
const list=kind=>many.all(kind).map(x=>JSON.parse(x.payload))
const pick=(v,n=40)=>String(v||'').trim().slice(0,n)
const check=(v,msg)=>{if(!v)throw Error(msg)}
const uuid=()=>randomBytes(18).toString('hex')
const sessions=new Map(),failures=[]
function summary(a,teacher=false){
 const r=a.step===4&&(teacher||a.mode==='train'||a.review?.release)?assess(a):null
 return {id:a.id,name:a.name,course:a.course,group:a.group,role:a.role,mode:a.mode,step:a.step,task:a.task,updated:a.updated,created:a.created,finished:a.finished,code:teacher||a.mode==='train'?a.code:null,total:(teacher||a.review?.release?a.review?.total:null)??r?.total??null,reviewed:!!(teacher&&a.review||a.review?.release),release:!!a.review?.release,flags:teacher&&r?r.flags:[],score:teacher?r?.score:null,help:teacher?r?.help:null,verified:teacher?r?.verified:null,changed:teacher?r?.changed:null,version:a.version,pending:r?.pending||false}
}
function api(b){
 const admin=sessions.get(b.teacher)>Date.now()
 const account=get('teacher')
 switch(b.op){
  case 'health':return {app:'ethanol-yard',version:'1.1',ready:!!account,admin,preview:mem}
  case 'login':{
    if(!account)check(b.setup===true,'需要先设置教师口令')
    const secret=pick(b.secret,120)
    check(secret.length>=6,'口令至少需要 6 个字符')
    check(failures.filter(t=>Date.now()-t<60000).length<8,'尝试次数过多，请稍后再试')
    const salt=account?.salt||uuid(),hash=scryptSync(secret,salt,64)
    if(account&&!timingSafeEqual(hash,Buffer.from(account.hash,'hex'))){
     failures.push(Date.now());throw Error('教师口令不正确')
    }
    if(!account)save('settings',{id:'teacher',salt,hash:hash.toString('hex')})
    const token=uuid();sessions.set(token,Date.now()+3600000*2);return {token}
  }
  case 'logout':sessions.delete(b.teacher);return {}
  case 'task':{
    const task=get('task:'+pick(b.code))
    check(task?.active,'任务码无效或该任务已经结束')
    return {course:task.course,group:task.group,role:task.role,mode:task.mode}
  }
  case 'start':{
   const task=b.task?get('task:'+pick(b.task)):null
   if(b.task)check(task?.active,'任务已结束或不存在')
   const role=task?.role||b.role,mode=task?.mode||b.mode,code=task?.code||b.code
   check(['field','desk'].includes(role)&&['train','exam'].includes(mode)&&Object.hasOwn(titles,code),'任务参数无效')
   const name=pick(b.name)
   if(task)check(name,'班级任务请填写姓名或学号')
   const now=Date.now()
   const a={id:'work:'+uuid(),token:uuid(),version:'1.1.0',name:name||'自主练习',course:task?.course||'化工安全技术',group:task?.group||'自主实训',role,code,mode,created:now,updated:now,task:task?.number||'',step:0,marks:[],log:[],answers:[],safe:false,review:null}
   save('work',a);return {work:client(a),token:a.token}
  }
  case 'mine':return (Array.isArray(b.items)?b.items:[]).slice(0,100).map(i=>{const a=get(i.id);return a?.token&&a.token===i.token?summary(a):null}).filter(Boolean)
  case 'publish':{
    check(admin,'请重新登录教师工作台')
    const course=pick(b.course),group=pick(b.group)
    check(course&&group,'请填写课程及班级')
    check(Object.hasOwn(titles,b.code)&&['field','desk'].includes(b.role)&&['train','exam'].includes(b.mode),'请选择有效的任务')
    let number
    do{number=String(randomInt(100000,1000000))}while(get('task:'+number))
    const task={id:'task:'+number,active:true,number,course,group,mode:b.mode,role:b.role,code:b.code,created:Date.now()}
    save('task',task);return task
  }
  case 'switch':{
    check(admin,'请重新登录教师工作台')
    const t=get('task:'+pick(b.number));check(t,'任务不存在')
    t.active=!t.active;save('task',t);return t
  }
  case 'admin':
    check(admin,'请重新登录教师工作台')
    return {records:list('work').map(a=>summary(a,true)),tasks:list('task'),titles}
  case 'review':{
   check(admin,'请重新登录教师工作台')
   const a=get(b.id);check(a?.step===4,'当前答卷尚未完成')
   const total=Number(b.total),comment=pick(b.comment,700)
   check(String(b.total??'').trim()&&Number.isInteger(total)&&total>=0&&total<=100&&comment,'请填写有效整数分数与复核说明')
   if(assess(a).flags.length>0)check(b.checked,'请先核对关键安全项')
   a.reviewLog??=[]
   if(a.review)a.reviewLog.push(a.review)
   a.review={total,comment,checked:!!b.checked,release:!!b.release,at:Date.now()}
   save('work',a);return client(a,true)
  }
  default:{
    const a=get(b.id)
    check(a?.token&&(b.token===a.token||admin&&b.op==='read'),'找不到本次任务，请从训练记录重新进入')
    if(b.op!=='read'){
      const before=a.step
      mutate(a,b)
      if(a.step!==before&&a.step<4){
       const state=client(a).state
       a.log.push({type:'event',desc:state.notice+(state.feedback?'　'+state.feedback:''),step:a.step,time:state.time,at:Date.now()})
      }
      save('work',a)
    }
    return client(a,admin&&b.op==='read'&&b.asTeacher)
  }
 }
}
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary'}
const srv=createServer(async(req,res)=>{
 const reply=(status,o)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o))}
 try{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cross-Origin-Resource-Policy','same-origin')
   if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return reply(403,{error:'仅允许本机访问'})
   if(req.url==='/api'&&req.method==='POST'){
    check(!req.headers.origin||req.headers.origin==='http://'+req.headers.host,'来源无效')
    check(req.headers['content-type']?.startsWith('application/json'),'请求无效')
    let text='';req.setEncoding('utf8')
    for await (const c of req){text+=c;check(text.length<950000,'单次记录过大')}
    return reply(200,api(JSON.parse(text)))
   }
   const path=decodeURIComponent(req.url.split('?')[0])
   const part=path==='/'?'index.html':path.slice(1)
   if(!/^((assets|src|vendor)\/[a-zA-Z\d._/-]+|index\.html)$/.test(part)||part.includes('..')||!types[extname(part)])return reply(404,{error:'无此资源'})
   const file=join(root,part)
   if(!existsSync(file)||!statSync(file).isFile())return reply(404,{error:'无此文件'})
   res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-cache'})
   createReadStream(file).pipe(res)
 }catch(err){reply(400,{error:err.code?'本地保存失败，请检查项目目录的写入权限。':err.message})}
})
srv.on('error',err=>{console.error(err.code==='EADDRINUSE'?'端口已使用，请检查已经启动的实训窗口。':err.message);process.exitCode=1})
srv.listen(port,'127.0.0.1',()=>console.log('乙醇外输实训 http://127.0.0.1:'+port+'  仅本机访问，关闭窗口即可结束服务。'))


