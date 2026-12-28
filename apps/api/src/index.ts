import {app} from './server'
import {deliver} from './core'
import {rows} from '../../../packages/runtime/src/db'
import {redis} from '../../../packages/runtime/src/queue'
const recover=async()=>{for(const item of await rows('select * from delivery order by created_at'))await deliver(item)}
redis.on('ready',()=>recover().catch(()=>console.error('QUEUE_RECOVERY_FAILED')))
if(redis.status==='ready')await recover()
await app.listen({port:Number(process.env.API_PORT||4100),host:'127.0.0.1'})
