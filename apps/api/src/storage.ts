import {S3Client,PutObjectCommand,GetObjectCommand,HeadBucketCommand,CreateBucketCommand} from '@aws-sdk/client-s3'
import {getSignedUrl} from '@aws-sdk/s3-request-presigner'
import {readFile} from 'node:fs/promises'
import {env,path} from '../../../packages/runtime/src/env'
import {attempt,reject,id} from './core'
import {digest} from '../../../packages/skills-registry/src/index'
const client=new S3Client({endpoint:env.S3_ENDPOINT,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:env.S3_ACCESS_KEY,secretAccessKey:env.S3_SECRET_KEY},requestChecksumCalculation:'WHEN_REQUIRED'})
const Bucket=env.S3_BUCKET
export const mediaTicket=(key:string)=>process.env.ANDUN_QUEUE_PREFIX+':media:'+key
async function publicUrl(signed:string,method:'PUT'|'GET',ttl:number){
 if(process.env.ANDUN_PUBLIC!=='1')return signed
 const {redis}=await import('../../../packages/runtime/src/queue')
 const key=id()
 await redis.set(mediaTicket(key),JSON.stringify({signed,method}),'EX',ttl)
 return './media/'+key
}
export async function presign(req:any){
 const a=await attempt(req)
 if(a.status!=='in_progress')reject()
 const Key='evidence/'+a.id+'/'+id()+'.jpg'
 try{await client.send(new HeadBucketCommand({Bucket}))}catch(e:any){if(e.$metadata?.httpStatusCode!==404)throw e;await client.send(new CreateBucketCommand({Bucket}))}
 return {object_key:Key,url:await publicUrl(await getSignedUrl(client,new PutObjectCommand({Bucket,Key,ContentType:'image/jpeg'}),{expiresIn:180}),'PUT',180)}
}
export const picture=async(Key:string)=>publicUrl(await getSignedUrl(client,new GetObjectCommand({Bucket,Key}),{expiresIn:300}),'GET',300)
export async function images(req:any){
 const a=await attempt(req)
 if(a.status==='in_progress'||req.claims.role==='student'&&a.mode!=='train')reject()
 const dir='packages/skills-registry/kb/',manifest=JSON.parse(await readFile(path(dir,'manifest.json'),'utf8'))
 const read=async(file:string)=>{
 const name=dir+'visual-examples/'+file
 const registered=manifest.files.find(f=>f.path===name)
 if(!registered)reject()
 const data=await readFile(path(name))
 if(digest(data)!==registered.sha256)throw Error('KB_INTEGRITY_ERROR')
 return data
 }
 const groups=await Promise.all(['images','course','rendered'].map(async group=>{
 const info=JSON.parse((await read(group+'/annotation.json')).toString('utf8'))
 return info.samples.map((sample:any)=>({group,sample}))
 }))
 const entries=groups.flat()
 const withImage=async({group,sample}:any)=>({...sample,src:'data:image/'+(sample.image.endsWith('.png')?'png':'jpeg')+';base64,'+(await read(group+'/'+sample.image)).toString('base64')})
 const {view,sample}=req.query??{}
 if(view==='index')return entries.map(({sample})=>sample)
 if(view==='image'){
 if(typeof sample!=='string'||!/^(?:0|[1-9][0-9]{0,2})$/.test(sample)||!entries[Number(sample)])return reject(400,'VALIDATION_ERROR','对照图序号无效')
 return withImage(entries[Number(sample)])
 }
 if(process.env.ANDUN_PUBLIC==='1')return entries.map(({sample})=>sample)
 return Promise.all(entries.map(withImage))
}
