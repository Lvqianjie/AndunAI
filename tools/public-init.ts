import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {Client} from 'pg'
import {CreateBucketCommand,S3Client} from '@aws-sdk/client-s3'
import {env,path} from '../packages/runtime/src/env'
const dir=path('.run/public')
await mkdir(dir,{recursive:true,mode:0o700})
const config=path(dir,'runtime.json')
const existing=await readFile(config,'utf8').then(()=>true,e=>{if(e.code!=='ENOENT')throw e;return false})
if(existing)throw Error('Public profile already exists')
const secret=(size=24)=>randomBytes(size).toString('base64url')
const tag=randomBytes(6).toString('hex')
const db='andun_public_'+tag,role='andun_app_'+tag,pass=secret(32),bucket='andun-public-'+tag
const url=new URL(env.DATABASE_URL)
if(!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Requires local PostgreSQL')
url.pathname='/postgres'
const admin=new Client({connectionString:url.href})
await admin.connect()
try{
 await admin.query('create database '+db)
 await admin.query('create role '+role+" login nosuperuser nocreatedb nocreaterole password '"+pass+"'")
 await admin.query('revoke connect on database '+db+' from public')
 await admin.query('grant connect on database '+db+' to '+role)
}finally{await admin.end()}
url.pathname='/'+db
const seed=spawn(process.execPath,['--import','tsx','tools/db.ts','seed'],{stdio:'inherit',windowsHide:true,env:{...process.env,DATABASE_URL:url.href,SEED_PASSWORD:secret(32)}})
await new Promise<void>((ok,fail)=>{seed.once('error',fail);seed.once('exit',code=>code===0?ok():fail(Error('Seed failed')))})
const accounts=['student','teacher','admin'].map(account=>({account,password:secret(18)}))
const owner=new Client({connectionString:url.href})
await owner.connect()
try{
 await owner.query('begin')
 for(const {account,password} of accounts){
 const result=await owner.query("update users set password_hash=crypt($1,gen_salt('bf',11)) where account=$2",[password,account])
 if(result.rowCount!==1)throw Error('Unexpected account')
 }
 await owner.query('grant usage on schema public to '+role)
 await owner.query('grant select,insert,update,delete on all tables in schema public to '+role)
 await owner.query('revoke all on migrations from '+role)
 await owner.query('grant usage,select on all sequences in schema public to '+role)
 await owner.query('alter materialized view mv_class_task_stats owner to '+role)
 await owner.query('commit')
}finally{await owner.end()}
const storage=new S3Client({endpoint:env.S3_ENDPOINT,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:env.S3_ACCESS_KEY,secretAccessKey:env.S3_SECRET_KEY}})
try{await storage.send(new CreateBucketCommand({Bucket:bucket}))}finally{storage.destroy()}
url.username=role
url.password=pass
const profile={NODE_ENV:'production',ANDUN_PUBLIC:'1',DATABASE_URL:url.href,JWT_SECRET:secret(48),S3_BUCKET:bucket,ANDUN_QUEUE_PREFIX:'andun-public-'+tag}
const save={mode:0o600,flag:'wx'}
await writeFile(path(dir,'accounts.txt'),accounts.map(x=>x.account+'\t'+x.password).join('\r\n')+'\r\n',save)
await writeFile(config,JSON.stringify(profile),save)
console.log('Isolated public profile ready. Credentials stored locally in .run/public/accounts.txt')
