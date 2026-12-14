import { Vector3 } from 'three'
import type { Interaction } from '../interaction/targets'
import type { Solid } from './scenery'

const trees = {
  oak: ['Oak', 'The broad leaves rustle high above you.'],
  pine: ['Pine', 'The wind whistles through the needles.'],
  fir: ['Fir', 'The upper branches creak in the breeze.'],
  birch: ['Birch', 'Small leaves flutter against the pale bark.'],
}

export function sceneryInteraction({kind,x,y,z,radius}: Solid): Interaction {
  if(kind==='rock'){
    const bank=y<1
    return {
      name:bank?'Shore boulder':'Weathered boulder', action:'Examine',range:2.15,
      anchor:new Vector3(x,y+Math.min(1.3,radius*.49),z),
      activate:()=>({sound:'stone',message:bank?'A dark waterline runs around the base.':'Fine cracks follow the grain of the stone.'}),
    }
  }
  const [name,message]=trees[kind]
  return {
    name, action:'Listen',range:2.4, anchor:new Vector3(x,y+1.42,z),
    activate:()=>({sound:'leaves',message}),
  }
}
