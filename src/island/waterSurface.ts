import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  MathUtils, RepeatWrapping,
} from 'three'
import { coast, extent, noise, randomStream, terrainStep } from './terrain'

const { smoothstep, lerp } = MathUtils

// Match the two meandering channels and basins in terrain.ts. Positive shore
// distance points out to sea. All masks overlap at the estuaries.
export function waterAt(x: number, z: number) {
  const shore = -coast(x,z)
  const sea = smoothstep(shore,-13,3)
  const lakeDistance = Math.min(
    Math.hypot((x-10)*.81,z-19)-28,
    Math.hypot((x-108)*1.25,z-66)-19,
  )
  const lake = 1-smoothstep(lakeDistance,-3,4)
  const branch = 1-smoothstep(x,-24,0)
  const dx = .5*Math.cos((z-134)/18)+.375*Math.cos(z/8)
  const dz = 9/22*Math.cos(x/22)
  const current = (1-lake)*(1-sea)
  const flowX = lerp(dx,-1,branch)*current
  const flowZ = lerp(1,-dz,branch)*current
  return { shore, sea, lake, lakeDistance, flowX, flowZ }
}

// Locomotion follows the visible offshore shelf. Keep the river fordable
// and preserve the original collision surface as the lower limit.
export function swimWeight(x: number, z: number, clearance: number) {
  if (clearance < .43) return 0
  const { shore, lakeDistance } = waterAt(x,z)
  return smoothstep(clearance,.43,.6)*smoothstep(Math.max(shore,-lakeDistance),4.5,8)
}

// The original terrain triangles supply exact bed clearance at each fragment.
// Optical depth continues beyond the shallow collision shelf in the open sea.
export function waterSurface(positions: Float32Array, indices: Uint32Array) {
  const vertices = positions.slice()
  const profile = new Float32Array(positions.length/3*4)
  const flow = new Float32Array(positions.length/3*2)
  for (let i=0; i<positions.length/3; i++) {
    const x = positions[i*3], z = positions[i*3+2]
    const {shore,sea,lake,lakeDistance,flowX,flowZ} = waterAt(x,z)
    profile.set([-positions[i*3+1],sea,lake,opticalDepth(x,z,shore,lakeDistance)],i*4)
    flow.set([flowX,flowZ],i*2)
    // Reflector expects a local XY plane, rotated into the world XZ plane.
    vertices.set([Math.abs(x)===extent ? x*3 : x,Math.abs(z)===extent ? -z*3 : -z,0],i*3)
  }
  const wet: number[] = []
  for (let i=0; i<indices.length; i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2]
    if (Math.max(profile[a*4],profile[b*4],profile[c*4]) >= -.15) wet.push(a,b,c)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(vertices,3))
  geometry.setAttribute('profile',new BufferAttribute(profile,4))
  geometry.setAttribute('current',new BufferAttribute(flow,2))
  geometry.setIndex(wet)
  return geometry
}

// Periodic, mipmapped wave slopes. Generate once rather than evaluate all
// the short waves in each pixel, especially at grazing angles.
export function rippleMap() {
  const size = 256
  const random = randomStream()
  const heights = new Float32Array(size*size)
  const pixels = new Uint8Array(size*size*4)
  for (let n=4; n<=128; n*=2) {
    const grid = Float32Array.from({length:n*n},()=>random()-.5)
    const sample = (x:number,y:number) => grid[(y%n)*n+x%n]
    for (let y=0; y<size; y++) {
      const j = Math.floor(y*n/size), v = smoothstep(y*n/size-j,0,1)
      for (let x=0; x<size; x++) {
        const i = Math.floor(x*n/size), u = smoothstep(x*n/size-i,0,1)
        heights[y*size+x] += lerp(lerp(sample(i,j),sample(i+1,j),u),
          lerp(sample(i,j+1),sample(i+1,j+1),u),v)*4/n
      }
    }
  }
  const h = (x:number,y:number) => heights[((y+size)%size)*size+(x+size)%size]
  const pack = (v:number) => MathUtils.clamp(128+v*127,0,255)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    pixels.set([pack(8*(h(x+1,y)-h(x-1,y))),pack(8*(h(x,y+1)-h(x,y-1))),
      pack(h(x,y)*1.45),255],4*(y*size+x))
  }
  const texture = new DataTexture(pixels,size,size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

function opticalDepth(x:number,z:number,shore:number,lakeDistance:number){
  const extra=Math.max(shore,0)*.21+Math.max(-lakeDistance,0)*.18
  return extra*(1+.43*noise(x,z,16)+.18*noise(x,z,5))
}

// Mirror waterShader's vertex displacement, then interpolate on the same
// diagonal as terrain.height. Optical depth affects swell, never bed clearance.
export function createWaterSampler(height:(x:number,z:number)=>number,clock:()=>number){
  const vertices=new Map<number,{amp:number,time:number,y:number}>()
  function vertex(x:number,z:number,time:number){
    const key=(z+extent)*(2*extent+1)+x+extent
    let v=vertices.get(key)
    if(!v){
      const {sea,shore,lakeDistance}=waterAt(x,z)
      const deep=smoothstep(opticalDepth(x,z,shore,lakeDistance),0,2.8)
      const amp=lerp(.012,.061+.104*deep,sea)*(1-smoothstep(Math.max(Math.abs(x),Math.abs(z)),207,253))
      v={amp,time:NaN,y:0}
      vertices.set(key,v)
    }
    if(v.time!==time){
      v.time=time
      v.y=v.amp*(.65*Math.sin(.25*x+.41*z+time*1.63)+.4*Math.sin(-.53*x+.21*z+time*1.27)
        +.22*Math.sin(.34*x-.71*z-time*2.06))
    }
    return v.y
  }
  return (x:number,z:number)=>{
    if(!(Math.max(Math.abs(x),Math.abs(z))<extent-3))return
    const bed=height(x,z),time=clock()
    if(!Number.isFinite(bed+time))return
    const s=terrainStep,a=Math.floor(x/s)*s,b=Math.floor(z/s)*s
    const u=(x-a)/s,v=(z-b)/s
    const left=vertex(a,b+s,time),right=vertex(a+s,b,time)
    const surface=u+v<=1?vertex(a,b,time)*(1-u-v)+left*v+right*u:
      vertex(a+s,b+s,time)*(u+v-1)+left*(1-u)+right*(1-v)
    return {bed,surface,depth:Math.max(0,surface-bed)}
  }
}
