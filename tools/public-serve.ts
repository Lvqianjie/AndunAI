import {readFile} from 'node:fs/promises'
const profile=JSON.parse(await readFile(process.env.ANDUN_PUBLIC_PROFILE||'.run/public/runtime.json','utf8'))
Object.assign(process.env,profile)
const {serve}=await import('../apps/api/src/public')
const {workers}=await import('../apps/ai-worker/src/index')
await Promise.all(workers.map(w=>w.waitUntilReady()))
console.log('Public workers ready')
const server=await serve()
const stop=()=>{server.close();server.closeAllConnections()}
process.once('SIGTERM',stop)
process.once('SIGINT',stop)
