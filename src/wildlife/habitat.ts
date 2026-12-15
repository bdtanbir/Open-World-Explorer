import type { Preference } from './species'
import { coast, extent, waterways, woodland } from '../island/terrain'
import type { Solid } from '../island/scenery'
import { sheltered, sites } from '../landmarks/sites'

const reach = 8
const columns = 2 * extent / reach
const cell = (value:number) => Math.floor((value + extent) / reach)
const key = (x:number,z:number) => z * (columns + 1) + x

export function createHabitat(height:(x:number,z:number)=>number, solids:readonly Solid[]) {
  // Build only on first query. Index each footprint, not just its centre.
  const buckets = new Map<number,Solid[]>()
  function index() {
    for (const solid of solids) {
      const {x,z,radius} = solid
      for (let i=cell(x-radius);i<=cell(x+radius);i++) {
        for (let j=cell(z-radius);j<=cell(z+radius);j++) {
          const id = key(i,j)
          const bucket = buckets.get(id)
          if (bucket) bucket.push(solid)
          else buckets.set(id,[solid])
        }
      }
    }
  }

  // The mesh height function needs a neighbour on the positive grid edges.
  const clamp = (n:number) => Math.max(-extent,Math.min(extent-1e-6,n))
  return function sample(x:number,z:number) {
    if (!(Math.abs(x)<=extent && Math.abs(z)<=extent)) return null
    const y = height(clamp(x),clamp(z))
    const left=clamp(x-1), right=clamp(x+1), back=clamp(z-1), front=clamp(z+1)
    const slope = Math.hypot(
      (height(right,clamp(z))-height(left,clamp(z)))/(right-left),
      (height(clamp(x),front)-height(clamp(x),back))/(front-back),
    )
    if (!buckets.size && solids.length) index()
    // Horizontal clearance in metres, saturated at the local search radius.
    let tree = reach, rock = reach
    for (let i=cell(x)-1;i<=cell(x)+1;i++) {
      for (let j=cell(z)-1;j<=cell(z)+1;j++) {
        const bucket = buckets.get(key(i,j))
        if (!bucket) continue
        for (const solid of bucket) {
          const gap = Math.max(0,Math.hypot(x-solid.x,z-solid.z)-solid.radius)
          if (solid.tree) tree=Math.min(tree,gap)
          else rock=Math.min(rock,gap)
        }
      }
    }
    const shore = coast(x,z), bank = waterways(x,z)
    const excluded = sheltered(x,z) || sites.some(site => (x-site.x)**2+(z-site.z)**2<=6**2)
    // Grade 1 is the controller's 45 degree limit. Water level is zero.
    const suitable = y>0 && slope<1 && !excluded && tree>0 && rock>0
    return {y,slope,woodland:woodland(x,z),shore,bank,tree,rock,excluded,suitable}
  }
}

export type HabitatSample = NonNullable<ReturnType<ReturnType<typeof createHabitat>>>

// Positive scores rank viable sites. The signed bank and shore fields are
// procedural masks, so also check the physical bed against the water plane.
export function affinity(p:Preference,h:HabitatSample):number {
  if (h.excluded || h.y>p.maxHeight || h.slope>p.maxGrade ||
      Math.min(h.tree,h.rock)<p.clearance) return 0
  if (p.habitat==='surface' || p.habitat==='channel') {
    if (h.shore<14 || h.bank> -1.5 || h.y>-.32) return 0
    if (p.habitat==='surface') return h.bank>=-14 ? 1-Math.abs(h.bank+6)/16 : 0
    return h.y<=-.46 ? -h.y : 0
  }
  if (!h.suitable || h.y<.2 || h.bank<1) return 0
  if (p.habitat==='coast') return h.shore>=0 && h.shore<13 && h.tree>3 ? 1-h.shore/16 : 0
  if (h.shore<12 || h.y<1) return 0
  const cover=h.woodland
  switch (p.habitat) {
    case 'edge': return cover>.15 && cover<.8 ? 1-Math.abs(cover-.45)+.3/(1+h.bank/30) : 0
    case 'clearing': return cover<.58 ? 1-Math.abs(cover-.24)-h.slope : 0
    case 'cover': return cover>.46 || h.rock<4 ? .5+cover+(8-h.rock)/16 : 0
    case 'trunk': return cover>.48 && h.tree<2.8 ? cover+(3-h.tree)/4 : 0
    case 'woodland': return cover>.3 && h.tree<7 ? .6+cover/2 : 0
  }
}
