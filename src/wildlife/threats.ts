import type { GroundWorld } from './movement'
import type { Individual } from './population'
import { distanceSq } from './spatial'

// Only directly observed motion is shared. A listener's alarm never becomes
// another source, and rabbits keep their own predator and warning rules.
function range(observer:Individual,source:Individual){
  if(observer.trout)return source.duck?.disturbingWater ? 2.4 : 0
  if(source.fox){
    const state=source.fox.state
    if(state==='rest'||state==='sleep')return 0
    const rushing=state==='chase'||state==='pounce'||state==='flee'
    if(observer.response)return rushing?9:4
    if(observer.duck||observer.gull)return rushing?6:3.5
    return rushing?9:6.5
  }
  if(source.response?.state==='flee' && !observer.response)return 4
  if(source.rabbit?.state==='flee' && (observer.robin||observer.squirrel))return 2.5
  return 0
}

export function disturbance(observer:Individual,nearby:readonly {animal:Individual}[],
                            world:GroundWorld,awake:(animal:Individual)=>boolean){
  const p=observer.position
  let best=1,source:Individual|undefined
  for(const {animal} of nearby){
    if(animal===observer)continue
    const radius=range(observer,animal)
    if(!radius || !awake(animal))continue
    const q=animal.position
    const distance=distanceSq(p,q)+(p.y-q.y)**2
    if(distance>=radius**2)continue
    // Prefer urgent sources relative to their reach. A duck wake travels
    // through the water, so a sight ray starting underwater is inappropriate.
    const score=distance/(radius*radius)
    if(score>=best)continue
    if(!observer.trout && world.visible?.(p,q,observer.response?.85:.16)===false)continue
    best=score
    source=animal
  }
  return source
}
