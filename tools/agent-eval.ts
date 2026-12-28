import {randomUUID} from 'node:crypto'
process.env.ANDUN_QUEUE_PREFIX='grade_eval_'+randomUUID()
const {workers,close}=await import('../apps/ai-worker/src/index')
const {queues}=await import('../packages/runtime/src/queue')
const {pool}=await import('../packages/runtime/src/db')
try{
 await Promise.all(workers.map(w=>w.waitUntilReady()))
 await import('../packages/eval-suite/eval')
}finally{
 try{
 await Promise.all(workers.map(w=>w.close()))
 await Promise.all(Object.values(queues).map(q=>q.obliterate({force:false})))
 await pool.query('refresh materialized view concurrently mv_class_task_stats')
 }finally{await close()}
}
