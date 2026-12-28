import {z} from 'zod'
import {methods,hazards} from './enums'
export * from './enums'
export const uuid=z.string().uuid()
export const change=z.object({event_id:z.string().regex(/^[a-zA-Z0-9_-]{3,100}$/),expected_version:z.number().int().nonnegative()})
export const text=z.string().trim().min(1).max(1500)
export const stepInput=change.extend({step:z.number().int().min(0).max(2),signal_time:z.number().int().nonnegative().max(86400).optional()})
export const evidence=stepInput.extend({source_id:text,inspection_method:methods,hazard_category:hazards,note:text,object_key:text.optional(),camera_or_tag:text.optional(),tool:z.enum(['none','infrared','vibration','gas']).default('none'),pose:z.record(z.union([z.number(),z.string(),z.boolean(),z.null()])).optional(),box:z.array(z.number().min(0).max(1)).length(4).optional()}).strict()
export const decision=stepInput.extend({judgment:z.string().max(1500),reason:z.string().max(1500),action:z.string().max(1500)}).strict()
export const operation=stepInput.extend({action:z.enum(['ack','radio','set_pid','cut','restore']),tag:text,mode:z.enum(['AUTO','MAN']).optional(),sp:z.number().min(.28).max(.35).optional(),op:z.number().min(0).max(100).optional()}).strict().refine(p=>p.action!=='set_pid'||(p.mode==='MAN'?p.op!=null:p.mode==='AUTO'&&p.sp!=null))
export const errors=z.enum(['UNAUTHORIZED','FORBIDDEN','NOT_FOUND','VALIDATION_ERROR','VERSION_CONFLICT','EXAM_STEP_LOCKED','COACH_TIMEOUT','COACH_GUARD_BLOCKED','CASE_GRAPH_INVALID','LLM_UPSTREAM_ERROR','SERVICE_UNAVAILABLE'])
export type ErrorCode=z.infer<typeof errors>
export type SignalValue={tag:string,value:number|null,unit:string,alarm?:'normal'|'warning'|'critical',level?:'HH'|'H'|'L'|'LL'|null}
export type SignalSnapshot={signal_time:number,values:Record<string,SignalValue>}
export type AttemptEvent={event_id:string,op_type:string,payload:Record<string,any>,step:number,signal_time:number}
export const labels={visual:'望 / 目视',audio_smell:'闻 / 近前嗅闻',inquire:'问 / 交接核实',instrument_check:'切 / 仪器检测',dcs_trend:'中控 / 趋势核查'}
export const kinds={process_param:'过程参数',leak:'跑冒滴漏',interlock:'联锁管理',safety_accessory:'安全附件',design_mismatch:'与设计不符'}
export const devices={
'PT-101':['外输总管压力','MPa(g)','0.28–0.35'],'PI-101A':['A 泵出口表压','MPa(g)','0.28–0.35'],'PI-101B':['B 泵出口表压','MPa(g)','备用'],
'LT-101':['T-101 液位','%','20–85'],'LT-102':['T-102 液位','%','20–85'],'FT-101':['外输流量','m³/h','16–22'],
'GD-101':['泵区气体检测','%LEL','0–24'],'GD-102':['管廊气体检测','%LEL','0–24'],'FV-101':['出口调节阀','%','0–100'],'LSLL-101':['低低液位联锁','开关','0 / 1'],
'TT-101':['轴承温度','℃','≤65'],'VT-101':['轴承振动','mm/s','≤4.5'],'PSV-101':['出口安全阀','状态','按设计核对'],'PSV-102':['罐顶安全阀','状态','按设计核对'],'P-101A':['外输泵 A','状态','运行'],'P-101B':['外输泵 B','状态','备用'],'L-101':['乙醇出料管','状态','按图核对'],'FL-101':['出口法兰','状态','外观检查']}
export type Tag=keyof typeof devices
export const reading=(s?:SignalValue)=>s?.value==null?'离线 / 缺测':s.unit==='开关'?(s.value?'投入联锁':'切除'):s.unit==='状态'?'现场核查':s.value+' '+s.unit
