import {connect,constants,type ClientHttp2Session} from 'node:http2'
import {Readable} from 'node:stream'
let active:ClientHttp2Session|undefined
function session(origin:string){
 if(active&&!active.closed&&!active.destroyed)return active
 const client=connect(origin)
 active=client
 const retire=()=>{if(client===active)active=undefined}
 client.once('goaway',()=>{retire();client.close()})
 client.once('error',retire)
 client.once('close',retire)
 client.setTimeout(30000,()=>client.close())
 client.unref()
 return client
}
export function shutdownTransport(){active?.close();active=undefined}
export async function postModel(url:string,key:string,json:string,ms:number){
 const uri=new URL(url)
 const signal=AbortSignal.timeout(ms)
 const headers={authorization:'Bearer '+key,'content-type':'application/json'}
 if(uri.origin!=='https://api.deepseek.com')return fetch(url,{method:'POST',redirect:'error',headers,body:json,signal})
 return new Promise<Response>((resolve,reject)=>{
 const client=session(uri.origin)
 const stream=client.request({':method':'POST',':path':uri.pathname+uri.search,...headers,'content-length':String(Buffer.byteLength(json))},{signal})
 stream.once('error',e=>reject(signal.aborted?signal.reason:e))
 stream.once('response',info=>{
 const status=Number(info[constants.HTTP2_HEADER_STATUS])
 const request=String(info['x-request-id']??'')
 if(status===204||status===205||status===304){stream.close();resolve(new Response(null,{status}));return}
 resolve(new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>,{status,headers:{'x-request-id':request}}))
 })
 stream.end(json)
 })
}
