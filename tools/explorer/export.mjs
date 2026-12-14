import { bind, rig } from './rig.mjs'
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { parts, random, tau, sin, cos, clamp } from './mesh.mjs'

// Encode generated tile maps directly, keeping the asset build dependency-free.
function uint(n){
  const b=Buffer.alloc(4)
  b.writeUInt32BE(n>>>0)
  return b
}
function chunk(type,b){
  const data=Buffer.concat([Buffer.from(type),b])
  let crc=-1
  for(const byte of data){
    crc^=byte
    for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return Buffer.concat([uint(b.length),data,uint(~crc)])
}
function tile(name,normal){
  const size=256
  const raw=Buffer.alloc(size*(1+size*3))
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const s=x*tau/size,t=y*tau/size
    let a,b,l
    const grain=random()-.5
    if(name==='hair'){
      const u=s+.025*sin(3*t+sin(5*s))
      a=.072*sin(u*52)+.07*sin(u*81)+.12*grain
      b=.04*grain
      l=.79+.055*cos(u*52)+.042*cos(u*81)+.045*grain
    }else if(name==='leather'){
      a=.42*grain
      b=.39*(random()-.5)
      l=.82+.18*grain+.033*sin(s*13+sin(7*t))+.034*cos(t*4+cos(s*4))
    }else{
      a=.29*sin(48*s)*cos(24*t)+.1*grain
      b=.25*sin(48*t)*cos(24*s)+.1*grain
      l=.88+.071*cos(s*48)*cos(t*48)+.075*grain
    }
    const i=y*(1+size*3)+1+x*3
    if(normal)raw.set([128+a*126,128+b*126,128+126*Math.sqrt(1-a*a-b*b)],i)
    else raw.fill(clamp(l)*255,i,i+3)
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}

export function exportModel(){
  const primitives=[]
  const doc={asset:{version:'2.0',generator:'Juniper Isle character workshop'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:'Rowan',mesh:0}],meshes:[{name:'Rowan',primitives}],materials:[],buffers:[{byteLength:0}],
    bufferViews:[],accessors:[],images:[],textures:[]}
  const chunks=[]
  function buffer(data){
    const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength)
    const view=doc.bufferViews.push({buffer:0,byteOffset:doc.buffers[0].byteLength,byteLength:b.length})-1
    const pad=(4-b.length%4)%4
    chunks.push(b,Buffer.alloc(pad))
    doc.buffers[0].byteLength+=b.length+pad
    return view
  }
  function attr(values,dim,info={},animation=false){
    const view=buffer(values)
    if(!animation && dim!==16)doc.bufferViews[view].target=dim===1?34963:34962
    return doc.accessors.push({bufferView:view,componentType:values instanceof Uint16Array?5123:5126,
      count:values.length/dim,type:dim===16?'MAT4':['','SCALAR','VEC2','VEC3','VEC4'][dim],...info})-1
  }
  function map(name,normal){
    const source=doc.images.push({name:name+(normal?' relief':' color'),bufferView:buffer(tile(name,normal)),mimeType:'image/png'})-1
    return {index:doc.textures.push({source})-1}
  }
  rig(doc,attr)
  let total=0
  for(const [name,{p,c,uv,f,seams}] of parts){
    if(p.length/3>=65535 || ![p,c,uv].every(arr=>arr.every(Number.isFinite)))throw Error('Invalid '+name)
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(p,3))
    g.setIndex(f)
    g.computeVertexNormals()
    const normals=g.attributes.normal
    for(const [a,b] of seams){
      const n=[normals.getX(a)+normals.getX(b),normals.getY(a)+normals.getY(b),normals.getZ(a)+normals.getZ(b)]
      const l=Math.hypot(...n)
      if(l>0)for(const k of [a,b])normals.setXYZ(k,...n.map(v=>v/l))
    }
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.computeBoundingBox()
    const {min,max}=g.boundingBox
    const properties={metallicFactor:name==='metal'?.78:0,roughnessFactor:({skin:.64,hair:.49,eyes:.26,metal:.33,leather:.53})[name]??.86}
    const mat={name,pbrMetallicRoughness:properties}
    if(['hair','cloth','leather'].includes(name)){
      properties.baseColorTexture=map(name,false)
      mat.normalTexture=map(name,true)
    }
    if(name==='shine')mat.emissiveFactor=[1,1,1]
    const material=doc.materials.push(mat)-1
    const tangents={}
    if(mat.normalTexture){
      g.computeTangents()
      tangents.TANGENT=attr(g.attributes.tangent.array,4)
    }
    const {skin,targets}=bind(parts.get(name),attr)
    primitives.push({material,targets,indices:attr(new Uint16Array(f),1),attributes:{
      ...skin,...tangents,POSITION:attr(g.attributes.position.array,3,{min:min.toArray(),max:max.toArray()}),
      NORMAL:attr(normals.array,3),COLOR_0:attr(new Float32Array(c),3),TEXCOORD_0:attr(new Float32Array(uv),2)}})
    total+=f.length/3
    console.log(name,p.length/3,'vertices',f.length/3,'triangles')
  }
  let json=JSON.stringify(doc)
  json+=' '.repeat((4-json.length%4)%4)
  const bin=Buffer.concat(chunks)
  const words=(...args)=>Buffer.concat(args.map(n=>uint(n).reverse()))
  const glb=Buffer.concat([words(0x46546c67,2,28+json.length+bin.length,json.length,0x4e4f534a),Buffer.from(json),words(bin.length,0x004e4942),bin])
  writeFileSync('public/assets/characters/rowan.glb',glb)
  console.log(total,'triangles',glb.length,'bytes')
}
