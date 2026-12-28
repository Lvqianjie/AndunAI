import {useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {LoadingManager} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import decoder from '../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js?url'
import wrapper from '../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'
import wasm from '../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'
export default function AssetViewer({asset}:{asset:string}){
 const canvas=useRef<HTMLCanvasElement>(null),[error,setError]=useState('')
 useEffect(()=>{
  const target=canvas.current
  if(!target)return
  let alive=true
  let controls:OrbitControls|undefined
  let renderer:T.WebGLRenderer|undefined
  let model:T.Group|undefined
  const manager=new LoadingManager()
  manager.setURLModifier(url=>url.endsWith('/draco_decoder.js')?decoder:url.endsWith('/draco_wasm_wrapper.js')?wrapper:url.endsWith('/draco_decoder.wasm')?wasm:url)
  const draco=new DRACOLoader(manager)
  draco.setDecoderPath('/codec/')
  const loader=new GLTFLoader(manager)
  loader.setDRACOLoader(draco)
  void loader.loadAsync('./packed/'+asset+'.glb').then(gltf=>{
   model=gltf.scene
   if(!alive)return
   const scene=new T.Scene();scene.background=new T.Color('#c7dce6');scene.add(model)
   const camera=new T.PerspectiveCamera(46,1,.1,110)
   const person=asset==='inspector',desk=asset==='control'
   const targetPoint=person?new T.Box3().setFromObject(model).getCenter(new T.Vector3()):desk?new T.Vector3(0,1.72,-2.1):new T.Vector3(0,2,-3)
   if(person)camera.position.copy(targetPoint).add(new T.Vector3(-1.25,.32,-2.65))
   else if(desk)camera.position.set(.14,1.82,3.38)
   else camera.position.set(38,30,39)
   camera.lookAt(targetPoint)
   scene.add(new T.HemisphereLight(0xeaf4fc,0x677783,2.2))
   const sun=new T.DirectionalLight(0xfff3df,3.1);sun.position.set(-28,47,31);scene.add(sun)
   renderer=new T.WebGLRenderer({canvas:target,antialias:true,alpha:false,powerPreference:'high-performance'})
   renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.35))
   controls=new OrbitControls(camera,target);controls.target.copy(targetPoint);controls.enableDamping=false;controls.minDistance=person?.45:desk?1:8;controls.maxDistance=person?6:desk?6.4:86;controls.maxPolarAngle=Math.PI*.485;controls.update()
   const paint=()=>renderer?.render(scene,camera)
   controls.addEventListener('change',paint)
   const resize=new ResizeObserver(()=>{
    const box=target.getBoundingClientRect()
    if(!box.width||!box.height)return
    renderer?.setSize(box.width,box.height,false);camera.aspect=box.width/box.height;camera.updateProjectionMatrix();paint()
   })
   resize.observe(target)
   target.dataset.asset=asset;target.dataset.loaded='true'
   target.dataset.meshes=String(gltf.scene.children.length)
   ;(target as HTMLCanvasElement&{dispose?:()=>void}).dispose=()=>resize.disconnect()
   paint()
  }).catch(e=>{if(alive)setError('原始模型载入失败。'+String(e).slice(0,160))})
  return()=>{
   alive=false;controls?.dispose();(target as HTMLCanvasElement&{dispose?:()=>void}).dispose?.();draco.dispose();renderer?.dispose();renderer?.forceContextLoss()
   const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>()
   model?.traverse(o=>{
    const mesh=o as T.Mesh
    if(mesh.geometry)geometries.add(mesh.geometry)
    for(const mat of Array.isArray(mesh.material)?mesh.material:mesh.material?[mesh.material]:[]){
     materials.add(mat)
     for(const v of Object.values(mat))if(v instanceof T.Texture)textures.add(v)
    }
   })
   for(const value of geometries)value.dispose()
   for(const value of materials)value.dispose()
   for(const value of textures)value.dispose()
  }
 },[asset])
 return <div className="assetViewCanvas">{error?<p className="error">{error}</p>:<canvas ref={canvas} aria-label={({plant:'乙醇外输泵区',control:'中控室',inspector:'安全员'})[asset]+' V1.1 原始三维模型'}/>}<span>拖动旋转　滚轮缩放　右键平移</span></div>
}
