import type {GroundSounds} from '../audio/ground'
import { Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  Object3D, RepeatWrapping, SkinnedMesh, Sphere, Vector3 } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { DeerAnimator, type Height } from './animation'
import type { Population } from './population'
import { wildlifeRandom } from './simulation'

// Short tapered guard hairs over a softly mottled undercoat. Fur flows along
// the authored longitudinal UVs. One mipmapped tile is shared by all coats.
function coatTexture() {
  const size=512, pixels=new Uint8Array(size*size*4)
  const random=wildlifeRandom(619)
  const shade=new Float32Array(size*size).fill(.84)
  for(let i=0;i<75000;i++) {
    const x=random()*size,y=random()*size,length=3+random()*13
    const slope=(random()-.5)*.45+.16*Math.sin(x*.045)
    const value=(random()-.5)*.52
    for(let k=0;k<length;k++){
      const u=Math.floor(x+slope*k+size)%size,v=Math.floor(y+k)%size
      shade[v*size+u]+=value*(1-k/length)
    }
  }
  for(let i=0;i<shade.length;i++){
    const tone=Math.max(65,Math.min(255,shade[i]*255))
    pixels.fill(tone,4*i,4*i+3)
    pixels[4*i+3]=255
  }
  const map=new DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

function skins(root:Object3D) {
  const meshes:SkinnedMesh[]=[]
  root.traverse(part=>{if(part instanceof SkinnedMesh) meshes.push(part)})
  return meshes
}

export function disposeRig(root:Object3D) {
  for(const skeleton of new Set(skins(root).map(m=>m.skeleton))) skeleton.dispose()
}

// The loaded template owns geometry, materials and maps. Each clone owns
// only its joint transforms and GPU bone palettes.
export class WildlifeAsset {
  private map=coatTexture()
  private coats:MeshStandardMaterial[]=[]
  constructor(private source:Object3D) {
    for (const mesh of skins(source)) {
      if (mesh.name==='NearFur') {
        for(const tint of [0xfff0dd,0xedd4c8,0xfff9f4,0xeedfd1]){
          const material=(mesh.material as MeshStandardMaterial).clone()
          material.color=new Color(tint)
          material.map=this.map
          this.coats.push(material)
        }
      }
    }
  }

  protected instance(index:number,near:number,shadow:number,radius:number,margin=0) {
    const root=clone(this.source)
    const meshes=skins(root)
    const variation=(.37+index*.618034)%1
    for(const mesh of meshes){
      // Include the reach of a bounding leg without recomputing skinned bounds.
      mesh.boundingSphere=new Sphere(new Vector3(0,radius/2,0),radius)
      mesh.receiveShadow=true
      if(mesh.name.endsWith('Fur')) mesh.material=this.coats[index%this.coats.length]
    }
    let detailed=true
    function detail(distance:number) {
      detailed=distance<near+(detailed?margin:-margin)
      for(const mesh of meshes){
        mesh.visible=mesh.name.startsWith('Near')===detailed
        mesh.castShadow=distance<shadow
      }
    }
    detail(0)
    return {root,variation,detail}
  }

  dispose() {
    disposeRig(this.source)
    const meshes=skins(this.source)
    for(const geometry of new Set(meshes.map(m=>m.geometry))) geometry.dispose()
    for(const material of new Set(meshes.flatMap(m=>m.material))) material.dispose()
    for(const coat of this.coats) coat.dispose()
    this.map.dispose()
  }
}

export class DeerAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,22,17,1.2,1)
    const buck=index%2===0
    root.scale.setScalar((buck?1.015:.958)+.045*(variation-.5))
    root.getObjectByName('Crown')!.scale.setScalar(buck?.84+variation*.25:.0001)
    return {root,detail,animator:new DeerAnimator(root,variation)}
  }
}

export function deerHerd(asset:DeerAsset,population:Population,scene:Object3D,height:Height) {
  const group=new Group()
  scene.add(group)
  const herd=population.residents.filter(a=>a.species==='deer').map((animal,index)=>{
    const model=asset.create(index)
    group.add(model.root)
    return {animal,model}
  })
  return {
    update(dt:number,player:{x:number,y:number,z:number},sounds?:GroundSounds){
      for(const {animal,model} of herd){
        const pose=animal.motion!.pose
        const d=Math.hypot(player.x-pose.x,player.y-pose.y,player.z-pose.z)
        model.root.visible=population.isActive(animal)
        if(!model.root.visible) continue
        model.detail(d)
        const state=animal.response!.state
        model.animator.update(pose,height,dt,state==='calm' ? animal.routine?.posture :
          state==='alert' || state==='retreat' ? 'alert' : 'stand',animal.response!.look)
        if(sounds && pose.speed>.06 && model.animator.legs.some(leg=>leg.landed))sounds.step(animal)
      }
    },
    diagnostics(){
      return herd.filter(({model})=>model.root.visible).map(({animal,model})=>{
        const {x,y,z,heading,speed,distance}=animal.motion!.pose
        return {id:animal.id,state:animal.response!.state==='calm' ? animal.routine?.state : animal.response!.state,
          fear:animal.response!.fear,needs:animal.routine?.needs,x,y,z,heading,speed,distance,phase:model.animator.phase,
          hooves:model.animator.legs.map(leg=>leg.lift)}
      })
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of herd) disposeRig(model.root)
      asset.dispose()
    },
  }
}
