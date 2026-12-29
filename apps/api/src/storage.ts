import {S3Client,PutObjectCommand,GetObjectCommand,HeadBucketCommand,CreateBucketCommand} from '@aws-sdk/client-s3'
import {getSignedUrl} from '@aws-sdk/s3-request-presigner'
import {readFile} from 'node:fs/promises'
import {env,path} from '../../../packages/runtime/src/env'
import {attempt,reject,id} from './core'
import {digest} from '../../../packages/skills-registry/src/index'
export const client=new S3Client({endpoint:env.S3_ENDPOINT,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:env.S3_ACCESS_KEY,secretAccessKey:env.S3_SECRET_KEY},requestChecksumCalculation:'WHEN_REQUIRED'})
export const Bucket=env.S3_BUCKET
export const mediaTicket=(key:string)=>process.env.ANDUN_QUEUE_PREFIX+':media:'+key
export async function publicUrl(signed:string,method:'PUT'|'GET',ttl:number){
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
 const entries=(await snapshot(a.kb_version_id)).assets.filter(x=>x.asset_type==='visual_example'&&x.media_url).map(x=>({image:x.title,objects:x.annotations_json,key:x.media_url!}))
 const {view,sample}=req.query??{}
 const withImage=async({key,...info}:typeof entries[number])=>({...info,src:await mediaSource(key)})
 if(view==='index')return entries.map(({key,...info})=>info)
 if(view==='image'){
 if(typeof sample!=='string'||!/^\d{1,4}$/.test(sample)||!entries[Number(sample)])return reject(400,'VALIDATION_ERROR','对照图序号无效')
 return withImage(entries[Number(sample)])
 }
 return Promise.all(entries.map(withImage))
}
import {snapshot} from '../../../packages/runtime/src/knowledge'
export async function mediaSource(key:string){
 if(!key.startsWith('seed/'))return picture(key)
 const name='packages/skills-registry/kb/visual-examples/'+key.slice(5)
 const manifest=JSON.parse(await readFile(path('packages/skills-registry/kb/manifest.json'),'utf8'))
 const registered=manifest.files.find(f=>f.path===name)
 if(!registered)reject()
 const data=await readFile(path(name))
 if(digest(data)!==registered.sha256)throw Error('KB_INTEGRITY_ERROR')
 return 'data:image/'+(name.endsWith('.png')?'png':'jpeg')+';base64,'+data.toString('base64')
}