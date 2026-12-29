import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../apps/web/',import.meta.url))
 export default {root,plugins:[{name:'role-paths',configurePreviewServer(server){server.middlewares.use((req,res,next)=>{const role=req.url?.match(/^\/(student|teacher|admin)\//)?.[1];if(role)req.url='/'+role+'.html';next()})}}],preview:{host:'127.0.0.1',port:0,strictPort:true,proxy:{'/api':{target:'http://127.0.0.1:'+(process.env.API_PORT||4100),timeout:0}}}}
