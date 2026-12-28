import type { Species } from './species'
import type { createHabitat } from './habitat'

export type Point = { x:number, y:number, z:number }
export type PlayerSnapshot = {
  position: Point
  velocity: Point
  grounded: boolean
  swimming: number
  speed: number
}

export function createPlayerSnapshot(): PlayerSnapshot {
  return {
    position:{x:0,y:0,z:0}, velocity:{x:0,y:0,z:0},
    grounded:false, swimming:0, speed:0,
  }
}

export type AnimalId = `${Species}:${string}`
export type Tier = 'near' | 'mid' | 'far' | 'dormant'
export type Environment = {
  readonly player: {readonly [K in keyof PlayerSnapshot]: Readonly<PlayerSnapshot[K]>}
  readonly sample: ReturnType<typeof createHabitat>
  readonly random: () => number
}

// Each registration owns its mutable pose and private resources. Shared assets
// and the terrain stay with their original owners.
export interface Animal {
  readonly id: AnimalId
  readonly species: Species
  readonly position: Point
  // Steering runs at the distance tier rate. Contact and interpolation use
  // the base clock so a tier transition cannot stretch or skip a stride.
  motion?: {
    readonly requiresFixedUpdate?: boolean
    steer(): void
    step(seconds:number): void
    interpolate(alpha:number): void
  }
  update?(seconds:number, environment:Environment, tier:Tier): void
  render?(alpha:number, tier:Tier): void
  dispose?(): void
}
