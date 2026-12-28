// 分支按考题推进，仪表按秒采样。相同时刻、同一题面由同一函数产生，不预演下一分支。
export const instruments={
 'PT-101':['pressure','MPa(g)','外输总管压力'], 'FT-101':['flow','m³/h','外输流量'],
 'LT-101':['level','%','T-101 液位'], 'LT-102':['reserve','%','T-102 液位'],
 'PI-101A':['pa','MPa(g)','A 泵出口表压'],'PI-101B':['pb','MPa(g)','B 泵出口表压'],
 'GD-101':['g1','%LEL','泵区气体检测'],'GD-102':['g2','%LEL','管廊气体检测']
}
export const fmt=(r,k)=>r?.[k]==null?'失效':r[k].toFixed(({pressure:3,pa:3,pb:3,level:2,reserve:2,flow:2})[k]||0)
export function sample(state={},tick=Math.floor(Date.now()/1000),past=false){
 const src=state.local||state.rows||[]
 const r={time:'08:43',pressure:.31,level:62.10,reserve:47.6,flow:18.1,g1:0,g2:0,...(past?src[0]:src.at(-1))}
 const t=past?0:tick%86400
 // 微小的工况波动只叠加在当前压力、流量，不改变气体报警、失效或题目时间。
 r.pressure=+(r.pressure+.0026*Math.sin(.67*t)+.0009*Math.sin(1.71*t)).toFixed(3)
 r.flow=+(r.flow+.041*Math.sin(.67*t)+.016*Math.sin(.29*t)).toFixed(2)
 r.pump=state.activePump||'A'
 r.pa=r.pump==='A'?r.pressure:.048
 r.pb=r.pump==='B'?r.pressure:.048
 r.tick=past?0:tick
 r.clock=past?'历史截面':new Date(tick*1000).toLocaleTimeString('zh-CN',{hour12:false})
 return r
}
export const channels=[
 ['泵排全景',[.15,7.84,19.97],[.3,1.42,2.25],25],
 ['储罐全景',[11.86,16.2,20.65],[0,5.98,-14.7],29],
 ['A 泵近景',[-1.23,6.72,19.75],[-2.28,1.38,2.13],14],
 ['B 泵近景',[6.55,6.83,19.88],[4.18,1.38,2.13],14],
 ['西侧消防柜',[-16.55,6.55,20.52],[-8.11,1.11,2.89],16],
 ['越堤通道',[-16.53,7.15,4.4],[-13.9,1.48,-5.26],43],
 ['东侧管廊',[16.83,11.32,20.32],[16.45,4,1.72],35],
 ['罐顶平台',[-.2,19.7,-26.4],[0,10.8,-18.3],58]
].map(([name,eye,look,fov],i)=>({id:i+1,name,eye,look,fov}))
