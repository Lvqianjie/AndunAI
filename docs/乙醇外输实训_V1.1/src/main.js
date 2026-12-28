import {stations,routes,stops,tanks} from './access.js'
import {fmt,channels} from './signals.js'
import {diagram,videos} from './console.js'
import {Site} from './world.js'
import {icons} from './icons.js'
import * as T from 'three'
const $=s=>document.querySelector(s)
const root=$('#shell'),overlay=$('#overlay'),dlg=$('#dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const I=(name,n=18)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.CircleHelp).map(([type,attrs])=>'<'+type+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
const btn=(a,label,icon='',kind='primary',v='')=>`<button type="button" class="btn ${kind}" data-a="${a}" data-v="${esc(v)}">${icon?I(icon):''}${label}</button>`
const ic=(a,label,icon,cl='',v='')=>`<button type="button" data-a="${a}" data-v="${esc(v)}" class="ic ${cl}" aria-label="${label}" title="${label}">${I(icon,19)}</button>`
const tab=(a,value,text,active,icon='')=>`<button data-a="${a}" data-v="${value}" class="${active?'active':''}">${icon?I(icon,17):''}${text}</button>`
const badge=(text,cls='')=>`<span class="badge ${cls}">${esc(text)}</span>`
const callout=(text,cls='')=>`<div class="callout ${cls}">${text}</div>`
const field=(label,input)=>`<label class="field">${label}${input}</label>`
const input=(id,ph,value='',type='text',limit=40)=>`<input id="${id}" maxlength="${limit}" placeholder="${ph}" value="${esc(value)}" type="${type}" autocomplete="off">`
const select=(id,labels,value)=>`<select id="${id}">${Object.entries(labels).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(v)+'</option>').join('')}</select>`
const roles={field:'安全员',desk:'中控员'},modes={train:'训练',exam:'考试'},steps=['独立观察','处置选择','核实与复判','当班交接']
const tasks={field:'巡查外输单元的设备和周边环境，标记所见，判断影响并按岗位卡报告。',desk:'核对乙醇外输记录，查阅趋势与报警，按授权响应并完成交接。'}
const access={field:'可在通道内观察、提醒、报告和退避。不进入未明区域，不操作阀泵或拆检。',desk:'可确认报警、联系班组、发起本题授权的模拟响应并跟踪回执。不能越权复位或自行恢复生产。'}
let site,screen='home',work=null,prep={},token='',timer,control='overview',seated=false,activeCam=1,pendingMark=null,clicked=-1,trendSet=[],readings={},adminData=null,adminTab='tasks',viewed=null,tabReview='answers',adminToken=sessionStorage.getItem('teacher-token')||'',sound=localStorage.getItem('audio')==='on',audioCtx,modeUI='',busy=false,lastPhoto=null,trainFilters={q:'',task:''}
const localKey='ethanol-runs:'+location.port
const mine=()=>JSON.parse(localStorage.getItem(localKey)||'[]')
const date=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const clock=()=>work?.state?.time||'08:45'
const brand=(compact=false)=>`<div class="brand ${compact?'compact':''}"><img src="/assets/mark.svg" alt="">化工安全情境实训</div>`
const nav=(a,l,i,c='')=>`<button aria-label="${l}" title="${l}" class="navlink ${c}" data-a="${a}">${I(i,18)}${l}</button>`
function toast(str,icon='Info'){
 clearTimeout(timer);const t=$('#toast');t.innerHTML=I(icon,19)+esc(str);t.className='show';timer=setTimeout(()=>t.className='',3300)
}
function tone(alert=false){
 if(!sound||!window.AudioContext)return
 try{audioCtx??=new AudioContext()
 const ctx=audioCtx;ctx.resume()
 for(let j=0;j<(alert?2:1);j++){
  const t=ctx.currentTime+j*.32,o=ctx.createOscillator(),g=ctx.createGain()
  o.frequency.value=alert?680:475;g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.0001,t+.26)
  o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.27)
 }}catch{}
}
async function api(op,fields={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,teacher:adminToken,...fields})})
 const obj=await res.json()
 if(obj.error)throw Error(obj.error)
 return obj
}
async function record(op,fields={}){
 const ref=work
 const next=await api(op,{...fields,id:ref.id,token,step:ref.step})
 if(work?.id===next.id&&work.step<=next.step)work=next
 return next
}
function pause(){
 if(!site)return
 site.enabled=['home','room','field'].includes(screen)&&!overlay.innerHTML&&!dlg.innerHTML
 site.sit(screen==='dcs');site.paused=!site.enabled&&screen!=='dcs'
 site.keys.clear();site.joyX=site.joyY=0
 if(!site.enabled){site.drag=null;site.selection.hidden=true}
 site.refresh=true
}
function popup(title,html,footer='',opts={}){
 clearTimeout(timer);$('#toast').className=''
 const dst=opts.dialog?dlg:overlay
 if(!opts.dialog)modeUI=opts.kind||''
 dst.innerHTML=`<div class="pop ${opts.side?'side':''}"><section role="dialog" aria-label="${esc(title)}" class="sheet ${opts.size||''}"><div class="sheethead"><h2>${title}</h2>${ic(opts.dialog?'no':'close','关闭','X')}</div><div class="sheetbody ${opts.flush?'flush':''}">${html}</div>${footer?'<div class="sheetfoot">'+footer+'</div>':''}</section></div>`
 pause()
}
function close(all=false){
 if(!all&&dlg.innerHTML)dlg.innerHTML=''
 else{overlay.innerHTML='';dlg.innerHTML='';modeUI=''}
 pause()
}
function confirmBox(title,text,action,label='确认'){
 popup(title,`<p>${text}</p>`,btn('no','取消','','secondary')+btn(action,label),{dialog:true})
}
const utilities=()=>ic('sound',sound?'关闭提示音':'开启提示音',sound?'Volume2':'VolumeX','dark')+ic('fullscreen','切换全屏',document.fullscreenElement?'Minimize':'Maximize','dark')
function tools(field=false){
 return `<div class="toolset glass">${field?ic('camera','切换人称 V','ScanEye')+ic('side','换肩 Q','MoveHorizontal')+ic('follow',site.view.follow?'跟随视角 C':'自由视角 C',site.view.follow?'LocateFixed':'Compass')+(screen==='field'?ic('frame','框选证据 · Shift + 拖动','Scan',site.framing?'on':''):'')+'<hr>':''}${ic('plus','放大','Plus')}${ic('minus','缩小','Minus')}${ic('reset','复位视角','RotateCcw')}<hr>${ic('quality','画质设置','SlidersHorizontal')}${ic('help','操作帮助','CircleHelp')}</div>`
}
function home(){
 work=null;token='';screen='home';tour='intro';close(true);site.switch('menu');site.canvas.style.cursor=''
 renderHome()
}
let tour='intro',labels=true
const views=[['intro','场景总览','Factory'],['aerial','俯瞰','Layers3'],['tanks','储罐','Droplets'],['pump','泵组','Gauge'],['rack','管廊','Waypoints']]
const hotspots=[['tanks','乙醇储罐',-7.86,10.56,-12.44],['pump','外输泵组',-3.48,1.46,2.23],['rack','输送管廊',11.48,6.73,.93]]
function placeLabels(){
 if(screen!=='home'||!labels||tour!=='intro')return
 for(const [id,,x,y,z] of hotspots){
  const target=$('#spot-'+id);if(!target)continue
  const pt=new T.Vector3(x,y,z).project(site.cam)
  const X=(1+pt.x)*innerWidth*.5,Y=(1-pt.y)*innerHeight*.5
  target.hidden=X<75||X>innerWidth-100||Y<135||Y>innerHeight*.78||pt.z>=1||Math.abs(site.player.az+.376)>1.08
  target.style.transform='translate('+Math.round(X)+'px,'+Math.round(Y)+'px)'
 }
}
function renderHome(){
 root.innerHTML=`<header class="nav home">${brand()}
 <nav class="angles" aria-label="场景视角">${views.map(([id,label,icon])=>tab('tour',id,label,id===tour,icon)).join('')}</nav>
 <div class="spacer"></div>${nav('history','实训记录','History')}${nav('teacher','教师工作台','GraduationCap','rim')}<i class="vline"></i><div class="row tight">${utilities()}</div></header>
 <div class="footfade"></div>
 <div class="scenelabels">${labels&&tour==='intro'?hotspots.map(([id,name])=>`<div class="locate" hidden id="spot-${id}"><button data-a="tour" data-v="${id}">${name}${I('ChevronRight',13)}</button><i></i></div>`).join(''):''}</div>
 <div class="toolset glass tools-home">${ic('labels',labels?'隐藏场景标签':'显示场景标签',labels?'MapPin':'MapPinned',labels?'on':'')}<hr>${ic('plus','放大','Plus')}${ic('minus','缩小','Minus')}${ic('reset','回到总览','RotateCcw')}<hr>${ic('quality','画面设置','SlidersHorizontal')}${ic('help','操作说明','CircleHelp')}</div>
 <section class="landing"><div class="yard-heading"><div class="eyebrow">精细化工厂　/　储运单元　·　V1.1</div><h1>乙醇外输泵区</h1>
 <div class="tips">${I('Mouse',16)} 拖动旋转 <em></em> 滚轮缩放 <em></em> 选择岗位开始实训</div></div>
 ${[['field','HardHat','现场巡检与隐患识别'],['desk','Monitor','运行监控与处置决策']].map(([role,icon,desc],i)=>`<button class="role ${i?'blue':''}" data-a="choose" data-v="${role}"><span class="roleicon">${I(icon,33)}</span><span><strong>${roles[role]}</strong><span class="desc">${desc}</span></span><span class="next">${I('ArrowRight',20)}</span></button>`).join('')}
 </section>`
 placeLabels()
 site.refresh=true
}
function prepare(){
 const {role:r,classed,mode,code}=prep
 popup(roles[r]+' · 任务卡',`<img class="heroimg" src="/assets/${r==='field'?'patrol':'control'}.jpg" alt="岗位预览">
 <div class="pad stack">
 <div><h3>乙醇外输泵区当班任务</h3><p class="mute mt">${tasks[r]}</p></div>
 <div class="seg">${tab('source','free','自主实训',!classed,'UserRound')}${tab('source','join','班级任务',classed,'Users')}</div>
 ${classed?field('教师发布的任务码',input('taskNo','输入 6 位任务码',prep.number||'','text',6)):`<div class="pair">${field('实训模式',select('mode',modes,mode))}${field('情境版本',select('case',{A:'当班任务 01',B:'当班任务 02',C:'当班任务 03',D:'当班任务 04'},code))}</div>`}
 ${field('姓名或学号',input('student',classed?'班级任务必填':'可选，默认自主练习',prep.name))}
 ${callout('<b>本题权限</b>　'+access[r])}
 <small id="prepHint">${classed?'按教师发布的模式和题本进入。':mode==='exam'?'独立完成。提交后由教师复核并发布成绩。':'按需获取提示。提交后查看分项初评和补练建议。'} 本地教学模拟，未作专业审定。</small></div>`,
 btn('help','操作说明','Keyboard','secondary')+btn('start',classed?'加入任务':r==='field'?'开始巡检':'进入中控室','ArrowRight','primary'),{kind:'prep',flush:true})
}
function help(){
 const rows=[['拖动鼠标','转动视线。首页拖动可绕厂区观察。'],['W A S D / 方向键','在开放巡检地面漫游。楼梯、罐顶和管廊沿专用通道步行。'],['双击 W','在 320 毫秒内再次按下 W 开始奔跑，松开 W 后结束加速。'],['Space','在安全员地面巡检区域跳跃。楼梯、平台、罐顶及自动带路中不允许起跳。'],['C','切换视角跟随与自由观察。也可使用画面下方的视角按钮。'],['巡检路线 / X','路线按钮启动自动带路。X 或行进中出现的停步按钮可停止带路。'],['G / 就近读表','对准附近可见表面，连续点击可切换。单击表面留证，复位恢复倍率。'],['V / Q','切换第一、第三人称。第三人称用 Q 换肩。'],['滚轮 / Z','放大或缩小。Z 切换观察倍率。'],['单击 / F','单击可见实物，或用 F 取准星中心点。中控室点击电脑屏幕或屏幕提示进入席位。'],['Shift + 拖动','框选观察部位。也可点工具栏的框选按钮后拖动。以中心点定位，保留整框复核。'],['R / Esc','打开报告或行动面板，Esc 返回当前视图。']]
 popup('操作说明',`<div class="stack">${rows.map(([k,v])=>'<div class="row"><span style="min-width:122px"><kbd>'+k+'</kbd></span><span>'+v+'</span></div>').join('')}${callout('练习可使用提示。考试保留必要标志、字幕与岗位资料。行动优先，随时可报告或按题卡退避。')}</div>`,btn('no','知道了','Check','primary w100'),{dialog:true})
}
async function start(){
 const {role,classed}=prep
 const name=$('#student').value.trim(),task=$('#taskNo')?.value?.trim()||''
 if(classed){
  if(!task)throw Error('请先输入教师发布的任务码')
  const info=await api('task',{code:task})
  if(info.role!==role)throw Error('此任务对应'+roles[info.role]+'，请切换岗位')
 }
 const data=await api('start',{name,role,task,code:$('#case')?.value,mode:$('#mode')?.value})
 const a=data.work
 localStorage.setItem(localKey,JSON.stringify([{id:a.id,token:data.token},...mine()].slice(0,100)))
 if(name)localStorage.setItem('etoh-last-name',name)
 enter(a,data.token)
}
function enter(a,key){
 close(true);work=a;token=key;control='overview';activeCam=1;trendSet=['g1','flow','pressure'];clicked=-1;lastPhoto=null
 seated=a.role==='desk'&&a.step>0
 site.switch(a.role==='desk'?'room':'field',a.state.scene,a.state)
 const saved=JSON.parse(localStorage.getItem(a.id)||'null')
 if(saved?.pose)site.restore(saved.pose)
 lastPhoto=a.photo||saved?.photo||null
 restoreScreen()
 tone()
}
function restoreScreen(){
 close(true)
 if(work.role==='field'){
  screen=work.state.retired?'safe':'field'
  site.canvas.style.cursor='crosshair'
  if(screen==='safe')safeView();else fieldUI()
 }else if(seated){screen='dcs';dcsUI()}
 else{screen='room';site.canvas.style.cursor='';fieldUI()}
 pause()
}

function workNav(){
 const a=work
 return `<header class="nav work">${ic('leave','保存并退出','ArrowLeft','dark')}<span class="vline"></span><div class="row tight"><img width="29" src="/assets/mark.svg"><strong class="big">乙醇外输泵区</strong></div><span class="vline"></span><strong>${roles[a.role]}</strong>${badge(modes[a.mode],'night')}
 <div class="spacer"></div><span class="row tight mono">${I('Clock3',16)}<span class="navLabel">情境时间</span> ${clock()}</span><span class="vline"></span>
 ${nav('brief','岗位卡','ClipboardList')}${a.mode==='train'?nav('hint','提示','Lightbulb'):''}<div class="row tight">${utilities()}</div></header>`
}
function fieldUI(){
 const f=screen==='field',a=work,s=a.state
 root.innerHTML=workNav()+`<div class="hud glass ${f?'':'roomhud min'}"><div class="between"><span class="hudstage">0${a.step+1} / 04　${steps[a.step]}</span>${ic('collapse','收起或展开','ChevronUp','dark')}</div>
 <div class="briefbody"><p>${s.evacuate?'已中止巡查，请先回应当班通信。':f?'观察设备及周边，标记所见并说明影响。':'进入操作席位，核对工艺与当班信息。'}</p>
 <div class="progress4">${steps.map((_,i)=>'<i class="'+(i<=a.step?'done':'')+'"></i>').join('')}</div></div></div>
 ${f?'<div class="cross" aria-hidden="true"></div><div id="pins"></div>':''}
 ${f&&a.step===0?`<div class="compare glass"><span>${I('History',16)} 同角度对照</span>${tab('sample','past','08:42',site.past)}${tab('sample','now','08:43',!site.past)}</div>`:''}
 <div class="loc glass">${I('MapPin',15)} <span id="zone">${f?'南侧巡检通道':'中央控制室'}</span></div>
 ${screen==='room'&&!seated?'<button id="seatHint" class="seat-hint" data-a="seat" type="button" title="点击电脑显示器进入监控席位" hidden><i class="seat-hint-pulse"></i><span>'+I('MonitorPlay',17)+' 点击屏幕进入监控席位</span></button>':''}
 ${f&&!s.evacuate?`<div class="routebar glass">
 <div class="row tight">${btn('guide','巡检路线','Waypoints','ghost sm')}${btn('roam','自由漫游','Footprints','ghost sm')}${btn('meter','就近读表','Gauge','ghost sm')}</div>
 <button id="walking" data-a="halt" hidden></button></div>`:''}
 ${tools(true)}<div class="hudbottom"><div class="glass controls">
 ${btn('camera',site.first?'第一人称':'第三人称','ScanEye','ghost sm')}${btn('follow',site.view.follow?'跟随视角':'自由视角',site.view.follow?'LocateFixed':'Compass','ghost sm')}<span class="keyguide"><b>WASD</b> 移动　<b>双击 W</b> 奔跑　<b>Space</b> 跳跃　<b>C</b> 视角 ${f?'　<b>单击</b> 标记':''}</span></div>
 <div class="row tight glass controls">${f?btn('base','班前记录','FileClock','ghost')+btn('verify','核实','Radio','ghost')+btn('marks','证据 '+a.marks.length,'MapPinned','ghost')+btn('response',a.step===0?'初判 / 报告':'选择行动','Radio','bright'):btn('seat','进入监控席位','Monitor','bright lg')}</div></div>
 <div class="joystick glass" id="joy"><i></i></div>
 ${s.notice?'<div class="alarmbar glass"><b>'+I('Radio')+'　当班通信</b><span>'+esc(s.notice)+'</span>'+btn('response','立即回应','ArrowRight','warn sm')+'</div>':''}`
 site.refresh=true
 updateSeatHint()
 const joy=$('#joy')
 function move(e){
  let bb=joy.getBoundingClientRect(),x=e.clientX-bb.x-bb.width/2,y=e.clientY-bb.y-bb.height/2
  const norm=Math.max(30,Math.hypot(x,y));site.joyX=x/norm;site.joyY=-y/norm
  joy.firstElementChild.style.transform='translate('+site.joyX*30+'px,'+(-site.joyY*30)+'px)'
 }
 joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);move(e)}
 joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))move(e)}
 joy.onlostpointercapture=()=>{site.joyX=site.joyY=0;joy.firstElementChild.style.transform='none'}
 drawPins()
}
function updateSeatHint(){
 const el=$('#seatHint')
 if(!el)return
 const p=site.followPoint()
 if(!p){el.hidden=true;return}
 el.hidden=false;el.style.left=p.x+'px';el.style.top=p.y+'px'
}
function drawPins(){
 if(screen!=='field'||!$('#pins'))return
 const cam=site.cam,parts=[]
 for(const [i,m] of work.marks.entries()){
  if(!m.point?.length)continue
  let pos=new T.Vector3(...m.point),a=pos.clone().project(cam)
  if(Math.abs(a.x)>.96||Math.abs(a.y)>.88||a.z<0||a.z>1)continue
  const dir=pos.sub(cam.position)
  if(site.cast(site.factory.scene,cam.position,dir.clone().normalize(),dir.length()-.09))continue
  parts.push(`<button class="pin" data-a="marks" style="left:${(1+a.x)*50}%;top:${(1-a.y)*50}%">${i+1}</button>`)
 }
 const p=$('#pins'),html=parts.join('');if(p.innerHTML!==html)p.innerHTML=html
 const {x,y,track}=site.player
 const title=track?(track.startsWith('T-')&&y<stations[track].y-.02?track+' 盘梯':routes[track].name):x< -6?'西侧入口':x<0?'南侧通道 · A 泵段':x>6?'东侧管廊外':'南侧通道 · B 泵段'
 $('#zone').textContent=title+'　'+(y||0).toFixed(2)+' m'
 const moving=$('#walking')
 if(moving){
  const dest=site.walk.dest
  moving.hidden=!dest
  if(dest)moving.textContent='前往 '+dest.name+'　·　点击停步'
 }
}
function planView(){
 const {x,z,az}=site.player
 return `<div class="area-plan"><svg viewBox="-19 -26.3 43 39" role="img" aria-label="巡检通道平面图，橙色指针为当前位置">
 <rect x="-17.2" y="-24.4" width="34.4" height="19.35" fill="#18374a" stroke="#7295a5" stroke-width=".23"/>
 ${tanks.map(t=>`<circle cx="${t.x}" cy="${t.z}" r="${t.r}" fill="#365468" stroke="#7696a9" stroke-width=".14"/>
 <text x="${t.x}" y="${t.z+2.4}">${t.id}</text>`).join('')}
 <path d="M-16.9 4.5H9.9V6.7H17V11.5H-16.9Z" fill="#174b52"/>
 <path d="M-11 8H9.1M-14.38 4.62V8H-11M9.1 8V5.64H9.88" stroke="#54c1bc" fill="none" stroke-dasharray=".55 .4" stroke-width=".18"/>
 <path d="M9 -2.4H22V1.58H9Z" fill="#365468"/><text x="15.5" y=".16">管廊</text>
 ${[-3,3.5].map(x=>`<rect x="${x-2.25}" y="1.17" width="4.5" height="1.93" rx=".35" fill="#547389"/>`).join('')}
 <g fill="none" stroke="#65ded3" stroke-width=".36" stroke-linejoin="round">
 ${Object.values(routes).map(r=>`<polyline points="${r.path.map(q=>q.x+','+q.z).join(' ')}"/>`).join('')}</g>
 <text x="-4.2" y="-1.86">外输泵组</text>
 ${stops.map((id,i)=>`<g transform="translate(${stations[id].x} ${stations[id].z})"><circle r="1.17" fill="#9be7de"/><text y=".47" style="fill:#11354a;font-weight:700">${i+1}</text></g>`).join('')}
 <path d="M20 -21v-3m-1 1.6 1-1.6 1 1.6" fill="none" stroke="#f9fcff" stroke-width=".17"/><text x="20" y="-19">北</text>
 <g transform="translate(${x} ${z}) rotate(${-az*180/Math.PI})"><circle r="1.46" fill="#ffac3d55"/><path d="M0 -1.39L.83 .9 0 .49 -.83 .9Z" fill="#ffae41" stroke="#fff2cb" stroke-width=".105"/></g>
 </svg><div><span>▲　当前位置</span>脚下标高　+${(site.player.y||0).toFixed(2)} m</div></div>`
}
function guide(){
 const choices=stops.map((id,i)=>`<button data-a="walk" data-v="${id}"><span>0${i+1}</span><b>${stations[id].name}</b><small>+${stations[id].y.toFixed(2)} m</small>${I('ChevronRight',16)}</button>`).join('')
 popup('巡检路线',`<div class="stack"><p>选择检查位置，安全员将沿通道步行。按 X 或点击停步结束自动带路，也可以直接关闭路线图后用 WASD 自由漫游。</p>
 <div class="planlayout">${planView()}<div class="routegrid">${choices}</div></div>
 ${callout('罐区经西侧越堤梯进入，去 T-102 需再过跨管步桥。管廊由东侧梯进入。梯段用 W / S 沿护栏行走，V 切换人称。地面可使用 W A S D 漫游，禁止跨越护栏、设备或直接踩踏管道。')}
 <small>训练假设开放路线已获准通行，仅在模拟环境使用。接到中止巡查提示后，按岗位卡报告。</small></div>`,site.walk.dest?btn('halt','原地停步','MapPin','secondary'):'',{size:'wide'})
}
function photo(m,extra=''){
 return m?.shot?`<div class="photo ${extra}"><img src="${m.shot}" alt="本人观察画面">${m.area?'<span class="areaMark" style="left:'+((m.u-m.area[0]/2)*100)+'%;top:'+((m.v-m.area[1]/2)*100)+'%;width:'+m.area[0]*100+'%;height:'+m.area[1]*100+'%"></span>':m.u!=null?'<span class="dotMark" style="left:'+m.u*100+'%;top:'+m.v*100+'%"></span>':''}</div>`:''
}
function newMark(m){
 pendingMark=m
 popup('记录现场位置',`<div class="stack">${photo(m)}
 <div class="between"><b class="big">${esc(m.name)}</b>${badge(m.sample||clock(),'fade')}</div>${m.reading?callout(esc(m.reading),'teal'):''}
 ${field('观察记录','<textarea id="marknote" maxlength="280" placeholder="看到了什么？可能影响谁或哪项工作？"></textarea>')}
 <small>保存位置、视角和画面。框选以中心点定位，整框供教师复核。</small></div>`,
 btn('close','取消','','secondary')+btn('addmark','保存标记','MapPinPlus'),{kind:'mark'})
}
function evidenceList(a,edit){
 return a.marks.length?a.marks.map((m,i)=>`<div class="evidence"><div class="between"><b class="row tight">${badge(''+(i+1))}${esc(m.name)}</b><div class="row tight"><small>${esc(m.time)}</small>${edit&&a.step===m.step?ic('remove','移除','Trash2','',m.id):''}</div></div>${m.shot?photo(m,'mt')+(m.pose?'<small>'+(m.pose.first?'第一人称':'第三人称')+'　倍率 '+m.pose.zoom.toFixed(1)+'×'+(m.area?'　框选':'')+(m.point?.length?'　位置 '+m.point.map(n=>Number(n).toFixed(2)).join(' / '):'')+'</small>':''):''}${m.reading?'<small>'+esc(m.reading)+'</small>':''}<p class="wrap mt">${esc(m.note||'仅记录位置')}</p></div>`).join(''):'<p class="mute">没有已记录的证据。</p>'
}
function marks(){
 popup('证据记录　'+work.marks.length,`<div class="stack">${evidenceList(work,true)}${work.role==='field'&&lastPhoto?'<h3>最近的观察画面</h3>'+photo(lastPhoto)+'<small>仅可在自己的历史画面上补充记录。</small>':''}</div>`,btn('close','返回','','secondary')+btn('response','进入判断','ArrowRight'),{side:true})
}
function safeView(){
 const s=work.state
 root.innerHTML=workNav()+`<div class="safe-page active-ui"><div class="safe-inner stack">
 <div class="between"><div><div class="label">安全员　 /　当班通信</div><h2 class="mt">${work.safe?'退避后联络':'巡查记录复核'}</h2></div>${badge('0'+(work.step+1)+' / 04  '+steps[work.step])}</div>
 <div class="whitebox stack"><h3 class="row">${I('Radio',21)} 岗位来信</h3>${messages(s)}
 <div class="row wrap">${btn('verify','请求岗位回报','Radio','secondary sm')}${btn('base','班前记录','FileClock','secondary sm')}${btn('marks','已存证据 '+work.marks.length,'ClipboardCheck','secondary sm')}</div></div>
 ${lastPhoto?'<div class="whitebox stack"><div class="between"><h3>本人最后可见画面 '+esc(lastPhoto.sample||'')+'</h3>'+btn('remark','在原画面补标','MapPinPlus','dim sm')+'</div>'+photo(lastPhoto,'last')+'</div>':''}
 ${btn('response',steps[work.step],'ArrowRight','primary lg')}
 </div></div>`
}
function messages(s){
 return `<div class="stack tight">${s.events.length?s.events.map((x,i)=>'<div class="message"><span class="mute mono">'+(i<work.step?'08:'+(44+Math.min(i,1)):'回报')+'</span><span>'+esc(x)+'</span></div>').join(''):'<span class="mute">暂未收到岗位通信，可主动请求核实。</span>'}
 ${s.early?callout(work.role==='field'?'已记录提前退避和报告。':'值班岗位已收到早期核实请求。','teal'):''}${s.feedback?callout(s.feedback,'teal'):''}</div>`
}
function response(){
 const a=work,s=a.state
 if(!s)return
 const action=a.step===1
 const compact=a.step===0
 const available=a.role==='field'?'现场证据':'信号与记录'
 const evidence=a.marks.map(m=>esc(m.name)).join('、')
 const draft=JSON.parse(sessionStorage.getItem(a.id+'-'+a.step)||'{}')
 const text=action?'行动说明（可选，优先作出决定）':compact?'初步判断与依据（提前行动可留空）':a.step===2?'复判理由与需要核实的信息':'交接记录'
 popup('0'+(a.step+1)+' / 04　'+steps[a.step],`<div class="stack">
 ${s.notice?callout(esc(s.notice),action?'alert':'teal'):''}
 ${s.feedback?callout(s.feedback):''}
 <div class="between"><span class="mute">${available}　<b>${a.marks.length}</b></span><button class="link" data-a="marks">查看记录 ${I('ChevronRight',14)}</button></div>
 ${evidence?'<p class="small wrap">'+evidence+'</p>':''}
 ${a.step===2&&a.answers[0]?.text?callout('我的初判　'+esc(a.answers[0].text)):''}
 <div class="row"><span class="label">${a.step===2?'情境追问':'当班任务'}</span><span class="spacer"></span>${badge(s.time,'fade')}</div>
 <h3 style="line-height:1.6">${esc(s.question)}</h3>
 ${s.choices.length?'<div class="stack tight">'+s.choices.map((c,i)=>`<label class="option"><input type="radio" name="choice" value="${i}" ${+draft.choice===i?'checked':''}><span>${esc(c)}</span></label>`).join('')+'</div>':''}
 ${field(text,`<textarea id="answer" maxlength="800" rows="${action?2:4}" placeholder="请用自己的话说明…">${esc(draft.text)}</textarea>`)}
 <small>本环节提交后保留原答。后续可补充新判断。</small></div>`,
 btn('close','返回查看','','secondary')+btn('commit',a.step===3?'交卷':'提交并继续',a.step===3?'CheckCheck':'ArrowRight'),{kind:'answer',side:!action})
}
async function commit(){
 const a=work,old=a.step,choice=Number($('input[name=choice]:checked')?.value??-1),text=$('#answer').value
 if(old<3&&choice===-1)throw Error('请先选择一项行动')
 const captured=a.role==='field'&&screen==='field'&&!a.state.evacuate?{shot:site.snap(),pose:site.pose(),sample:site.past?'08:42':clock()}:null
 await record('advance',{text,choice,photo:captured})
 if(captured){lastPhoto=work.photo||captured;rememberPose()}
 sessionStorage.removeItem(a.id+'-'+old)
 if(work.step===4){
  localStorage.removeItem(work.id);close(true);screen='result';review(work,false);return
 }
 site.setStage(work.state,work.state.scene)
 if(work.role==='desk'){control=work.step===1&&work.state.alarms.length?'alarm':'chat';clicked=-1}
 restoreScreen();tone(work.step===1||work.step===2)
 if(work.role==='field'&&work.step===1&&work.state.evacuate)response()
 else toast('已保存本环节记录 · '+steps[work.step],'CircleCheck')
}

const meta={g1:['GD-101','泵区可燃气体','%LEL','#bc5623',0,40],g2:['GD-102','管廊可燃气体','%LEL','#9064ba',0,40],flow:['FT-101','外输流量','m³/h','#1474a6',15,20],pressure:['PT-101','出口表压','MPa(g)','#00867a',.25,.4],level:['LT-101','储罐液位','%','#3657aa',55,70]}
const value=fmt
const liveRows=()=>[...work.state.rows.slice(0,-1),site.row]
function trendScreen(){
 const s=work.state,rows=liveRows(),sel=clicked<0?rows.length-1:clicked
 const tx=i=>18+((+rows[i].time.slice(-2)-40)/Math.max(1,+rows.at(-1).time.slice(-2)-40))*444
 const plot=k=>{
  const points=rows.map(r=>r[k]),mi=meta[k][4],ma=meta[k][5],ty=v=>65-49*(v-mi)/(ma-mi),shade=({g1:'#ffb579',g2:'#d2a7ff',level:'#7dbeff',flow:'#62d6ff',pressure:'#5fe5bf'})[k],row=rows[sel]
  return `<div class="trace"><div><b style="color:${shade}">${meta[k][0]}</b><small>${meta[k][1]} · ${meta[k][2]}</small><strong>${value(row,k)}</strong></div>
  <div class="spark"><svg viewBox="0 0 480 81" preserveAspectRatio="none">${[15,40,65].map(y=>`<path d="M18,${y}H462" stroke="#294351" stroke-width="1"/>`).join('')}
  <line x1="${tx(sel)}" y1="0" x2="${tx(sel)}" y2="78" stroke="#7796ad" stroke-dasharray="4,3"/>
  <polyline points="${points.map((v,i)=>v==null?'':tx(i)+','+ty(v)).join(' ')}" stroke="${shade}" fill="none" stroke-width="2.6" vector-effect="non-scaling-stroke"/>
  </svg>
  ${points.map((v,i)=>`<button data-a="cursor" data-v="${i}" title="${rows[i].time} · ${value(rows[i],k)}" style="left:${tx(i)/4.8}%;top:${(v==null?46:ty(v)-5)/.81}%;color:${shade}">${value(rows[i],k)}</button>`+(v===null?'':`<i class="${sel===i?'on':''}" style="left:${tx(i)/4.8}%;top:${ty(v)/.81}%;background:${shade}"></i>`)).join('')}</div>
  ${ic('cite','引用 '+meta[k][0],'Plus','',k)}</div>`
 }
 return `<div class="between wrap mb"><h3>趋势对比</h3><small>各行独立纵轴　末列按秒采样</small></div>
 <div class="chips">${Object.entries(meta).map(([k,v])=>tab('series',k,v[0],trendSet.includes(k),trendSet.includes(k)?'Check':'Plus')).join('')}</div>
 <div class="timebar">${rows.map((r,i)=>tab('cursor',i,r.time,i===sel)).join('')}</div>
 <div id="traces">${trendSet.length?trendSet.map(plot).join(''):callout('请在上方选择要对比的信号。')}</div>
 ${rows[sel].quality?callout('质量标志　'+rows[sel].quality,'alert'):''}`
}
function alarmsPanel(){
 const a=work.state.alarms
 return `<div class="between wrap mb"><h3>报警与事件记录</h3>${a.length&&!a[0].ack?btn('ack','记录知悉','BellRing','secondary sm'):''}</div>
 ${a.length?a.map(x=>`<div class="alarmrow"><b>${x.time}</b><span class="grow"><strong>${x.tag}</strong>　${x.name}</span>${btn('alignment','同刻趋势','ChartLine','dim sm')}${badge(x.ack?'已知悉 · 活动':'待确认','warm')}</div>`).join(''):callout('当前时段没有过程报警。')}
 <p class="small mute mt">记录知悉不消除报警。通知、处置和回执分别记录。</p>
 <h3 class="mt mb">操作日志</h3>${actionsList(work,8)}`
}
function actionsList(a,n=600){
 return `<div class="stack tight">${a.log.slice(-n).reverse().map(x=>`<div class="message"><span class="mute mono">${x.time}</span><span class="wrap">${esc(x.desc)}</span></div>`).join('')||'<small>暂无记录</small>'}</div>`
}
function dcsUI(){
 const s=work.state,last=s.alarms.at(-1)
 const items={overview:['工艺总览','Network'],trend:['运行趋势','ChartLine'],alarm:['报警记录','Bell'],cctv:['视频监控','Cctv'],chat:['岗位通信','MessagesSquare']}
 let body
 if(control==='overview')body=diagram(site.row,s)
 if(control==='trend')body=trendScreen()
 if(control==='alarm')body=alarmsPanel()
 if(control==='chat')body=`<div class="between mb wrap"><h3>当班通信</h3>${btn('verify','请求岗位回报','Radio','dim sm')}</div>${messages(s)}`
 if(control==='cctv')body=videos(s,activeCam)
 const fault=s.rows.at(-1).quality
 root.innerHTML=`<section class="console active-ui" aria-label="第一人称中控席位">
 <header>${ic('room','返回中控室','ArrowLeft','dark')}<div class="mast"><img src="/assets/mark.svg" width="27"><strong>乙醇外输</strong><span>OP-01</span></div>
 <div class="syn"><i></i>教学仿真<span class="more">　${modes[work.mode]}　/　情境 ${s.time}</span></div><div class="spacer"></div>
 <span class="refreshTime">采集 <b data-read="clock">${site.row.clock}</b></span>
 ${nav('brief','岗位卡','ClipboardList')}${work.mode==='train'?nav('hint','提示','Lightbulb'):''}${utilities()}${ic('leave','保存并退出','LogOut','dark')}</header>
 <div class="deskmenu">${Object.entries(items).map(([k,v])=>tab('panel',k,v[0],control===k,v[1])).join('')}<div class="spacer"></div>
 ${btn('base','交班记录','FileClock','ghost sm')}${btn('marks','证据 '+work.marks.length,'ClipboardCheck','ghost sm')}</div>
 <div class="display ${control}">${body}</div>
 <footer class="${last||fault?'hasalarm':''}">
 <button class="statusline" data-a="panel" data-v="alarm">${I(last||fault?'BellRing':'Activity',19)}<b>${last?last.time+'　'+last.tag+'　'+last.name:fault||'当前无活动报警'}</b> ${last?badge(last.ack?'已知悉 · 活动':'待确认','warm'):''}</button>
 <div class="spacer"></div><small>0${work.step+1} / 04　${steps[work.step]}</small>
 ${btn('verify','岗位核实','Radio','ghost sm')}${btn('response',work.step===3?'填写交接':'判断与响应','ArrowRight','bright sm')}</footer></section>`
 site.state=s
 site.seat.update(s,site.row)
 site.video.last=-Infinity
}
function refreshValues(row){
 if(screen!=='dcs')return
 for(const el of document.querySelectorAll('[data-read]')){
  const k=el.dataset.read
  el.textContent=k==='clock'?row.clock:fmt(row,k)
 }
 if(control==='trend'&&$('#traces')){
  const box=document.createElement('div');box.innerHTML=trendScreen()
  const updated=box.querySelector('#traces')
  if(updated){
   const old=$('#traces')
   for(const [i,src] of [...updated.querySelectorAll('.trace')].entries()){
    const dst=old.querySelectorAll('.trace')[i]
    if(!dst)continue
    dst.querySelector('strong').textContent=src.querySelector('strong').textContent
    dst.querySelector('polyline').setAttribute('points',src.querySelector('polyline').getAttribute('points'))
    for(const [j,q] of [...src.querySelectorAll('.spark button,.spark i')].entries()){
     const el=dst.querySelectorAll('.spark button,.spark i')[j]
     el.style.top=q.style.top;el.title=q.title;el.textContent=q.textContent
    }
   }
  }
 }
}
async function cite(k){
 const row=liveRows()[control==='trend'&&clicked>=0?clicked:work.state.rows.length-1],v=meta[k]
 const note=row.time+(row.clock?' · 采集 '+row.clock:'')+'　'+v[1]+' '+value(row,k)+' '+v[2]+(k==='g1'&&row.quality?' · '+row.quality:'')
 if(work.marks.some(m=>m.note===note))return toast('已经引用此时刻的测点')
 await record('mark',{item:{name:v[0],note,sample:row.time}});dcsUI();toast('已引用 '+v[0]+' · '+row.time,'Check')
}
function onWorld(type,data){
 if(type==='frame'&&screen==='room'&&!seated)updateSeatHint()
 if(type==='sample')return refreshValues(data)
 if(type==='focus'){fieldUI();toast(data+'　单击表面可留证，复位可退出放大','Gauge')}
 if(type==='framed')fieldUI()
 if(type==='frame')return screen==='home'?placeLabels():drawPins()
 if(type==='cam'){fieldUI();toast(data?'第一人称':'第三人称','ScanEye')}
 if(type==='follow'){fieldUI();toast(data?'视角跟随已开启':'自由观察已开启',data?'LocateFixed':'Compass')}
 if(type==='seat'&&!busy&&screen==='room'){seated=true;restoreScreen()}
 if(type==='report'&&!busy&&work&&work.step<4&&(screen==='field'||screen==='dcs'))response()
 if(type==='mark'&&!busy&&work)newMark(data)
 if(type==='miss')toast(data)
}

const markTitles=['现场与信号识别','风险判断依据','岗位处置','复判与交接']
const empty=msg=>`<div class="empty">${I('ClipboardList',38)}<p>${msg}</p></div>`
function heading(name,desc,back='home'){
 return `<div class="between wrap mb"><div class="row">${ic(back,'返回','ArrowLeft')}<div><h2>${name}</h2><span class="mute">${esc(desc)}</span></div></div></div>`
}
function recordTable(rows,admin=false){
 return rows.length?`<div class="tablewrap"><table><thead><tr><th>学员 / 时间</th><th>课程 / 班级</th><th>岗位</th><th>模式</th><th>进度</th>${admin?'<th>识别 / 依据 / 处置 / 复判</th>':''}<th>分数</th><th></th></tr></thead>
 <tbody>${rows.map(a=>`<tr><td><strong>${esc(a.name)}</strong><br><small>${date(a.updated)}</small></td><td>${esc(a.course)}<br><small>${esc(a.group)} ${a.task?' · '+a.task:''}</small></td><td>${roles[a.role]}</td><td>${modes[a.mode]} ${a.code?' · '+a.code:''}</td><td>${a.step===4?badge(a.reviewed?(a.release?'已发布':'已复核'):'待复核',a.reviewed?'':'warm'):badge(steps[a.step],'fade')}</td>${admin?'<td class="competence">'+(a.score?a.score.map(x=>x??'待补测').join('　/　')+'<br><small>提示 '+a.help+' 次 · '+(a.verified?'已查验':'未查验')+' · '+(a.changed?'调整判断':'未选调整')+'</small>':'—')+'</td>':''}<td>${a.total==null?a.pending?'待补测':'—':a.total+(a.reviewed?'':' 初评')}</td><td>${btn(admin?'review':'resume',admin?'查看':a.step===4?'回看':'继续','ArrowRight','dim sm',a.id)}</td></tr>`).join('')}</tbody></table></div>`:empty('暂无符合条件的记录')
}
async function historyView(){
 const rows=await api('mine',{items:mine()})
 popup('本机实训记录',`<div class="stack"><small>仅显示此浏览器保留的记录。未完成的任务可从最近一次保存处继续。</small>${recordTable(rows)}</div>`, '',{size:'max',kind:'history'})
}
function review(a,teacher){
 clearTimeout(timer);$('#toast').className=''
 viewed=a;close(true);screen=teacher?'grading':'result';pause()
 const {result:r,review:v}=a
 root.innerHTML=`<div class="page active-ui"><div class="pagein">
 ${heading(teacher?'答卷复核':a.step===4?'当班任务已提交':'任务记录',a.name+'　/　'+roles[a.role]+'　/　'+modes[a.mode]+'　/　'+a.group,teacher?'teacher':'home')}
 <div class="reviewgrid"><div class="stack">
 <div class="whitebox stack">
 <div class="between"><h3>${a.caseTitle?esc(a.caseTitle):'考试记录'}</h3>${badge(v?.release?'成绩已发布':v?'复核草稿':r?'规则初评':a.step<4?'尚未交卷':'等待复核','cool')}</div>
 ${r?`<div class="row scorebox"><span class="score">${v?.total??r.total??'待补测'}</span><small>/ 100　${v?'教师复核':'教学参考分'}</small></div>
 ${v?callout('<b>复核说明</b>　'+esc(v.comment)+'<br>原始初评：'+(r.total??'待补测'),'teal'):''}
 ${r.pending?callout('观察机会或补标记录尚待确认。未覆盖的观察项列为待补测，教师须结合本人的视野和补标记录核定。','alert'):''}
 ${r.flags.length?callout('<b>关键安全项待核对</b><br>'+r.flags.map(esc).join('、'),'alert'):''}
 <div class="stack">${markTitles.map((x,i)=>`<div class="stack tight"><div class="between"><b>${x}</b><span>${r.score[i]??'待补测'} / 25</span></div><div class="bar"><i style="width:${4*r.score[i]}%"></i></div><small>${esc(r.details[i])}</small></div>`).join('')}</div>
 ${callout('<b>复盘要点</b>　'+esc(r.example),'teal')}
 <small>每环节 25 分，依据对象匹配、查验、行动选择、关键词与回答完整度给出粗评。开放题须教师复核，不作为准入结论。</small>`:callout(teacher?'任务尚未提交。已作答环节及证据可在旁边查看。':'考卷已保存。教师复核并发布后，可从实训记录查看分数。')}
 </div>
 ${teacher&&r?`<div class="whitebox stack"><h3>教师复核</h3>
 ${field('复核分数（0–100）',input('total','分数',String(v?.total??r.total??""),'number'))}
 ${field('复核说明','<textarea id="comment" maxlength="700" placeholder="结合具体环节说明理由">'+esc(v?.comment)+'</textarea>')}
 ${r.flags.length?'<label class="row"><input type="checkbox" id="checked" '+(v?.checked?'checked':'')+'> 已复核所有关键安全项</label>':''}
 <div class="row">${btn('grade','保存复核','Save','secondary','draft')}${btn('grade','发布成绩','Check','primary','release')}</div></div>`:''}
 ${!teacher&&a.mode==='train'&&r?btn('retry','同岗补练 · 任务 0'+('ABCDE'.indexOf(r.next)+1),'Repeat2'):''}
 ${btn(teacher?'teacher':'home',teacher?'返回工作台':'返回厂区','ArrowLeft','secondary')}
 </div><div class="whitebox"><div class="tabs">${tab('reviewtab','answers','决策过程',tabReview==='answers','ListChecks')}${tab('reviewtab','marks','证据 '+a.marks.length,tabReview==='marks','Camera')}${tab('reviewtab','log','活动日志',tabReview==='log','History')}</div>
 <div class="panelbody stack">${tabReview==='marks'?evidenceList(a,false)+(a.photo?.shot?'<b>离场前最后可见画面</b>'+photo(a.photo):''):tabReview==='log'?actionsList(a):a.answers.map((x,i)=>`<article class="entry stack"><div class="between"><h3>${i+1}. ${steps[i]}</h3>${badge(x.time,'fade')}</div><p class="mute">${esc(x.prompt)}</p><b>${esc(x.option)}</b><p class="wrap">${esc(x.text||'先行动，未填附加说明')}</p></article>`).join('')||empty('尚未提交判断')}</div>
 </div></div></div></div>`
}
async function teacher(){
 const status=await api('health')
 if(!status.admin){
  popup(status.ready?'教师工作台':'首次设置教师口令',`<div class="stack">
  ${callout(status.ready?'输入本机设置的教师口令即可管理任务与复核记录。':'仅限教师首次设置。请使用至少 6 个字符并妥善保管。本机课堂使用前请先完成此设置。')}
  ${field('教师口令',input('pin','至少 6 个字符','','password',120))}
  ${!status.ready?field('确认口令',input('confirmPin','再次输入','','password',120)):''}</div>`,
  btn('close','返回','','secondary')+btn('login',status.ready?'进入工作台':'设置并进入','LockKeyhole'),{kind:'teacher'})
  return
 }
 adminData=await api('admin')
 adminUI()
}
function adminUI(){
 close(true);screen='admin';pause()
 const {records,tasks:groups,titles}=adminData
 const rows=records.filter(a=>(!trainFilters.task||a.task===trainFilters.task)&&(!trainFilters.q||[a.name,a.course,a.group].join(' ').includes(trainFilters.q)))
 const final=records.filter(a=>a.step===4)
 const calc=[['班级任务',groups.length],['已交卷',final.length],['待复核',final.filter(a=>!a.reviewed).length],['涉及安全项',final.filter(a=>a.flags.length).length]]
 root.innerHTML=`<div class="page active-ui"><div class="pagein stack air">
 <div class="between wrap"><div><div class="label">乙醇外输泵区　/　本机课堂</div><h2 class="mt">教师工作台</h2></div><div class="row">${btn('newtask','发布任务','Plus')}${btn('logout','退出教师端','LogOut','secondary')}</div></div>
 <div class="stats">${calc.map(t=>`<div class="whitebox"><b class="mute">${t[0]}</b><h2 class="mt">${t[1]}</h2></div>`).join('')}</div>
 <div class="whitebox"><div class="tabs">${tab('adminTab','tasks','任务管理',adminTab==='tasks','ClipboardList')}${tab('adminTab','records','答卷与复核',adminTab==='records','GraduationCap')}
 </div><div class="panelbody stack">${adminTab==='tasks'?
 (groups.length?groups.map(t=>`<div class="taskrow"><div class="grow"><h3>${esc(t.course)}　${badge(t.group)}</h3><small>${roles[t.role]}　/　${modes[t.mode]}　/　${titles[t.code]}　/　${date(t.created)}</small></div>
 <div><small>任务码</small><h3 class="accent">${t.number}</h3></div>
 ${btn('lookup','答卷 '+records.filter(a=>a.task===t.number).length,'FileText','dim sm',t.number)}
 ${btn('toggleTask',t.active?'停止加入':'重新开放',t.active?'Pause':'Play','secondary sm',t.number)}</div>`).join(''):empty('先发布一项任务。学生可在岗位卡用任务码加入。'))+callout('任务码只在此台电脑的本地服务有效。已加入的任务可继续完成。学生使用前请退出教师端。'):
 '<div class="row wrap"><div class="grow">'+input('filter','姓名、课程或班级',trainFilters.q)+'</div>'+btn('filter','查询','Search','secondary sm')+btn('clear','清空筛选','RotateCcw','secondary sm')+btn('csv','导出 CSV','Download','dim sm')+'</div>'+(trainFilters.task?badge('任务码 '+trainFilters.task):'')+recordTable(rows,true)}
 </div></div></div></div>`
}
function newTask(){
 popup('发布班级任务',`<div class="stack">${field('关联课程',input('course','请输入课程','化工安全技术'))}${field('班级',input('group','例如 应用化工 1 班'))}
 <div class="pair">${field('岗位',select('taskRole',roles,'field'))}${field('模式',select('taskMode',modes,'train'))}</div>
 ${field('情境版本',select('taskCode',adminData.titles,'A'))}${callout('任务使用本地教学脚本 v0.1。试用数据尚未专业审定，不作为正式准入题库。')}</div>`,
 btn('close','取消','','secondary')+btn('publish','发布并生成任务码','Check'))
}
function exportCSV(){
 const rows=adminData.records.filter(a=>(!trainFilters.task||a.task===trainFilters.task)&&(!trainFilters.q||[a.name,a.course,a.group].join(' ').includes(trainFilters.q)))
 const text=[['姓名或学号','课程','班级','任务码','岗位','模式','题本','阶段','分数','复核','发布','安全项','时间','初评识别','初评依据','初评处置','初评复判','提示次数','主动核实','选择调整判断','脚本版本'],...rows.map(a=>[a.name,a.course,a.group,a.task,roles[a.role],modes[a.mode],a.code,a.step===4?'已交卷':steps[a.step],a.total,a.reviewed?'已复核':'未复核',a.release?'已发布':'未发布',a.flags.join('、'),new Date(a.updated).toLocaleString('zh-CN'),...(a.score||['','','','']).map(v=>v??'待补测'),a.help,a.verified==null?'':a.verified?'是':'否',a.changed==null?'':a.changed?'是':'否',a.version])].map(row=>row.map(v=>'"'+String(v??'').replace(/^([=+@\-\t\r])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));link.download='乙醇外输实训成绩.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

function setup(r,c='A',name=''){
 prep={role:r,mode:'train',classed:false,code:c,name:name||localStorage.getItem('etoh-last-name')||''};prepare()
}
function onStepChange(){
 if(screen==='dcs')dcsUI()
 if(screen==='field'||screen==='room')fieldUI()
 if(screen==='safe')safeView()
}
function rememberPose(){
 if(work?.step<4&&['field','room'].includes(screen)){
  try{localStorage.setItem(work.id,JSON.stringify({pose:site.pose(),photo:work.photo?undefined:lastPhoto}))}catch{}
 }
}
async function act(a,v){
 switch(a){
  case 'home':home();break
  case 'tour':tour=v;site.viewpoint(v);renderHome();break
  case 'labels':labels=!labels;if(tour!=='intro'){tour='intro';site.reset();labels=true}renderHome();break
  case 'no':case 'close':close();break
  case 'camera':site.switchCam();break
  case 'guide':guide();break
  case 'walk':close();site.go(v);break
  case 'roam':site.walk.stop();site.motion.clear();site.refresh=true;toast('已切换自由漫游，可用 WASD 行走','Footprints');break
  case 'halt':site.walk.stop();close();site.refresh=true;break
  case 'meter':site.targetMeter();break
  case 'frame':site.framing=!site.framing;fieldUI();toast(site.framing?'请拖出一个小框，将观察部位置于中心':'已恢复单击标记');break
  case 'plus':case 'minus':site.magnify(a==='plus'?1.22:.81);break
  case 'side':site.shoulder*=-1;site.refresh=true;toast('已换肩，第三人称生效');break
  case 'follow':site.toggleFollow();break
  case 'reset':site.walk.stop();site.lastFocus=null;if(site.mode==='menu'){tour='intro';site.reset();renderHome()}else{site.player.az=0;site.player.el=-.045;site.zoomTarget=1;site.refresh=true}break
  case 'quality':popup('画面设置','<div class="stack">'+field('画质',select('graphics',{high:'精细 · 环境遮蔽与抗锯齿',lite:'流畅 · 适合低配置电脑'},site.quality))+callout('两档均保留设备、铭牌、现场表计、遮挡与关键证据。')+'</div>',btn('applySettings','应用设置','Check','primary w100'));break
  case 'applySettings':site.quality=$('#graphics').value;localStorage.setItem('etoh-quality',site.quality);site.resize();close();break
  case 'fullscreen':if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();break
  case 'sound':sound=!sound;localStorage.setItem('audio',sound?'on':'off');tone();if(screen==='home')renderHome();else onStepChange();toast(sound?'提示音已开启':'提示音已关闭');break
  case 'help':help();break
  case 'choose':setup(v);break
  case 'source':prep.name=$('#student').value;prep.number=$('#taskNo')?.value;prep.classed=v==='join';prepare();break
  case 'start':await start();break
  case 'history':await historyView();break
  case 'resume':{
   const key=mine().find(i=>i.id===v)?.token
   const a=await api('read',{id:v,token:key})
   tabReview='answers';if(a.step===4)review(a,false);else {enter(a,key);await record('view',{desc:'从本机记录继续任务'})}
   break
  }
  case 'retry':{
   const {role,result,name}=viewed;home();setup(role,result.next,name==='自主练习'?'':name);break
  }
  case 'collapse':$('.hud').classList.toggle('min');break
  case 'leave':rememberPose();await record('view',{desc:'选择保存退出'});confirmBox('退出当前任务','已提交的作答、证据和查看记录保存在本机。可从实训记录继续。','home','保存并退出');break
  case 'brief':popup('当班任务卡',`<div class="stack"><div class="row">${badge(roles[work.role])}${badge(modes[work.mode],'cool')}<b>${esc(work.name)}</b></div><p>${tasks[work.role]}</p>${callout(access[work.role],'teal')}<p>T-101 向配料车间供料。P-101A / B 并联，一用一备。可调用当班记录，或向对方岗位请求核实。</p><p>本题撤离广播生效时，在行动页选择退避，按预案转至模拟联络点。无需自行寻找出口或重回现场。</p><small>当前为教学模拟，非现场操作规程。实训脚本 v0.1。</small></div>`,btn('help','查看操作说明','Keyboard','secondary')+btn('close','返回任务','ArrowRight'));break
  case 'hint':await record('hint',{desc:'请求本环节提示'});popup('训练提示',callout(esc(work.state.check),'teal'),btn('close','继续观察','Check'));break
  case 'sample':{
   if(screen!=='field'||work.step!==0)return
   const past=v==='past'
   await record('verify',{desc:'对照本人当前视点 '+(past?'08:42':'08:43')+' 画面'})
   site.compare(past);fieldUI();break
  }
  case 'base':await record('verify',{desc:'查阅 08:40 交班记录'});popup('08:40　交班记录',`<div class="stack"><p>储运单元　/　T-101 向配料车间外输</p>
  ${callout('P-101'+work.state.activePump+' 运行，另一台备用。'+(work.state.rain?'上一班记录有阵雨，已留存地坪状况。':'本班天气晴。'))}
  ${work.role==='field'?callout('交班时巡查记录<br>F-01 器材柜前无遮挡，A、B 两台泵均可从南侧通道观察。'+(work.state.rain?'雨后有固定湿痕。':'A 泵座外缘干燥。')):callout('GD-101、GD-102　0 %LEL<br>FT-101 外输流量　18.0 m³/h<br>PT-101 出口表压　0.32 MPa(g)<br>LT-101 液位　62.18 %')}
  <small>仅代表本题交接时刻。%LEL 表示相对爆炸下限的百分比。示值不可作为工程设定或操作依据。</small></div>`,btn('close','返回任务','ArrowRight'));break
  case 'addmark':await record('mark',{item:{...pendingMark,note:$('#marknote').value}});pendingMark=null;close();onStepChange();toast('已保存现场证据','Check');break
  case 'marks':marks();break
  case 'remark':popup('在已见画面上补标','<div class="stack"><p class="mute">点击图中的位置，然后填写说明。</p>'+photo(lastPhoto,'retag')+'</div>',btn('close','返回','','secondary'),{size:'wide',kind:'remark'});break
  case 'remove':await record('remove',{markId:v});onStepChange();marks();break
  case 'response':response();break
  case 'commit':await commit();break
  case 'seat':seated=true;restoreScreen();break
  case 'room':seated=false;site.refresh=true;restoreScreen();break
  case 'panel':control=v;await record(['trend','cctv'].includes(v)?'verify':'view',{desc:'打开'+({overview:'工艺总览',alarm:'报警记录',trend:'趋势页',cctv:'V'+activeCam+' 监控',chat:'岗位通信'})[v]});dcsUI();break
  case 'series':if(trendSet.includes(v))trendSet=trendSet.filter(k=>k!==v);else{trendSet.push(v);await record('verify',{desc:'核对 '+meta[v][0]+' 趋势'})}dcsUI();break
  case 'cursor':clicked=+v;await record('verify',{desc:'对照趋势游标 '+work.state.rows[clicked].time+'　'+trendSet.map(k=>meta[k][0]).join('、')});dcsUI();break
  case 'cite':await cite(v);break
  case 'feed':activeCam=+v;await record('verify',{desc:'查看 V'+v+' 固定机位'});dcsUI();break
  case 'videoMark':{
    const offline=work.state.offline&&activeCam===1,name='V'+activeCam+(offline?' 状态':' 监控')
    if(work.marks.some(m=>m.name===name&&m.time===clock()))return toast('已引用此时刻的机位记录')
    await record('mark',{item:{name,note:clock()+(offline?' 信号中断':' '+channels[activeCam-1].name+' · 采集 '+($('#livefeed')?.dataset.stamp||site.row.clock)),sample:clock(),shot:offline?null:site.takeFeed(activeCam)}});dcsUI();toast('已引用该机位与时刻');break
  }
  case 'verify':await record('verify',{desc:'请求岗位回报'});onStepChange();popup('岗位回报',callout(esc(work.state.events.at(-1)),'teal'),btn('close','返回任务','ArrowRight'));break
  case 'alignment':control='trend';clicked=work.state.rows.findIndex(r=>r.time===work.state.alarms[0].time);trendSet=[work.state.alarms[0].tag==='GD-102'?'g2':'g1','flow','pressure'];await record('verify',{desc:'从活动报警对齐同刻趋势'});dcsUI();break
  case 'ack':if(!work.state.alarms.length)throw Error('当前没有待确认的报警');await record('ack',{desc:'记录知悉当前报警'});dcsUI();break
  case 'teacher':await teacher();break
  case 'login':{
   const secret=$('#pin').value,setup=!!$('#confirmPin')
   if(setup&&secret!==$('#confirmPin').value)throw Error('两次口令不一致')
   const data=await api('login',{secret,setup});adminToken=data.token;sessionStorage.setItem('teacher-token',adminToken)
   await teacher();break
  }
  case 'logout':await api('logout');adminToken='';sessionStorage.removeItem('teacher-token');adminData=null;home();break
  case 'newtask':newTask();break
  case 'publish':{
   const info=await api('publish',{role:$('#taskRole').value,mode:$('#taskMode').value,course:$('#course').value,group:$('#group').value,code:$('#taskCode').value})
   adminTab='tasks';await teacher();toast('任务已发布 · '+info.number,'Check');break
  }
  case 'adminTab':adminTab=v;trainFilters={q:'',task:''};await teacher();break
  case 'filter':trainFilters.q=$('#filter').value.trim();adminUI();break
  case 'clear':trainFilters={q:'',task:''};adminUI();break
  case 'lookup':trainFilters={q:'',task:v};adminTab='records';adminUI();break
  case 'toggleTask':await api('switch',{number:v});await teacher();break
  case 'csv':exportCSV();break
  case 'review':tabReview='answers';review(await api('read',{id:v,asTeacher:true}),true);break
  case 'reviewtab':{
   const prev=[$('#total')?.value,$('#comment')?.value,$('#checked')?.checked]
   tabReview=v;review(viewed,screen==='grading')
   if($('#total')){$('#total').value=prev[0];$('#comment').value=prev[1];if($('#checked'))$('#checked').checked=prev[2]}
   break
  }
  case 'grade':{
   if(!$('#total').value)throw Error('请填写复核分数')
   const updated=await api('review',{id:viewed.id,total:$('#total').value,comment:$('#comment').value,checked:$('#checked')?.checked,release:v==='release'})
   review(updated,true);toast(v==='release'?'已发布成绩':'复核草稿已保存','Check');break
  }
 }
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button[data-a]')
 if(!btn&&e.target.matches('.retag img')){
   const r=e.target.getBoundingClientRect()
   newMark({...lastPhoto,u:(e.clientX-r.x)/r.width,v:(e.clientY-r.y)/r.height,name:'已见画面补标',point:[]});return
 }
 if(!btn||busy)return
 if(screen==='field'&&work?.state?.evacuate&&['guide','walk','roam','meter','camera','side','reset','plus','minus','sample','frame'].includes(btn.dataset.a))return toast('已中止巡查，请先回应当班通信。')
 busy=true
 try{await act(btn.dataset.a,btn.dataset.v)}catch(err){console.error(err);toast(err.message==='Failed to fetch'?'本地服务未连接，请重新启动。':err.message,'CircleAlert')}
 finally{busy=false}
})
document.addEventListener('input',e=>{
 if(e.target.id==='mode')prep.mode=e.target.value
 if(e.target.id==='case')prep.code=e.target.value
 if(e.target.id==='mode')$('#prepHint').textContent=e.target.value==='exam'?'独立作答，不提供提示或即时得分。成绩由教师复核后发布。':'提交后提供教学初评与补练建议。'
 if(modeUI==='answer'&&work){
  sessionStorage.setItem(work.id+'-'+work.step,JSON.stringify({text:$('#answer')?.value,choice:$('input[name=choice]:checked')?.value}))
 }
})
document.addEventListener('keydown',e=>{
 if(e.code==='KeyR'&&['dcs','safe'].includes(screen)&&!dlg.innerHTML&&!overlay.innerHTML&&!busy)response()
 if(e.key==='Escape'&&(dlg.innerHTML||overlay.innerHTML))close()
 if(e.key==='Enter'&&['pin','confirmPin','filter'].includes(e.target.id))$('[data-a="'+(e.target.id==='filter'?'filter':'login')+'"]')?.click()
})
window.addEventListener('beforeunload',rememberPose)
try{
 site=new Site($('#view'),onWorld)
 home()
 $('#boot').remove()
}catch(err){console.error(err);$('#status').textContent='三维渲染启动失败。请使用支持 WebGL 2 的浏览器并开启硬件加速。 '+err.message}


