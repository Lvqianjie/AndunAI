import {postModel} from './transport'
import {env} from './env'
import {z} from 'zod'
import {gaps} from '@andun/shared-schema'
import {followups,type Call} from '../../skills-registry/src/pipeline'
export function expandSelection(value:unknown,refs:string[]){
 const index=(n:number)=>z.number().int().min(0).lt(n)
 const {d:[g,r,f]}=z.object({d:z.tuple([index(gaps.options.length),z.array(index(refs.length)).max(5),index(followups.length)])}).strict().parse(value)
 return {gap_type:gaps.options[g],missing_refs:r.map(i=>refs[i]),selected_followup_id:followups[f]}
}
type Stage=Parameters<Call>[1]
export const errorCode=(e:any)=>e?.name==='TimeoutError'||e?.name==='AbortError'?'COACH_TIMEOUT':e?.code==='TOKEN_BUDGET_EXCEEDED'?e.code:e?.code==='COACH_GUARD_BLOCKED'||e?.name==='ZodError'?'COACH_GUARD_BLOCKED':typeof e?.code==='string'&&e.code.startsWith('MODEL_')?e.code:'LLM_UPSTREAM_ERROR'
export function payload(prompt:string,kind:Stage,model:string){
 const stream=kind==='B'
 if(kind==='A'&&!prompt.includes('严格格式 {"gap_type"'))prompt+='\n输出严格 JSON 对象，gap_type 只能是 missed_clue、weak_evidence、role_mismatch 之一。missing_refs 固定为空数组。selected_followup_id 只能从给出的白名单逐字选择。输出格式 {"gap_type":"missed_clue","missing_refs":[],"selected_followup_id":"describe_visible_condition"}。'
 return {model,thinking:{type:env.DEEPSEEK_THINKING},messages:[{role:'user',content:prompt}],temperature:0,max_tokens:kind==='grader'?320:kind==='A'?240:64,stream,...(stream?{stream_options:{include_usage:true}}:{response_format:{type:'json_object'}})}
}
const bad=(http?:number,request_id?:string|null,code='LLM_UPSTREAM_ERROR')=>Object.assign(Error(code),{http,request_id,code})
export async function decode(response:Response,kind:Stage){
 const request_id=response.headers.get('x-request-id')?.match(/^[a-z0-9_-]{1,100}$/i)?.[0]
 if(!response.ok||!response.body){await response.body?.cancel();throw bad(response.status,request_id)}
 let usage:any=null,content='',done=false,first:number|undefined
 const chunks:string[]=[]
 const accept=(d:any)=>{
 if(d.error||d.choices?.length>1)throw bad(undefined,request_id,'MODEL_RESPONSE_INVALID')
 if(d.usage)usage={prompt_tokens:d.usage.prompt_tokens,completion_tokens:d.usage.completion_tokens,total_tokens:d.usage.total_tokens,reasoning_tokens:d.usage.completion_tokens_details?.reasoning_tokens}
 const c=d.choices?.[0],m=c?.delta??c?.message
 if(c?.finish_reason&&c.finish_reason!=='stop')throw bad(undefined,request_id,c.finish_reason==='length'?'MODEL_OUTPUT_TRUNCATED':'MODEL_FINISH_UNEXPECTED')
 if(m?.tool_calls||m?.function_call)throw bad(undefined,request_id,'MODEL_TOOL_CALL_REJECTED')
 if(typeof m?.content==='string'&&m.content){first??=Date.now();content+=m.content;if(kind==='B')chunks.push(m.content)}
 if(content.length>12000)throw bad()
 }
 if(kind==='B'){
 let tail=''
 const line=(s:string)=>{
 if(!s.startsWith('data:'))return
 const data=s.slice(5).trim()
 if(data==='[DONE]'){done=true;return}
 if(data){try{accept(JSON.parse(data))}catch(error){if(error instanceof SyntaxError)throw bad(undefined,request_id,'MODEL_INVALID_STREAM_JSON');throw error}}
 }
 const decoder=new TextDecoder()
 for await(const bytes of response.body as any){
 const lines=(tail+decoder.decode(bytes,{stream:true})).split(/\r?\n/)
 tail=lines.pop()!
 for(const s of lines)line(s)
 if(done)break
 }
 if(!done)line(tail+decoder.decode())
 if(!done)throw bad(undefined,request_id,'MODEL_STREAM_INCOMPLETE')
 }else{let data:any;try{data=await response.json()}catch(e){if(!(e instanceof SyntaxError))throw e;throw bad(response.status,request_id,'MODEL_INVALID_JSON')};accept(data)}
 if(!content.trim())throw bad(response.status,request_id,'MODEL_EMPTY_OUTPUT')
 let value:any=content.trim()
 if(kind!=='B')try{value=JSON.parse(content)}catch{throw bad(response.status,request_id,'MODEL_INVALID_JSON')}
 return {value,usage,first,request_id,chunks}
}
export type Log=Parameters<Call>[3]&{status:'ok'|'blocked'|'timeout'|'error',model:string,latency_ms:number,ttft_ms?:number,usage?:any,error_code?:string,error_detail?:string,http?:number,request_id?:string,result?:any}
export function modelCall(record:(log:Log)=>Promise<void>,options:{reserve?:(bytes:number)=>Promise<(usage?:number)=>Promise<void>>,model?:string,coach_ms?:number,grader_ms?:number,validatedChunks?:(chunks:string[])=>void}={}):Call{
 return async(prompt,kind,timeout,trace,validate)=>{
 const model=options.model||env.DEEPSEEK_MODEL
 const started=Date.now()
 let settle:((n?:number)=>Promise<void>)|undefined
 const log:Log={...trace,model,latency_ms:0,status:'error'}
 try{
 if(!env.DEEPSEEK_API_KEY)throw bad()
 const ms=Math.min(timeout,kind==='A'?2500:Infinity,kind==='grader'?options.grader_ms??env.GRADER_TIMEOUT_MS:options.coach_ms??env.COACH_TIMEOUT_MS)
 const body=payload(prompt,kind,model)
 settle=await options.reserve?.(Buffer.byteLength(body.messages[0].content)+body.max_tokens+64)
 const resp=await postModel(env.DEEPSEEK_BASE_URL.replace(/\/+$/,'')+'/chat/completions',env.DEEPSEEK_API_KEY,JSON.stringify(body),ms)
 log.http=resp.status;log.request_id=resp.headers.get('x-request-id')?.match(/^[a-z0-9_-]{1,100}$/i)?.[0]
 const result=await decode(resp,kind)
 log.http=resp.status;log.request_id=result.request_id;log.usage=result.usage;log.ttft_ms=result.first&&result.first-started
 const canonical=result.value
 log.result=validate(canonical)
 if(kind==='B')options.validatedChunks?.(result.chunks)
 log.status='ok'
 return canonical
 }catch(e:any){
 const code=errorCode(e)
 log.status=code==='COACH_TIMEOUT'?'timeout':code==='COACH_GUARD_BLOCKED'||log.http===200?'blocked':'error'
 log.error_code=kind==='grader'?(log.status==='blocked'?'GRADER_INVALID_OUTPUT':log.status==='timeout'?'GRADER_TIMEOUT':code):code
 log.error_detail=e?.reason??(e?.name==='ZodError'?'schema_invalid':e?.code?.startsWith?.('MODEL_')?e.code:undefined)
 log.http??=e.http;log.request_id??=e.request_id
 throw e
 }finally{await settle?.(log.usage?.total_tokens);log.latency_ms=Date.now()-started;await record(log)}
 }
}
