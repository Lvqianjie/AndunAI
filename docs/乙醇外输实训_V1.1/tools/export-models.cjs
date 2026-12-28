const path=require('node:path'),fs=require('node:fs')
const local=path.join(process.env.USERPROFILE||process.env.HOME||'','.cache','codex-runtimes','codex-primary-runtime','dependencies','node','node_modules','playwright')
const {chromium}=require(fs.existsSync(local)?local:'playwright')
// 使用同一份泵区、席位和人物构件生成跨软件可读的标准 GLB，不要求接收端支持实例扩展。
;(async()=>{
 const out=path.resolve(__dirname,'../模型')
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:800}})
  page.on('pageerror',err=>console.error(err))
  page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text())})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||8212))
  await page.waitForSelector('#boot',{state:'detached'})
  const {state}=await import('../engine.mjs')
  const sceneState=state({step:0,role:'desk',code:'A',answers:[],log:[]})
  const binary=await page.evaluate(async sceneState=>{
   const [{GLTFExporter},{GLTFLoader},T,{palette,environment},{workshop},{room},{inspector},{Video},{sample}]=await Promise.all([
    import('three/addons/exporters/GLTFExporter.js'),import('three/addons/loaders/GLTFLoader.js'),import('three'),
    import('/src/parts.js'),import('/src/site.js'),import('/src/room.js'),import('/src/inspector.js'),import('/src/video.js'),import('/src/signals.js')])
   const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
   r.setSize(1090,438)
   const m=palette(),env=environment(r)
   const hall=workshop(m,env)
   hall.set('A',sceneState)
   const row=sample(sceneState,0)
   hall.meters.update(row,0)
   const surface=Object.assign(document.createElement('canvas'),{width:1650,height:666})
   const wall=new T.CanvasTexture(surface);wall.colorSpace=T.SRGBColorSpace
   const video=new Video({factory:hall,state:sceneState,cctvTexture:wall,r})
   for(const i of [1,2,7])video.grab(i,row)
   video.drawWall(row)
   const station=room(m,env,wall)
   station.update(sceneState,row)
   const avatar=inspector(new T.Scene(),m)
   avatar.animate(0,0,1,0,0)
   function normalize(obj){
    for(const original of [...obj.children]){
     if(original.isLight||original.userData.sky||original.material===m.ao||!original.visible){obj.remove(original);continue}
     if(original.isInstancedMesh){
      const mat=new T.Matrix4()
      for(let n=0;n<original.count;n++){
       const o=new T.Mesh(original.geometry,original.material)
       original.getMatrixAt(n,mat)
       o.name=original.userData.labels[n]||original.name
       o.applyMatrix4(mat)
       obj.add(o)
      }
      obj.remove(original)
     }else normalize(original)
    }
   }
   const results=[]
   for(const target of [hall.scene,station.scene,avatar.root]){
    normalize(target)
    target.updateMatrixWorld(true)
    const data=await new GLTFExporter().parseAsync(target,{binary:true,maxTextureSize:2048})
    const copy=await new GLTFLoader().parseAsync(data,'')
    let count=0
    copy.scene.traverse(m=>{if(m.isMesh)count++})
    if(!count)throw Error('GLB 回读为空')
    const encoded=await new Promise(done=>{
     const f=new FileReader()
     f.onload=()=>done(f.result.split(',')[1])
     f.readAsDataURL(new Blob([data]))
    })
    results.push({encoded,count,bytes:data.byteLength})
   }
   r.dispose()
   return results
  },sceneState)
  for(const [i,model] of binary.entries()){
   const name=['01_乙醇外输泵区_A.glb','02_中控室.glb','03_安全员.glb'][i]
   const data=Buffer.from(model.encoded,'base64')
   if(data.length!==model.bytes||data.toString('ascii',0,4)!=='glTF')throw Error('文件校验失败')
   fs.writeFileSync(path.join(out,name),data)
   console.log(name,model.count,'meshes',data.length,'bytes')
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

