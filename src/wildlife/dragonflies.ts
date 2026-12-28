import type { RiverSounds } from '../audio/river'
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { coast, waterways } from '../island/terrain'
import type { Solid } from '../island/scenery'
import { branchGeometry } from './branchGeometry'
import { contact, type Landing } from './butterflyHabitat'
import { Dragonfly } from './dragonflyBehavior'
import type { FlightWorld } from './flightWorld'
import { WildlifeSimulation } from './simulation'
import { distanceSq, HomeGrid } from './spatial'
import type { Environment, PlayerSnapshot } from './types'

export type Bank={x:number,z:number,seed:number,water:Vector3,sites:Landing[]}
export const dragonflyLimit=10

export function dragonflyBanks(group:Group,solids:readonly Solid[],height:FlightWorld['height']){
  const grid=new HomeGrid<Bank>(),banks:Bank[]=[],near:Bank[]=[]
  const matrix=new Matrix4()
  for(const mesh of group.children){
    if(!(mesh instanceof InstancedMesh)||mesh.name!=='grass')continue
    const {position,bend}=mesh.geometry.attributes
    let tip=0
    for(let i=1;i<position.count;i++)if(position.getY(i)>position.getY(tip))tip=i
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const x=matrix.elements[12],y=matrix.elements[13],z=matrix.elements[14]
      if(y<.015||y>1.15||coast(x,z)<14||waterways(x,z)>5)continue
      grid.nearby({x,z},4,near)
      let bank=near[0]
      if(!bank){
        // Probe the actual terrain, including noise along the tarn and river.
        let water:Vector3|undefined,depth=.12
        for(let j=0;j<16;j++){
          const a=j*Math.PI/8,u=x+3.6*Math.sin(a),v=z+3.6*Math.cos(a)
          const d=-height(u,v)
          if(d>depth){water=new Vector3(u,.6,v);depth=d}
        }
        if(!water)continue
        bank={x,z,seed:banks.length+1,water,sites:[]}
        grid.add(bank)
        banks.push(bank)
      }
      if(bank.sites.length<5){
        const point=new Vector3().fromBufferAttribute(position,tip).applyMatrix4(matrix)
        if(point.distanceTo(bank.water)<4.5)bank.sites.push({point,bend:bend.getX(tip)})
      }
    }
  }
  for(const tree of solids){
    if(!tree.tree||tree.angle===undefined||!tree.limbs)continue
    grid.nearby(tree,8,near)
    if(!near.length)continue
    for(const limb of tree.limbs){
      const branch=branchGeometry(tree,limb)
      const point=branch.branch(.86).addScaledVector(branch.normal,.004)
      const bank=near.find(b=>point.distanceTo(b.water)<6)
      if(bank){bank.sites.push({point,bend:0});break}
    }
  }
  return banks
}

export class Dragonflies {
  private grid=new HomeGrid<Bank>()
  private nearby:Bank[]=[]
  private manager
  private remove=new Map<Bank,()=>void>()
  readonly active=new Map<Bank,Dragonfly>()
  private elapsed=1
  private disposed=false
  constructor(group:Group,solids:readonly Solid[],private air:FlightWorld,private player:PlayerSnapshot,
    sample:Environment['sample'],private hour:()=>number,private wind:()=>number){
    this.manager=new WildlifeSimulation<Dragonfly>(player,sample)
    for(const bank of dragonflyBanks(group,solids,air.height))this.grid.add(bank)
  }
  update(dt:number,sounds?:RiverSounds){
    if(this.disposed)return
    this.elapsed+=dt
    if(this.elapsed>=.5){
      this.elapsed=0
      const p=this.player.position
      for(const [bank,release] of this.remove){
        if(distanceSq(p,bank)<24**2)continue
        release()
        this.remove.delete(bank)
        this.active.delete(bank)
      }
      this.grid.nearby(p,19,this.nearby)
      this.nearby.sort((a,b)=>distanceSq(a,p)-distanceSq(b,p))
      const probe=new Vector3()
      for(const bank of this.nearby){
        if(this.active.size>=dragonflyLimit)break
        if(this.active.has(bank))continue
        const first=bank.sites.find(site=>this.air.clear(contact(site,this.wind(),probe),.007))
        if(!first)continue
        const insect=new Dragonfly(bank,this.air,this.hour,this.wind,first)
        this.active.set(bank,insect)
        this.remove.set(bank,this.manager.register(insect))
      }
    }
    this.manager.advance(dt)
    this.manager.updateVisuals()
    if(sounds)for(const b of this.active.values())sounds.flight(b,this.manager)
  }
  dispose(){
    this.disposed=true
    this.manager.dispose()
    this.active.clear()
    this.remove.clear()
  }
}
