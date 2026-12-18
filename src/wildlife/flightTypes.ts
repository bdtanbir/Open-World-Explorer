import type { Vector3 } from 'three'
import type { Solid } from '../island/scenery'

// Metres, seconds and radians. The simulation origin is the body centre.
export interface FlightProfile {
  bodyRadius:number
  wingspan:number
  foldedWidth:number
  footDrop:number
  cruiseSpeed:number
  escapeSpeed:number
  acceleration:number
  deceleration:number
  climbRate:number
  descentRate:number
  turnRate:number
  turnRadius:number
  maxBank:number
  minClearance:number
  wingbeatRate:number
  glideRatio:number
  landingSpeed:number
  perchRadius:number
  launchDistance:number
  launchRun?:number
}

export type FlightState='grounded'|'perched'|'prepare'|'takeoff'|'climb'|'powered'|
  'glide'|'approach'|'flare'|'land'|'goAround'

export interface Support {
  key:string
  point:Vector3
  normal:Vector3
  // Horizontal unit vector pointing away from the contact into clear air.
  exit:Vector3
  water?:boolean
  rock?:Solid
  branch?:{tree:Solid,index:number,t:number,radius:number,tangent:Vector3}
}

export interface FlightPose {
  position:Vector3
  normal:Vector3
  yaw:number
  pitch:number
  bank:number
  phase:number
  speed:number
  state:FlightState
  spread:number
  feet:number
  effort:number
}
