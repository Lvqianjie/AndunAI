import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
import {env} from './env'
export type Claims={sub:string,role:'student'|'teacher'|'admin',class_ids:string[],iat:number,exp:number}
const b64=(v:string|Buffer)=>Buffer.from(v).toString('base64url')
export const sign=(claims:Omit<Claims,'iat'|'exp'>,ttl=86400)=>{
 const now=Math.floor(Date.now()/1000),body={...claims,iat:now,exp:now+ttl}
 const h=b64(JSON.stringify({alg:'HS256',typ:'JWT'})),p=b64(JSON.stringify(body))
 return h+'.'+p+'.'+b64(createHmac('sha256',env.JWT_SECRET).update(h+'.'+p).digest())
}
export const verify=(token:string):Claims=>{
 const [h,p,s,extra]=token.split('.')
 if(extra!==undefined||!s||s.length!==43||!/^[a-zA-Z0-9_-]+$/.test(s))throw Error('UNAUTHORIZED')
 if(!h||!p||!s||!timingSafeEqual(Buffer.from(b64(createHmac('sha256',env.JWT_SECRET).update(h+'.'+p).digest())),Buffer.from(s)))throw Error('UNAUTHORIZED')
 const body=JSON.parse(Buffer.from(p,'base64url').toString()) as Claims
 if(body.exp<Date.now()/1000)throw Error('UNAUTHORIZED')
 return body
}
export const requestId=()=> 'req_'+randomUUID().replaceAll('-','')
