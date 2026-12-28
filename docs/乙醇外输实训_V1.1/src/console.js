import {fmt,channels} from './signals.js'
const valve=(x,y,color,closed=false)=>`<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="2.3"><path d="M-12 -9L12 9V-9L-12 9Z" fill="${closed?color:'#0c2835'}"/><path d="M0 0V-17H-6H6"/></g>`
export function diagram(r,s){
 const on='#57e5ba',off='#7093a6'
 const line=(d,active)=>`<path d="${d}" stroke="${active?on:off}" stroke-width="4" fill="none"/>`+(active?`<path d="${d}" stroke="#bfffed" stroke-dasharray="7 27" class="flux" stroke-width="4" fill="none"/>`:'')
 const tanks=['level','reserve'].map((k,i)=>{
  const y=86+163*i,L=r[k],color=i?off:on
  return `<g transform="translate(0,${y})">
    <path d="M48 -45Q119 -79 190 -45V52Q119 74 48 52Z" fill="url(#tin)" stroke="#a0bcc7" stroke-width="2"/>
    <path d="M50 ${52-L}h138V51Q119 71 50 51Z" fill="${i?'#486477':'#117e78'}"/>
    <path d="M50 ${52-L}h138" stroke="${color}" stroke-width="2"/>
    <g stroke="#c1dbe5">${Array.from({length:10},(_,j)=>`<path d="M50 ${j*10-43}h${j%5?5:10}"/>`).join('')}</g>
    <text x="120" y="-20" class="equip">T-10${i+1}</text>
    <text x="120" y="29" class="datum">${fmt(r,k)} %</text>
    <text x="269" y="-26" fill="${color}">${i?'隔离备用':'在用'}</text>
    ${line('M191 18H342',!i)}${valve(265,18,color,i)}
    <path d="M320 12L331 18L320 24Z" fill="${color}"/>
  </g>`
 }).join('')
 const pumps=['pa','pb'].map((k,i)=>{
   const active=r.pump==='AB'[i],c=active?on:off,y=104+163*i
   return `<g transform="translate(0,${y})">
    ${line('M343 0H448M493 -30H680V'+(i?'-81':'82'),active)}
    ${valve(395,0,c)}${valve(631,-30,c,!active)}
    <path d="M448 41L465 14H506L524 41Z" fill="#395665" stroke="${c}" stroke-width="2"/>
    <circle cx="485" cy="0" r="36" stroke="${c}" stroke-width="3" fill="${active?'#106553':'#1a3443'}"/>
    <path d="M472 -18L505 0L472 18Z" fill="${c}"/>
    <text class="equip" x="481" y="-53">P-101${'AB'[i]}</text>
    <text x="570" y="9" fill="${c}">${active?'运行':'备用'}</text>
    <text x="486" y="68" class="sub">PI-101${'AB'[i]}　<tspan data-read="${k}" fill="${c}">${fmt(r,k)}</tspan> MPa</text>
   </g>`
 }).join('')
 const metric=(k,name,u)=>`<button class="readbtn" data-a="cite" data-v="${k}"><span>${name} <i>＋</i></span><b data-read="${k}">${fmt(r,k)}</b><small>${u}</small></button>`
 return `<div class="flowsheet">
 <div class="process-detail">
 <div class="plabel"><b>乙醇外输流程</b><span>储运单元　/　DCS</span><i></i><span class="statekey">●　在用</span><span>●　备用</span></div>
 <div class="piping">
 <svg viewBox="0 0 1000 366" preserveAspectRatio="xMidYMid meet" role="img" aria-label="T-101 经在运外输泵向配料车间供料">
 <defs><linearGradient id="tin"><stop stop-color="#264352"/><stop offset=".46" stop-color="#4d6c7d"/><stop offset="1" stop-color="#294653"/></linearGradient></defs>
 ${tanks}
 ${line('M342 104V267',r.pump==='B')}
 ${pumps}
 ${line('M680 156H952',true)}
 <path d="M944 146L963 156L944 166Z" fill="${on}"/>
 ${[['FT',753,'flow'],['PT',875,'pressure']].map(([tag,x,k])=>`<g transform="translate(${x},156)">
 <path d="M0 -29V29" stroke="#81b2c0" stroke-width="2"/>
 <circle r="25" fill="#143f4c" stroke="#7fbdcb" stroke-width="2"/>
 <text y="6" class="equip">${tag}</text><text y="-61" class="sub">${tag}-101</text>
 <text y="-36" class="equip" data-read="${k}">${fmt(r,k)}</text>
 <text y="52" class="sub">${k==='flow'?'m³/h':'MPa(g)'}</text></g>`).join('')}
 <text x="824" y="285" class="equip">配料车间　→</text>
 </svg></div></div>
 <div class="readbank">${metric('level','LT-101','%')}${metric('flow','FT-101','m³/h')}${metric('pressure','PT-101','MPa(g)')}</div>
 <div class="gds"><div><b>气体监测</b><small>独立显示　GDS</small></div>${['g1','g2'].map((k,i)=>{
  const name='GD-10'+(i+1)
  return `<button data-a="cite" data-v="${k}" class="${r[k]==null||s.alarms.some(x=>x.tag===name)?'warned':''}">
  <span>${name}<small>${i?'管廊':'泵区'}</small></span><i style="--fill:${Math.min(100,r[k]*2.5)}%"></i>
  <strong>${fmt(r,k)}</strong><small>%LEL</small> ＋</button>`
 }).join('')}</div>
 ${r.quality?'<div class="qualitywarn">'+r.quality+'</div>':''}</div>`
}
export function videos(s,camera){
 const offline=s.offline&&camera===1
 return `<section class="watch">
 <div class="focusview">${offline?'<div class="downlink">V1　信号中断</div>':'<canvas id="livefeed" width="1152" height="648" data-channel="'+camera+'"></canvas>'}
 <div class="videocap"><span>${offline?'无有效信号':'固定机位　/　实时仿真'}</span><button class="btn bright sm" data-a="videoMark">${offline?'引用状态':'引用画面'}</button></div></div>
 <div class="camlist"><b>视频监控　/　${s.offline?7:8} 路在线</b>${channels.map(({name,id})=>`<button class="${id===camera?'picked':''}" data-a="feed" data-v="${id}"><span>V${id}</span>${name}<i class="${s.offline&&id===1?'lost':''}"></i></button>`).join('')}</div></section>`
}
