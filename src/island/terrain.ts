import { BufferAttribute, BufferGeometry, MathUtils } from 'three'

const seed = 72193
export function randomStream() {
  let state = seed
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const { lerp, smoothstep } = MathUtils
const { sin, cos, hypot, min, max, abs } = Math
function hash(x: number, z: number) {
  const n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + seed
  const h = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}

export function noise(x: number, z: number, scale: number) {
  const a = Math.floor(x / scale), b = Math.floor(z / scale)
  const u = smoothstep(x / scale - a, 0, 1), v = smoothstep(z / scale - b, 0, 1)
  return lerp(lerp(hash(a,b), hash(a+1,b), u), lerp(hash(a,b+1), hash(a+1,b+1), u), v)
}

export const extent = 256
export const terrainStep = 2
const step = terrainStep
const cells = extent * 2 / step
const stride = cells + 1

export function coast(x: number, z: number) {
  return 206 - hypot(x, z * 1.06) + 22 * noise(x,z,54) + 8 * noise(x,z,18) + 9 * sin(x / 23)
}

// Signed distance to the tidal channels and lake basins, in metres.
export function waterways(x: number, z: number) {
  const stream = max(abs(x - 14 - 9 * sin((z-134)/18) - 3 * sin(z/8)) - 5, 16 - z)
  const branch = max(abs(z - 42 - 9 * sin(x/22)) - 4, x - 12)
  const lake = hypot((x - 10) * 0.81, z - 19) - 28
  const tarn = hypot((x - 108) * 1.25, z - 66) - 19
  return min(stream, branch, lake, tarn) + noise(x,z,10) * 1.8
}

function elevation(x: number, z: number) {
  const shore = coast(x,z)
  const fine = noise(x,z,8)
  const rough = noise(x,z,22)
  const dx = x + rough * 6, dz = z + noise(z,x,27) * 7
  const peak = (cx: number, cz: number, radius: number, height: number) =>
    height * max(0, 1 - hypot(dx - cx, dz - cz) / radius)
  const massif = max(peak(-18,-87,106,68), peak(-91,-50,80,47), peak(74,-96,86,51),
    peak(124,6,62,30), peak(-112,107,73,22))
  const bluff = 24 * smoothstep(x + 7 * rough, 137, 189) * smoothstep(-z,-30,12)
  const hills = 7 + 4 * noise(x,z,45) + 2 * rough + 0.5 * fine
  const land = hills + bluff + massif * (1 + rough * 0.11 + fine * 0.055)
  const beach = min(land, shore * 0.14 + smoothstep(shore,10,55) * land)
  const heights = lerp(beach, land, smoothstep(bluff, 4, 18) * smoothstep(shore, -3, 9))
  const bank = waterways(x,z)
  const valley = bank * 0.16 + smoothstep(bank, 4, 49) * land
  // Preserve an approach to the high ridge below the controller's 45° slope limit.
  const rise = MathUtils.clamp((22-z)*0.79,0,69.52) + 0.6
  const approach = 1-smoothstep(hypot(x+30,max(-66-z,z-22,0)),2,22)
  return max(-0.62, lerp(min(heights,valley), rise, approach))
}

export function woodland(x: number, z: number) {
  return smoothstep(noise(x,z,37) + 0.54*noise(x,z,13), -0.22, 0.68)
}

export const trail = (z: number) => -5 + 5 * cos((z-134)/15) - 0.46 * max(0, 100-z)

export function generateTerrain() {
  const positions = new Float32Array(stride * stride * 3)
  const colors = new Float32Array(positions.length)
  const indices = new Uint32Array(cells * cells * 6)
  for (let row = 0; row <= cells; row++) {
    for (let col = 0; col <= cells; col++) {
      const x = col * step - extent, z = row * step - extent
      const i = row * stride + col
      positions.set([x, elevation(x,z), z], i * 3)
      if (row < cells && col < cells) {
        indices.set([i, i+stride, i+1, i+1, i+stride, i+stride+1], (row*cells+col)*6)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  // Store continuous coverage fields, separate from the terrain's physical shape.
  const biome = new Float32Array(stride*stride*4)
  for (let i = 0; i < stride*stride; i++) {
    const x = positions[i*3], z = positions[i*3+2]
    const patch = noise(x,z,16) + noise(x,z,4)*0.29
    const path = (1-smoothstep(abs(x-trail(z)),0.5,2.7))*smoothstep(z,0,35)
    biome.set([patch,woodland(x,z),path,0],i*4)
    // Approximate sky occlusion in gullies from the surrounding horizon.
    const y = positions[i*3+1]
    let occlusion = 0
    for (const offset of [1,-1,stride,-stride]) {
      let horizon = 0
      for (let d = 1; d <= 16; d *= 2) {
        const sample = (i+offset*d)*3+1
        if (sample < 0 || sample >= positions.length || abs(positions[sample-1]-x)>32) continue
        horizon = max(horizon,(positions[sample]-y)/(d*step))
      }
      occlusion += min(1,horizon)
    }
    colors.fill(1-occlusion*.07,i*3,i*3+3)
  }
  geometry.setAttribute('color', new BufferAttribute(colors,3))
  geometry.setAttribute('biome', new BufferAttribute(biome,4))

  // Interpolate the exact same two triangles used by both the mesh and Rapier.
  function height(x: number, z: number) {
    const u = (x+extent)/step, v = (z+extent)/step
    const a = Math.floor(u), b = Math.floor(v), dx = u-a, dz = v-b
    const i = 3*(b*stride+a)+1
    const left = positions[i+stride*3], right = positions[i+3]
    if (dx+dz <= 1) return positions[i]*(1-dx-dz) + left*dz + right*dx
    return positions[i+stride*3+3]*(dx+dz-1) + left*(1-dx) + right*(1-dz)
  }
  function shade(x: number, z: number, reach: number, tree: boolean) {
    for (let a = Math.floor((x-reach)/step)*step; a <= x+reach; a+=step) {
      for (let b = Math.floor((z-reach)/step)*step; b <= z+reach; b+=step) {
        const i = ((b+extent)/step*stride+(a+extent)/step)*3
        const influence = max(0,1-hypot(a-x,b-z)/reach)
        const canopy = i/3*4+3
        if (tree) biome[canopy] = max(biome[canopy],influence)
        const light = 1 - (tree ? 0.3 : 0.48)*influence
        colors[i] *= light
        colors[i+1] *= light
        colors[i+2] *= light
      }
    }
  }
  return { geometry, positions, indices, height, shade }
}

// Approximate the dominant layer of the ground shader without a GPU readback.
export function footSurface(x:number,z:number,y:number,slope:number) {
  const patch=noise(x,z,16)+noise(x,z,4)*.29
  const path=(1-smoothstep(abs(x-trail(z)),.5,2.7))*smoothstep(z,0,35)
  if(y<-.025)return 'water'
  if(y+patch*6>32 || slope+patch*.035>.18)return 'stone'
  if(y+patch*.55<1.19 && path<.85)return 'sand'
  if(max(path,woodland(x,z)*.57)+slope*.55>.55)return 'dirt'
  return 'grass'
}
