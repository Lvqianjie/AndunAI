import {Queue} from 'bullmq'
import IORedis from 'ioredis'
import {env} from './env'
export const redis=new IORedis(env.REDIS_URL,{maxRetriesPerRequest:null})
export const connection={connection:redis,...(process.env.ANDUN_QUEUE_PREFIX?{prefix:process.env.ANDUN_QUEUE_PREFIX}:{})}
export const attemptTopic=(id:string)=>(process.env.ANDUN_QUEUE_PREFIX?process.env.ANDUN_QUEUE_PREFIX+':':'')+'attempt:'+id
export const queues={coach:new Queue('coach',connection),grade:new Queue('grade',connection),vision:new Queue('vision',connection),stats:new Queue('stats',connection),audit:new Queue('audit',connection),evaluate:new Queue('evaluate',connection)}
export const enqueue=async(name:keyof typeof queues,data:Record<string,unknown>,jobId:string)=>queues[name].add(name==='grade'?'grade_attempt':name,data,{jobId,removeOnComplete:100,removeOnFail:100})
