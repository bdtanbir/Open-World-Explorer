import { Vector3 } from 'three'
import type { Limb } from '../island/plants'
import type { Solid } from '../island/scenery'

const up=new Vector3(0,1,0)

// Same local-to-world transform as the scenery instance. Never mutate the
// local vectors shared by every tree of this kind or depend on visible LOD.
export function branchGeometry(tree:Solid,limb:Limb){
  const scale=tree.radius/.27,origin=new Vector3(tree.x,tree.y,tree.z)
  const transform=(point:Vector3)=>point.clone().multiplyScalar(scale).applyAxisAngle(up,tree.angle!).add(origin)
  const a=transform(limb.start),b=transform(limb.end),trunkTop=transform(limb.trunk)
  const direction=b.clone().sub(a),length=direction.length()
  const horizontal=Math.hypot(direction.x,direction.z)
  const bottom=origin.clone().addScaledVector(up,-.55*scale)
  const normal=up.clone().addScaledVector(direction,-direction.y/(length*length)).normalize()
  const radius=(t:number)=>scale*(limb.base+(limb.tip-limb.base)*t)
  const branch=(t:number)=>a.clone().lerp(b,t).addScaledVector(normal,radius(t))
  function trunk(y:number,outward:Vector3){
    const f=(y-bottom.y)/(trunkTop.y-bottom.y)
    return bottom.clone().lerp(trunkTop,f).addScaledVector(outward,(.29-.11*f)*scale)
  }
  return {a,b,origin,direction,length,horizontal,branch,trunk,normal,radius}
}
