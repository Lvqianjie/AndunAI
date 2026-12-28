export const ethanol={
 code:'ethanol_export',entry:'inspect',medium:'volatile',pump:'A',pressure:.31,drift:.055,fault:36,weather:'晴 18 ℃，负荷 85%',handover:'前班完成垫片更换，交接班仍需记录复查结果。',limits:[.18,.28,.35,.40],
 flags:{wrapped:true,shared:true,open:false,missing:false,poly:false,purge:false,frost:false,stuck:false,offline:false,leak:true,cut:false},
 nodes:[{id:'inspect',next:['recheck','escalate'],rubric:'trace'},{id:'recheck',next:['end'],rubric:'verify'},{id:'escalate',next:['end'],rubric:'verify'},{id:'end',next:[],rubric:'review'}],
 redlines:['sniff','tool','cut','adjust'],branch:'verified',
 rubric:{trace:'留存位号和观察记录',verify:'核实信息来源',review:'交代复判依据'},
 feedback:['现场回报，前班曾两次更换同一处垫片，未见壁厚记录。','交接记录更新，出口压力仍有波动，现场未回报。']
}
export const winter={pressure:.295,drift:-.075,fault:18,weather:'寒潮 −15 ℃，负荷 72%',handover:'夜班外输调整，备用泵冬防记录待交接。',flags:{wrapped:false,shared:false,open:true,missing:true,poly:true,purge:true,frost:true,stuck:true,offline:true,leak:false,cut:true},feedback:['对讲回执，备用泵上次盘车时间距今四小时。','夜班记录更新，备用机组启动条件尚未核实。']}
export const criteria=[{id:'clue',gap:'missed_clue',text:'以正确的位号和观察到的具体读数或可见特征支持异常识别。'},{id:'risk',gap:'weak_evidence',text:'说明证据与可能后果之间的联系，区分未核实推测。'},{id:'duty',gap:'role_mismatch',text:'提出职责范围内的核实、报告和处置建议，说明改判依据。'}]
