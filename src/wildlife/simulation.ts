import type { Animal, Environment, Tier } from './types'

export function wildlifeRandom(seed:number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525,state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const hz = 20
const maxSteps = 5
const intervals = {near:1, mid:2, far:8, dormant:40}
// A separate diagnostic simulation can use its own identities without
// adding synthetic entries to the game's species or population registries.
type Actor = Omit<Animal,'id'|'species'> & {readonly id:string,readonly species:string}
type Entry = { animal:Actor, tier:Tier, elapsed:number }

export class WildlifeSimulation<T extends Actor=Animal> {
  private readonly entries = new Map<string,Entry>()
  private readonly environment: Environment
  private fraction = 0
  private ticks = 0
  private disposed = false

  constructor(player:Environment['player'], sample:Environment['sample'], readonly seed=11107) {
    this.environment = {player,sample,random:wildlifeRandom(seed)}
  }

  get seconds(){return this.ticks/hz}

  isAwake(id:string){
    const entry=this.entries.get(id)
    return !!entry && entry.tier!=='dormant'
  }

  register(animal:T) {
    if (this.disposed) throw new Error('Wildlife simulation disposed')
    if (!animal.id.startsWith(animal.species+':') || this.entries.has(animal.id)) {
      throw new Error('Invalid or duplicate animal ID: '+animal.id)
    }
    const entry:Entry = {animal,tier:'dormant',elapsed:0}
    this.entries.set(animal.id,entry)
    return () => {
      if (this.entries.get(animal.id)!==entry) return
      this.entries.delete(animal.id)
      animal.dispose?.()
    }
  }

  advance(seconds:number) {
    if (this.disposed || !Number.isFinite(seconds) || seconds<=0) return
    this.fraction += Math.min(seconds*hz,maxSteps)
    const steps = Math.floor(this.fraction + 1e-10)
    this.fraction = Math.max(0,this.fraction-steps)
    this.ticks += steps
    if (!this.entries.size) return
    const player = this.environment.player.position
    for (let i=0;i<steps;i++) {
      for (const entry of this.entries.values()) {
        const {animal} = entry
        const p = animal.position
        const d = (p.x-player.x)**2 + (p.y-player.y)**2 + (p.z-player.z)**2
        entry.tier = d<=20**2 ? 'near' : d<=45**2 ? 'mid' : d<=85**2 ? 'far' : 'dormant'
        const interval = entry.tier!=='dormant' && animal.motion?.requiresFixedUpdate
          ? 1 : intervals[entry.tier]
        // Never replay accumulated dormant time at a higher detail level.
        if (++entry.elapsed >= interval) {
          entry.elapsed = 0
          animal.update?.(interval/hz,this.environment,entry.tier)
          if (entry.tier!=='dormant') animal.motion?.steer()
        }
        if (entry.tier!=='dormant') animal.motion?.step(1/hz)
      }
    }
  }

  updateVisuals() {
    if (!this.entries.size) return
    for (const {animal,tier,elapsed} of this.entries.values()) {
      animal.motion?.interpolate(tier==='dormant' ? 1 : this.fraction)
      animal.render?.((elapsed+this.fraction)/intervals[tier],tier)
    }
  }

  diagnostics() {
    const tiers = {near:0,mid:0,far:0,dormant:0}
    for (const entry of this.entries.values()) tiers[entry.tier]++
    return {seed:this.seed,ticks:this.ticks,count:this.entries.size,tiers,disposed:this.disposed,
      position:{...this.environment.player.position},speed:this.environment.player.speed}
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const [id,{animal}] of this.entries) {
      this.entries.delete(id)
      animal.dispose?.()
    }
  }
}
