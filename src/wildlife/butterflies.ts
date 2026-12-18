import { Vector3, type Group } from 'three'
import { Butterfly } from './butterflyBehavior'
import { butterflyMeadows, contact, type Meadow } from './butterflyHabitat'
import type { FlightWorld } from './flightWorld'
import { WildlifeSimulation } from './simulation'
import { distanceSq, HomeGrid } from './spatial'
import type { Environment, PlayerSnapshot } from './types'

export const butterflyLimit=14

// Keep insects out of the resident registry and its random stream. Only
// flower patches within the local scenery draw distance own a live insect.
export class Butterflies {
  private grid=new HomeGrid<Meadow>()
  private nearby:Meadow[]=[]
  private manager
  private remove=new Map<Meadow,()=>void>()
  readonly active=new Map<Meadow,Butterfly>()
  private disposed=false
  private elapsed=1
  private probe=new Vector3()

  constructor(group:Group,private air:FlightWorld,private player:PlayerSnapshot,
    sample:Environment['sample'],private hour:()=>number,private wind:()=>number){
    this.manager=new WildlifeSimulation<Butterfly>(player,sample)
    for(const patch of butterflyMeadows(group))this.grid.add(patch)
  }
  update(dt:number){
    if(this.disposed)return
    this.elapsed+=dt
    if(this.elapsed>=.4){
      this.elapsed=0
      const pos=this.player.position
      for(const [patch,release] of this.remove){
        if(distanceSq(pos,patch)<29**2)continue
        release()
        this.remove.delete(patch)
        this.active.delete(patch)
      }
      this.grid.nearby(pos,23,this.nearby)
      this.nearby.sort((a,b)=>distanceSq(a,pos)-distanceSq(b,pos))
      const hour=this.hour()
      for(const patch of this.nearby){
        if(this.active.size>=butterflyLimit)break
        if(this.active.has(patch))continue
        const sites=hour<=6.5||hour>=18.5?patch.blades:patch.flowers
        const first=sites.find(site=>this.air.clear(contact(site,this.wind(),this.probe),.056))
        if(!first)continue
        const butterfly=new Butterfly(patch,this.air,this.hour,this.wind,first)
        this.active.set(patch,butterfly)
        this.remove.set(patch,this.manager.register(butterfly))
      }
    }
    this.manager.advance(dt)
    this.manager.updateVisuals()
  }
  dispose(){
    this.disposed=true
    this.manager.dispose()
    this.active.clear()
    this.remove.clear()
  }
}
