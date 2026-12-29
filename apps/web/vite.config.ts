import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const web=fileURLToPath(new URL('.',import.meta.url))
const proxy={'/api':{target:'http://127.0.0.1:'+(process.env.API_PORT||4100),timeout:0}}
function route(req:any,res:any,next:any){
 const p=req.url?.split('?')[0]
 const role=p?.match(/^\/(admin|teacher|student)\//)?.[1]
 if(role||p==='/login')req.url='/'+(role??'student')+'.html'
 next()
}
export default defineConfig(({command})=>({root:web,base:command==='build'?'./':'/',plugins:[react(),{name:'andun-paths',configureServer:s=>{s.middlewares.use(route)},configurePreviewServer:s=>{s.middlewares.use(route)}}],define:{__ANDUN_DEV__:JSON.stringify(command==='serve')},resolve:{alias:{'@andun/shared-schema':resolve(web,'../../packages/shared-schema/src/index.ts'),'@andun/ui-kit':resolve(web,'../../packages/ui-kit/src/index.tsx')}},server:{host:'127.0.0.1',port:5188,proxy},preview:{host:'127.0.0.1',port:4188,proxy},build:{manifest:true,outDir:'dist',emptyOutDir:true,rollupOptions:{output:{manualChunks(id){if(id.includes('shared-schema/src/')||id.includes('/zod/'))return 'schema'}},input:Object.fromEntries(['index','student','teacher','admin'].map(name=>[name,resolve(web,name+'.html')]))}}}))
