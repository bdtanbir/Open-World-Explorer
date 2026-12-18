import { sheltered } from '../landmarks/sites'
import {
  Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D,
  type Material, type Vector3,
} from 'three'
import { coast, noise, randomStream, trail, woodland } from './terrain'
import { grass, tree, understory, wildflower, type Species, type Limb } from './plants'
import type { vegetationMaterials } from './foliage'

export type Solid = { kind: Species | 'rock', x: number, y: number, z: number, radius: number, tree: boolean, angle?:number, limbs?:readonly Limb[] }
type Instance = { x: number, y: number, z: number, size: number, angle: number, color: Color }

export function scenery(height: (x: number, z: number) => number, stone?: Material, foliage?: ReturnType<typeof vegetationMaterials>) {
  const random = randomStream()
  const group = new Group()
  const solids: Solid[] = []
  const rock = new IcosahedronGeometry(1,0).scale(1,0.82,1)
  const limbs:Record<Species,Limb[]>={pine:[],fir:[],oak:[],birch:[]}
  const trees = {
    pine: tree('pine',false,limbs.pine), fir: tree('fir',false,limbs.fir),
    oak: tree('oak',false,limbs.oak), birch: tree('birch',false,limbs.birch),
  }
  const simplified = {
    pine: tree('pine',true), fir: tree('fir',true),
    oak: tree('oak',true), birch: tree('birch',true),
  }
  const shapes = { ...trees, rock, grass: grass(), fern: understory(true),
    bush: understory(false), flower: wildflower() }
  type Kind = keyof typeof shapes
  const isTree = (kind: Kind): kind is Species => Object.hasOwn(trees,kind)
  const batches = new Map<string, { kind: Kind, items: Instance[] }>()


  // Small, spatial batches allow the renderer to cull whole patches behind the camera.
  function add(kind: Kind, x: number, y: number, z: number, size: number, color: Color) {
    const cell = kind === 'rock' ? 96 : isTree(kind) ? 56 : 32
    const key = kind + ':' + Math.floor(x/cell) + ':' + Math.floor(z/cell)
    let batch = batches.get(key)
    if (!batch) {
      batch = { kind, items: [] }
      batches.set(key,batch)
    }
    const angle=random()*Math.PI*2
    batch.items.push({ x,y,z,size,color,angle })
    return angle
  }

  function plant(x: number, z: number, kind: Species | 'rock', size: number) {
    const y = height(x,z)
    const tree = kind !== 'rock'
    const radius = tree ? 0.27*size : size

    const color = tree ? new Color(0xffffff).multiplyScalar(0.72+random()*0.52)
      : new Color('#c3bfba').lerp(new Color('#fff3de'), random())
    const angle=add(kind, x,y,z,size,color)
    solids.push({kind,x,y,z,radius,tree,angle,limbs:kind==='rock'?undefined:limbs[kind]})
  }
  plant(-6,134,'oak',1.12)
  plant(5,134,'rock',1.55)
  plant(4,125,'oak',0.86)
  for (let i = 0; i < 5400; i++) {
    const x = random()*440-220, z = random()*440-220
    const y = height(x,z)
    if (y < 0.18 || Math.hypot(x,z-134)<11 || (z>0 && Math.abs(x-trail(z))<3)) continue
    if (Math.abs(x+30)<4 && z>=-72 && z<=30) continue
    const tree = random() < 0.82
    const density = noise(x,z,37) + 0.54*noise(x,z,13)
    if (tree && (y < 2 || y > 32 || density < -0.09 || Math.abs(height(x+2,z)-y)>1)) continue
    if (solids.some(p => (p.x-x)**2 + (p.z-z)**2 < (tree ? 12 : 5))) continue
    if (tree) plant(x,z, z < 5 || y > 13 ? 'pine' : 'oak', 0.62 + random()*0.75)
    else plant(x,z,'rock', 0.35 + random()**2 * (y > 18 ? 3.4 : 1.42))
  }

  // Keep every original solid. Fill gaps inside woodland with a second,
  // tighter spacing pass, leaving the known routes and spawn unobstructed.
  function cleared(x: number, z: number) {
    return Math.hypot(x,z-134)<11 || (z>0 && Math.abs(x-trail(z))<3)
      || (Math.abs(x+30)<4 && z>=-72 && z<=30)
      || Math.hypot(x-60,z-80)<5 || (Math.abs(x)<2 && z>84 && z<134)
  }
  function slope(x: number, z: number) {
    return Math.hypot(height(x+1,z)-height(x-1,z),height(x,z+1)-height(x,z-1))*.5
  }
  for (let i=0; i<9500; i++) {
    const x = random()*420-210, z = random()*420-210
    const y = height(x,z)
    if (y<2.1 || y>32 || cleared(x,z) || slope(x,z)>.59) continue
    const density = woodland(x,z)
    if (density<.36 || random()>density || solids.some(p => (p.x-x)**2+(p.z-z)**2 < (2.38+p.radius)**2)) continue
    const highland = y>14 || z<0
    plant(x,z,highland ? 'fir' : random()<.59 ? 'birch' : 'oak',.55+random()*.69)
  }

  for (let i=0; i<28000; i++) {
    const cx = random()*420-210, cz = random()*420-210
    const y = height(cx,cz)
    if (y<1.25 || y>30 || slope(cx,cz)>.56) continue
    const cover = woodland(cx,cz)
    const patch = noise(cx,cz,11)
    const hue = random()
    if (cover>.26 && random()<.49*cover && !cleared(cx,cz)) {
      const fern = random()<.68
      const tint = new Color('#b8ce89').lerp(new Color('#fff5ca'),hue)
      add(fern ? 'fern' : 'bush',cx,y,cz,.56+random()*.72,tint)
    }
    if (patch<-.63 || random()<cover*.46) continue
    const tint = new Color('#769a3e').lerp(new Color('#d2c361'),hue)
      .lerp(new Color('#648239'),cover*.8)
    for (let j=0; j<10; j++) {
      const x = cx+random()*4-2, z = cz+random()*4-2, h = height(x,z)
      if (h<1.45 || h>28 || (z>0 && Math.abs(x-trail(z))<1.55)) continue
      const size = (.45+random()*.68)*(1+patch*.3-cover*.22)
      add('grass',x,h,z,size,tint)
      if (hue>.91 && cover<.54 && h<16) {
        add('flower',x,h+.29*size,z,size,new Color(hue>.96 ? '#fff6cf' : '#ffbd26'))
      }
    }
  }

  // Small shore details use the existing instanced materials. Run this after
  // the other placement passes so every established plant and collider stays put.
  for (let i=0; i<44000; i++) {
    const cx = random()*430-215, cz = random()*430-215
    const h = height(cx,cz)
    if (h < -.42 || h > .85 || slope(cx,cz)>.49) continue
    const inland = coast(cx,cz)>10
    if (!inland && random()>.12) continue
    const patch = noise(cx,cz,6)
    const reed = inland && h>.035 && patch>-.22
    const tint = reed ? new Color('#7b9b38').lerp(new Color('#d6c761'),random()*.6)
      : new Color('#8e9179').lerp(new Color('#ded6bb'),random())
    for (let j=0; j<(reed ? 13 : 4); j++) {
      const x = cx+(random()-.5)*2.6, z = cz+(random()-.5)*2.6
      const y = height(x,z)
      if (reed && y>.015 && y<1.1) add('grass',x,y,z,.7+random()*1.26,tint)
      else if (!reed && y>-.53 && y<.64) add('rock',x,y,z,.045+random()**3*.23,tint)
    }
  }

  const transform = new Object3D()
  const bloom = new MeshLambertMaterial({vertexColors:true,side:DoubleSide})
  const plain = new MeshLambertMaterial()
  const detail: Array<{mesh: InstancedMesh, kind: Kind}> = []
  for (const { kind, items: all } of batches.values()) {
    const items=isTree(kind)||kind==='rock'?all:all.filter(item=>!sheltered(item.x,item.z))
    if(!items.length)continue
    const woody = isTree(kind) || kind==='fern' || kind==='bush'
    const material = woody ? foliage?.leaves : kind==='grass' ? foliage?.grass : kind==='rock' ? stone : bloom
    const mesh = new InstancedMesh(shapes[kind],material ?? plain,items.length)
    mesh.name = kind
    mesh.castShadow = isTree(kind) || kind==='rock' || kind==='bush'
    if (woody && foliage) mesh.customDepthMaterial = foliage.depth
    mesh.receiveShadow = true
    items.forEach(({ x,y,z,size,color,angle },i) => {
      transform.position.set(x,y,z)
      transform.rotation.y = kind === 'rock' ? 0 : angle
      transform.scale.setScalar(size)
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
      mesh.setColorAt(i,color)
    })
    mesh.computeBoundingSphere()
    mesh.boundingSphere!.radius += 1
    group.add(mesh)
    if (kind!=='rock') detail.push({mesh,kind})
  }

  function update(camera: Vector3, dt: number) {
    if (foliage) foliage.wind.value += Math.min(dt,.1)
    for (const {mesh,kind} of detail) {
      const bounds = mesh.boundingSphere!
      const distance = bounds.center.distanceTo(camera)-bounds.radius
      if (isTree(kind)) {
        // Hysteresis prevents toggling when the camera rests at a threshold.
        const limit = mesh.geometry===trees[kind] ? 34 : 28
        mesh.geometry = distance<limit ? trees[kind] : simplified[kind]
        mesh.visible = distance<310
      } else {
        mesh.visible = distance < (kind==='grass' || kind==='flower' ? 25 : 55)
      }
    }
  }
  return { group, solids, rock, update }
}
