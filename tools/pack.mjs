import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {draco,instance} from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import * as K from 'ktx-parse'
import {zstdCompress} from 'node:zlib'
import {promisify} from 'node:util'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dest='apps/web/public/packed/'
await mkdir(dest,{recursive:true})
const hash=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex')
const source=JSON.parse(await readFile('apps/web/public/asset-integrity.json','utf8'))
const [encoder,decoder]=await Promise.all([draco3d.createEncoderModule(),draco3d.createDecoderModule()])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.encoder':encoder,'draco3d.decoder':decoder})
const assets=[]
for(const [i,entry] of source.assets.entries()){
 const bytes=await readFile('apps/web/public'+entry.path)
 assert.equal(hash(bytes),entry.sha256)
 const raw=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
 const bump=raw.materials.flatMap((m,index)=>m.extensions?.EXT_materials_bump?[{index,extension:m.extensions.EXT_materials_bump}]:[])
 const doc=await io.readBinary(new Uint8Array(bytes))
 const root=doc.getRoot()
 const originalNodes=root.listNodes().length
 const faces=root.listMeshes().flatMap(m=>m.listPrimitives())
 let normals=0
 for(const p of faces){
 const normal=p.getAttribute('NORMAL')
 if(!normal)continue
 const v=normal.getArray()
 for(let j=0;j<v.length;j+=3){
 const length=Math.hypot(v[j],v[j+1],v[j+2])
 assert(Number.isFinite(length))
 if(length<1e-7)continue
 if(Math.abs(length-1)>.001){for(let k=0;k<3;k++)v[j+k]/=length;normals++}
 }
 }
 await doc.transform(instance({min:4}),draco({quantizePosition:16,quantizeNormal:12,quantizeTexcoord:14}))
 let data=await io.writeBinary(doc)
 if(bump.length){
 const b=Buffer.from(data),offset=20+b.readUInt32LE(12),json=JSON.parse(b.subarray(20,offset).toString())
 for(const {index,extension} of bump){
 const material=json.materials[index],source=raw.materials[index]
 assert.equal(extension.bumpTexture.index,source.pbrMetallicRoughness.baseColorTexture.index)
 extension.bumpTexture.index=material.pbrMetallicRoughness.baseColorTexture.index
 material.extensions={...material.extensions,EXT_materials_bump:extension}
 }
 json.extensionsUsed=[...new Set([...json.extensionsUsed,'EXT_materials_bump'])]
 const payload=Buffer.from(JSON.stringify(json)),padding=Buffer.alloc((4-payload.length%4)%4,32)
 const packed=Buffer.concat([b.subarray(0,20),payload,padding,b.subarray(offset)])
 packed.writeUInt32LE(packed.length,8);packed.writeUInt32LE(payload.length+padding.length,12)
 data=new Uint8Array(packed)
 }
 const after=(await io.readBinary(data)).getRoot()
 assert.equal(after.listMaterials().length,root.listMaterials().length)
 assert(after.listExtensionsRequired().some(e=>e.extensionName==='KHR_draco_mesh_compression'))
 const file=['plant','control','inspector'][i]+'.glb'
 await writeFile(dest+file,data)
 assets.push({file,source:entry.sha256,sha256:hash(data),size:data.length,source_nodes:originalNodes,nodes:after.listNodes().length,meshes:after.listMeshes().length,materials:after.listMaterials().length,normalized:normals,preserved_bump_maps:bump.length})
}
async function texture(type){
 const w=512,pixels=new Uint8ClampedArray(w*w*4)
 let seed=128
 const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let y=0;y<w;y++){
 const band=(rng()-.5)*8
 for(let x=0;x<w;x++){
 const edge=Math.min(x,y,w-x-1,w-y-1)
 const v=type==='steel'?232+band+(rng()-.5)*9:edge<2?136:edge===2?230:189+rng()*29+2*Math.sin(.046*x+.034*y)+2*Math.sin(.018*y-.012*x)+(rng()>.974?-28:0)
 pixels.set([v,v,v,255],4*(y*w+x))
 }
 }
 const container=K.createDefaultContainer()
 Object.assign(container,{vkFormat:K.VK_FORMAT_R8G8B8A8_SRGB,pixelWidth:w,pixelHeight:w,levelCount:1,supercompressionScheme:K.KHR_SUPERCOMPRESSION_ZSTD})
 const d=container.dataFormatDescriptor[0]
 d.colorModel=K.KHR_DF_MODEL_RGBSDA
 d.bytesPlane[0]=4
 d.samples=[0,1,2,15].map((c,i)=>({channelType:c===15?c|K.KHR_DF_SAMPLE_DATATYPE_LINEAR:c,bitOffset:i*8,bitLength:7,samplePosition:[0,0,0,0],sampleLower:0,sampleUpper:255}))
 container.levels=[{levelData:await promisify(zstdCompress)(new Uint8Array(pixels)),uncompressedByteLength:pixels.byteLength}]
 const bytes=K.write(container),file=type+'.ktx2'
 await writeFile(dest+file,bytes)
 return {file,size:bytes.length,sha256:hash(bytes),source:hash(pixels)}
}
assets.push(...await Promise.all(['steel','floor'].map(texture)))
await writeFile(dest+'inventory.json',JSON.stringify(assets,null,2)+'\n')
console.log(assets.map(x=>[x.file,x.size]))
