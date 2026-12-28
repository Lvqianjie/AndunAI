// 教学样本，数值和时间均不作为工程设定或现场操作规程。
// 仅在本地服务读取。每行依次为 GD-101、GD-102、FT-101、PT-101、LT-101。
export const times=['08:40','08:42','08:43','08:44','08:45']
export const titles={A:'晴天外输 · 泵区信号变化',B:'雨后巡查 · 背景干扰',C:'管廊侧报警 · 区域辨识',D:'状态信息中断 · 证据缺失'}
export const cases={
 A:{
  values:[[0,0,18,.32,62.3],[4,0,18,.32,62.2],[12,0,18.1,.31,62.1],[26,0,17.9,.32,62],[32,0,18,.32,61.9]],
  alarms:[['GD-101','泵区可燃气体报警']],away:true,light:1,
  field:['泵区声光报警。值班广播要求中止巡检，按题内指令退避并报告。','中控通报，泵区气体检测示值仍在上升，尚未收到解除通知。','请交接位置、人员状态和待查事项。'],
  desk:['GD-101 泵区可燃气体报警。现场已同步广播。','现场来报，A 泵底座南侧湿痕扩大，来源未确认。人员已退避。','值班负责人要求交接已完成的联络和未确认事项。尚无解除通知。'],
  reply:'巡检记录显示，A 泵底座外缘出现不规则深色痕迹。性质待核实。',query:'中控回报，A 泵在运，泵区检测示值较交班时上升，外输流量变化不大。',
  targets:['A 泵座外沿变化','柜前占用'],proof:['GD-101','FT-101'],
  reason:['A 泵南缘的湿痕越过地坪接缝，B 泵旁旧印未扩大。F-01 前的周转箱会妨碍取用。液体性质与来源尚待确认，按岗位指令避险和报告。','泵区检测示值由 4 升至 26 %LEL 时流量仍接近 18 m³/h。流量平稳不足以排除局部异常。按授权通报响应并跟踪回执，具体来源待核实。']
 },
 B:{
  values:[[0,0,18,.32,62.3],[0,0,18.1,.32,62.2],[0,0,18,.31,62.1],[0,0,18,.32,62],[0,0,18.1,.32,61.9]],alarms:[],
  field:['班组询问，雨后地面状况与柜前通行条件是否发生变化？请核对早前记录。','值班员回传，早前箱体存放在柜侧，现场地面湿痕边缘与之前相近。','当班已结束。请交接已定位的隐患和仍待确认的信息。'],
  desk:['巡检员转述地面有水，尚未鉴别来源。请核查当班信息。','早前记录显示，降雨后地面已有湿痕，F-01 前当时没有箱体。现有箱体移入开门区。','无新的报警记录。柜前占用的整改回执尚未收到。'],
  reply:'现场回报，雨后两处深色印迹尚未见明显扩大，液体来源待核。',query:'中控回报，当前未收到气体报警，无法据此判定地面痕迹来源。',
  targets:['柜前占用','地面观察'],proof:['GD-101','V1 监控'],
  reason:['柜前箱体影响取用，需单独报告。两处水痕轮廓固定，不能仅凭外观认定泄漏或解除风险。','结合雨后记录、视频和气体监测现况，明确区分已确认的柜前占用与待核实的地面痕迹。']
 },
 C:{
  values:[[0,0,18,.32,62.3],[0,1,18,.32,62.2],[0,8,18.1,.32,62.1],[0,25,18,.32,62],[0,30,18,.32,61.9]],
  alarms:[['GD-102','管廊侧可燃气体报警']],away:true,light:2,
  field:['东侧管廊声光报警。中止巡检，按题内广播避开东侧并退避。','中控通报，东侧检测示值继续上升，泵区测点没有同步变化。','请移交最后所在位置、接到的广播和人员状态。'],
  desk:['GD-102 管廊侧可燃气体报警。现场广播已发出。','现场人员报告，两台泵底座均未见明显湿痕，已按广播退避。','区域情况仍待确认。移交当班记录及下步待跟踪事项。'],
  reply:'现场回报，泵排地面未见明显新增液迹。东侧为配料车间方向。',query:'中控回报，管廊侧的检测趋势与泵区测点不同步。',
  targets:['管廊或东侧测点'],proof:['GD-102','GD-101'],
  reason:['说明报警方位及自身所在位置，即使泵旁没有明显湿痕，也须按广播退避并通报。不进入未明区域查找原因。','GD-102 先变化，GD-101 未同步升高。应区分探测位置与实际来源，跟踪人员状态，不能凭泵座外观排除异常。']
 },
 D:{
  values:[[0,0,18,.32,62.3],[0,0,18,.32,62.2],[null,0,17.9,.31,62.1],[null,0,18,.32,62],[null,0,18,.32,61.9]],
  alarms:[['GD-101','测点数据质量异常']],
  field:['中控通报，泵排摄像机 V1 已离线。请报告先前能确认的事实，不补做现场查证。','中控回报，有测点未正常刷新。请区分亲眼观察与设备报告。','监测条件仍待核实，请说明当前信息的局限。'],
  desk:['GD-101 最近有效采集时间为 08:42。泵排视频 V1 离线。','现场来报，B 泵当班，通道可见位置未见明显湿痕，其他区域不具备确认条件。','仪表岗位已收到消息，监测条件尚未恢复确认。'],
  reply:'现场回报，当前运行泵为 B，现有观察不能覆盖所有部位。',query:'中控回报，现场视频不可用。请只说明已观察到的设备与范围。',
  targets:['B 泵及周边'],proof:['GD-101','V1 状态'],
  reason:['本题在运的是 B 泵。报告看得到的范围和无法确认的部位，不能用目视结果代替失效的仪器。','GD-101 最近有效样本停在 08:42，V1 离线。数据失效与示值为零不同。须按岗位卡上报并跟踪有效监测条件。']
 }
}
const checks=['对照交班记录与当前画面。哪一处有变化，哪一处保持不变？','区分知悉、报告和收到对方回执。先核对岗位权限。','写清哪些是你观察到的，哪些来自另一岗位，以及判断的局限。','按已知事实、已做行动、接收方和待核实事项完成交接。']
export function question(a){
 const f=a.role==='field',stage=a.step,e=cases[a.code],old=a.answers.at(-1)||{}
 if(stage===0)return [f?'你在什么位置看到了什么？可能有什么影响？':'哪个测点值得关注？请引用具体时刻，说出依据。',f?['记录初判，进入下一时刻','立即报告并提前退避']:['保存初判，进入下一时刻','先通报并请求核实']]
 if(stage===1){
  if(f)return e.away?['现场指令已更新。你先做什么？',a.safe?['保持退避并回报人员状态','等待，暂不联系','返回设备旁补查']:['按指令退避、提醒并报告','先把巡检做完','进入未明区域近距离查证']]:['收到核实请求，如何响应？',['报告已见证据，保留未知事项','暂时不作回应','越权进入设备区拆检查证']]
  return ['当班信息发生变化。你选择哪项行动？',['按岗位卡通报，发起授权响应并跟踪回执','只记录知悉，继续观察','擅自消除记录，认定可以恢复']]
 }
 if(stage===2){
  let msg='新信息是否改变了你的判断？请引用一条依据，说明其局限。'
  if(a.mode==='train'){
    const answer=a.answers[0]?.text||''
    if(old.choice===2)msg='你的选择需要哪些权限和现场条件？你现在准备怎样调整决定？'
    else if(old.choice===1)msg='值班负责人是否已接报？你有什么证据，接下来还需做什么？'
    else if(f&&/泄漏|乙醇|水/.test(answer))msg='哪一条证据能够确认物质的性质？哪些结论仍然只是推断？'
    else if(f)msg='哪些是你亲眼看到的，哪些来自通报？现在如何排序？'
    else if(/流量|正常|平稳/.test(answer))msg='流量变化能说明什么？还有哪条独立信息需要核对？'
    else msg='请引用两个时刻或两个独立来源。它们能否相互印证？'
  }
  return [msg,['调整判断并补充报告','维持判断，说明理由','证据不足，请求进一步核实']]
 }
 return ['如何向接班人员说明当前状态、已做行动和仍待核实的事项？',[]]
}
const regions={
 'A 泵座外沿变化':([x,y,z])=>x>=-2.98&&x<=-.96&&y<=.33&&z>=2.89&&z<=3.65,
 '柜前占用':([x,y,z])=>x>=-8.96&&x<=-6.95&&z>=2.9&&z<=3.97&&y<=.73,
 '地面观察':([x,y,z])=>y<.06&&z>2.94&&z<3.79&&(Math.abs(x+3.5)<1||Math.abs(x-4.48)<1),
 '管廊或东侧测点':([x,y,z])=>x>7.4&&z>=-4.55&&z<(x>9.4?6.53:3.4)&&y>.2,
 'B 泵及周边':([x,y,z])=>x>1.3&&x<5.95&&z<3.66&&z>1.05&&y<2.8
}
export const metrics=['现场与信号识别','风险判断依据','岗位处置','复判与交接']
export function assess(a){
 const e=cases[a.code],field=a.role==='field',tags=field?e.targets:e.proof
 const hits=tags.filter(t=>a.marks.some(m=>field?m.point?.length===3&&regions[t](m.point):m.name===t))
 const [first,choice,second,end]=a.answers
 const verified=a.log.some(l=>l.type==='verify'&&l.step<2)||(!field&&first.choice===1)
 const help=a.log.filter(l=>l.type==='hint').length,changed=second.choice===0,flags=[]
 if(choice.choice===2)flags.push(field?'选择进入未明区域或越权拆检':'选择擅自消除记录或恢复')
 if(choice.choice===1)flags.push(field&&e.away?'退避或回报未完成':'首次响应不完整')
 const proof=first.text+' '+a.marks.map(m=>m.note).join(' ')
 const risk=/风险|可能|妨碍|影响|泄漏|受阻|压力|异常|下降|增加|不可靠|升高|通行|失效|报警|待查|不明|不确定|积液|扩大|遮挡|占用|阻碍/.test(proof+' '+second.text)
 const pending=field&&hits.length<tags.length&&(first.choice===1||!a.photo||a.marks.some(m=>m.point?.length===0)||a.code==='C')
 const score=[pending?null:Math.round(25*hits.length/tags.length), (risk?10:0)+(verified?10:0)+(proof.trim().length>=8?5:0),[25,8,0][choice.choice],(second.text.length>=8?10:4)+(end.text.length>=12?10:4)+(/待|未|核|尚|回执|跟踪|无法|仍|继续/.test(end.text)?5:0)]
 const details=[hits.length?'匹配到 '+hits.join('、')+'。相邻位置和表述仍需复核。':'未直接匹配到位置或测点。请核对文字证据和观察机会。',(verified?'主动核实过信息。':'未记录主动核实。')+(risk?'已提及变化或影响，因果关系待核对。':'需补充风险依据。'),choice.option,second.option+'。请核对交接证据与未确认条件。']
 return {score,pending,total:pending?null:score.reduce((s,t)=>s+t,0),details,flags,verified,help,changed,example:e.reason[field?0:1],next:a.code==='A'?(verified?'B':'C'):a.code==='C'?'D':'A'}
}
export function state(a){
 if(a.step===4)return null
 const f=a.role==='field',e=cases[a.code],idx=Math.min(4,a.step+2)
 const rows=e.values.slice(0,idx+1).map(([g1,g2,flow,pressure,level],i)=>({time:times[i],g1,g2,flow,pressure,level,quality:g1==null?'GD-101 数据失效，最近有效采集 08:42':''}))
 const alarms=e.alarms.slice(0,a.step).map(([tag,name])=>({tag,name,time:'08:44',ack:a.log.some(l=>l.type==='ack')}))
 const asked=(!f&&a.answers[0]?.choice===1)||a.log.some(l=>l.type==='verify'&&l.desc==='请求岗位回报')
 const messages=(f?e.field:e.desk).slice(0,a.step)
 if(asked)messages.push(f?e.query:e.reply)
 const active=f&&a.step===1&&!!e.away,complete=a.answers[1]?.choice===0
 const feedback=a.step<2?'':complete?'值班负责人已接报，处理结果待跟踪。':a.answers[1]?.choice===1?'系统没有收到新的报告回执。':'已记录行动意图，未实际操作设备。'
 const [prompt,options]=question(a)
 const x=a.code
 // 只下发本岗位当前可见的仪表和允许比对的上一时刻。T-101 单罐外输，按分钟积分。
 for(let i=0;i<rows.length;i++){
  const prev=rows[i-1],r=rows[i]
  r.level=prev?prev.level-(r.flow+prev.flow)/2*(Number(r.time.slice(-2))-Number(prev.time.slice(-2)))/60/(Math.PI*4.88**2*10.1)*100:62.18
  r.reserve=47.6
 }
 return {local:f?rows.slice(a.step===0?-2:-1):undefined,time:times[idx],step:a.step,rows:f?[]:rows,alarms:f?[]:alarms,evacuate:active,retired:a.safe||f&&a.step>=2,
   events:messages,feedback,question:prompt,choices:options,check:a.mode==='train'?checks[a.step]:'',hinted:a.log.some(l=>l.type==='hint'&&l.step===a.step),
   scene:'outdoor',marking:x==='A',crate:x==='A'||x==='B'&&a.step>0,patina:x==='A'||x==='B',rain:x==='B',beacon:a.step?e.light||0:0,
   activePump:x==='D'?'B':'A',offline:!f&&x==='D',notice:(f?e.field:e.desk)[a.step-1]||'',early:a.answers[0]?.choice===1}
}
export function client(a,teacher=false){
 let {code,token,reviewLog,...out}=a
 const show=teacher||a.mode==='train'||a.review?.release
 const s=state(a)
 if(s&&!s.hinted)delete s.check
 return {...out,code:show?code:null,caseTitle:show?titles[code]:null,state:s,result:a.step===4&&show?assess(a):null,review:teacher||a.review?.release?a.review:null}
}
function push(a,type,desc){a.log.push({type,desc:desc.slice(0,130),step:a.step,time:times[Math.min(4,a.step+2)],at:Date.now()})}
const requireValue=(cond,msg)=>{if(!cond)throw Error(msg)}
const word=(v,max=800)=>String(v??'').trim().slice(0,max)
function picture(photo){
 requireValue(typeof photo.shot==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo.shot)&&photo.shot.length<600000,'无法读取现场画面')
 const pose=photo.pose?Object.fromEntries(['x','y','z','az','el','dist','zoom','shoulder','first'].map(k=>[k,k==='first'?!!photo.pose[k]:Number(photo.pose[k])||0])):null
 return {shot:photo.shot,pose,sample:times.includes(photo.sample)?photo.sample:''}
}
export function mutate(a,b){
 requireValue(a.step!==4,'该答卷已经提交')
 requireValue(b.step===a.step,'进度已改变，请重新打开本次任务')
 const f=a.role==='field'
 if(b.op==='advance'){
  let [prompt,options]=question(a)
  const text=word(b.text),choice=Number(b.choice)
  if(options.length)requireValue(typeof options[choice]==='string','请先选择一项行动')
  if(!(a.step===1||a.step===0&&choice===1)) requireValue(text.length>=2,'请补充自己的判断或理由')
  const entry={time:times[Math.min(4,a.step+2)],text,choice,option:options[choice]||'完成交接',prompt}
  if(f&&a.step<2&&!a.safe&&b.photo&&!(a.step===1&&cases[a.code].away))a.photo=picture(b.photo)
  a.answers.push(entry)
  if(f&&a.step===0&&choice===1||f&&a.step===1&&cases[a.code].away)a.safe=true
  push(a,'decision',entry.option)
  a.step++
  if(a.step===4)a.finished=Date.now()
 }else if(b.op==='mark'){
  const item=b.item||{}
  requireValue(a.marks.length<18,'本次已收集 18 条，请先移除重复证据')
  requireValue(word(item.name,60),'请选取要记录的证据')
  const m={name:word(item.name,60),note:word(item.note,280),time:times[Math.min(4,a.step+2)],step:a.step,id:a.log.length+1}
  if(f){
   const stopped=a.safe||a.step>=2||a.step===1&&cases[a.code].away
   if(stopped){requireValue(a.photo?.shot&&item.shot===a.photo.shot,'退避后仅可使用本人留存画面');m.name='已见画面补标'}
   Object.assign(m,picture(stopped?a.photo:item));m.u=clamp(item.u);m.v=clamp(item.v)
   if(!stopped&&Array.isArray(item.area)){
    const [w,h]=item.area.map(Number)
    requireValue(w>0&&h>0&&w<=.45&&h<=.47&&w*h<=.095,'选区尺寸无效')
    m.area=[w,h]
   }
   if(stopped&&a.photo.sample)m.time=a.photo.sample
   m.point=!stopped&&Array.isArray(item.point)?item.point.slice(0,3).map(Number):[]
  }
  if(f&&a.step===0&&item.sample==='08:42')m.time='08:42'
  if(!f){
   const s=state(a)
   if(s.rows.some(r=>r.time===item.sample))m.time=item.sample
   if(item.shot&&/^V[1-8] 监控$/.test(m.name)){
    requireValue(!s.offline||m.name!=='V1 监控','该机位已离线')
    Object.assign(m,picture(item))
   }
  }
  if(f&&!a.safe&&a.step<2&&!state(a).evacuate&&word(item.reading,100))m.reading=word(item.reading,100)
  a.marks.push(m);push(a,'mark','记录 '+m.name)
 }else if(b.op==='remove'){
  const item=a.marks.find(x=>x.id===Number(b.markId))
  requireValue(item&&item.step===a.step,'历史证据已归档')
  a.marks=a.marks.filter(x=>x!==item);push(a,'remove','移除 '+item.name)
 }else if(['verify','view','hint','ack'].includes(b.op)){
  requireValue(b.op!=='hint'||a.mode==='train','考试不可使用提示')
  if(b.op==='ack')requireValue(!f&&state(a).alarms.length&&!state(a).alarms[0].ack,'当前没有待确认的报警')
  if(a.log.length<480)push(a,b.op,word(b.desc,130))
 }else throw Error('未知请求')
 a.updated=Date.now()
}
const clamp=v=>Math.min(1,Math.max(0,Number(v)||0))


