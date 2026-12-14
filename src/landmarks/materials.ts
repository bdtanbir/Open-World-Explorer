import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import { noise, randomStream } from '../island/terrain'
import type { Palette } from './workshop'

function grain(wood:boolean){
  const size=512
  const bytes=new Uint8Array(size*size*4)
  const random=randomStream()
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const knot=noise(x,y,71)
    const streak=noise(x*.08,y+knot*12,3)
    const t=wood ? 183+streak*37+28*knot+13*Math.sin(y*1.48+8*knot+2*streak)
      : 215+13*Math.sin(Math.PI*x/2)+13*Math.sin(Math.PI*y/2)+20*knot
    const i=(y*size+x)*4
    bytes.fill(Math.max(0,Math.min(255,t+random()*31-15)),i,i+3)
    bytes[i+3]=255
  }
  const map=new DataTexture(bytes,size,size)
  map.colorSpace=SRGBColorSpace
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}
export function palette(rock:Texture[]):Palette{
  const wood=grain(true),cloth=grain(false)
  const base={vertexColors:true,side:DoubleSide}
  return {
    stone:new MeshStandardMaterial({...base,map:rock[0],normalMap:rock[1],roughnessMap:rock[2]}),
    wood:new MeshStandardMaterial({...base,map:wood,bumpMap:wood,bumpScale:.009}),
    cloth:new MeshStandardMaterial({...base,map:cloth,bumpMap:cloth,bumpScale:.004}),
    metal:new MeshStandardMaterial({...base,metalness:.36,roughness:.41}),
    leaf:new MeshStandardMaterial(base),

  }
}
