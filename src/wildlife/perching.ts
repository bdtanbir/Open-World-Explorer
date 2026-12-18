import { Vector3 } from 'three'
import type { Solid } from '../island/scenery'
import { branchGeometry } from './branchGeometry'
import type { FlightProfile,Support } from './flightTypes'
import type { FlightWorld } from './flightWorld'
import { HomeGrid,type Location } from './spatial'

export function anchor(site:Support,p:FlightProfile){
  return site.point.clone().addScaledVector(site.normal,p.footDrop)
}

export function gate(site:Support,p:FlightProfile){
  const end=anchor(site,p).addScaledVector(site.exit,p.launchDistance)
  end.y+=Math.max(p.minClearance,p.wingspan*.6)
  return end
}

type Candidate=Location & {site:Support}
type Claim={site:Support,owner:string,radius:number,occupied:boolean}

export class PerchSystem {
  private rocks=new HomeGrid<Candidate>()
  private grid=new HomeGrid<Candidate>()
  private nearby:Candidate[]=[]
  private claims=new Map<string,Claim>()
  private start=new Vector3()
  private end=new Vector3()
  constructor(readonly world:FlightWorld,solids:readonly Solid[]){
    solids.forEach((tree,id)=>{
      // The unrotated unit icosahedron has a horizontal ridge at y=.85065.
      if(tree.kind==='rock' && tree.radius>=.65){
        const point=new Vector3(tree.x,tree.y+.850650808*.82*tree.radius,tree.z)
        if(point.y>world.surface(point.x,point.z)+.36)
          this.rocks.add({...tree,site:{key:'rock:'+id,rock:tree,point,
            normal:new Vector3(0,1,0),exit:new Vector3(0,0,1)}})
      }
      if(!tree.tree || tree.angle===undefined)return
      tree.limbs?.forEach((limb,index)=>{
        const {branch,radius,direction,horizontal,normal}=branchGeometry(tree,limb)
        if(horizontal<.38 || Math.abs(direction.y)>horizontal*.9)return
        const tangent=direction.normalize()
        for(const t of [.58,.79]){
          const point=branch(t)
          if(point.y<world.surface(point.x,point.z)+.65)continue
          const exit=new Vector3(-tangent.z,0,tangent.x).normalize()
          const site={point,exit,key:id+'/'+index+'/'+t,normal,
            branch:{tree,index,t,radius:radius(t),tangent}}
          this.grid.add({x:point.x,z:point.z,site})
        }
      })
    })
  }

  rockSites(center:Location,range:number,p:FlightProfile){
    this.rocks.nearby(center,range,this.nearby)
    return this.nearby.filter(({site})=>this.free(site,p)).map(({site})=>site)
  }

  candidates(center:Location,range:number,p:FlightProfile,limit=12){
    this.grid.nearby(center,range,this.nearby)
    const result:Support[]=[]
    for(const {site} of this.nearby.slice(0,64)){
      if(site.branch!.radius<p.perchRadius || !this.free(site,p))continue
      for(const sign of [1,-1]){
        const candidate={...site,exit:site.exit.clone().multiplyScalar(sign)}
        if(this.valid(candidate,p)){
          result.push(candidate)
          break
        }
      }
      if(result.length>=limit)break
    }
    return result
  }

  valid(site:Support,p:FlightProfile,owner?:string){
    if(site.branch && site.branch.radius<p.perchRadius)return false
    const start=this.start.copy(site.point).addScaledVector(site.normal,p.footDrop)
    const end=this.end.copy(start).addScaledVector(site.exit,p.launchDistance)
    end.y+=Math.max(p.minClearance,p.wingspan*.6)
    if(site.water && (Math.abs(site.point.y)>.025 || this.world.height(start.x,start.z)>-.24))return false
    if(!site.water && !site.branch && !site.rock && Math.abs(this.world.surface(start.x,start.z)-site.point.y)>.08)return false
    if(!this.world.corridor(start,end,Math.max(p.bodyRadius,p.foldedWidth/2),site,owner))return false
    start.lerp(end,.48)
    return this.world.corridor(start,end,p.wingspan*.5,site,owner)
  }

  private free(site:Support,p:FlightProfile,owner?:string){
    for(const claim of this.claims.values()){
      if(claim.owner!==owner && (claim.site.key===site.key ||
        claim.site.point.distanceTo(site.point)<claim.radius+p.foldedWidth/2))return false
    }
    return true
  }

  reserve(site:Support,p:FlightProfile,owner:string,occupied=false){
    if(!this.free(site,p,owner)||!this.valid(site,p,owner))return false
    this.claims.set(site.key,{site,owner,occupied,radius:p.foldedWidth/2})
    return true
  }

  holds(site:Support,owner:string){return this.claims.get(site.key)?.owner===owner}

  release(owner:string,temporaryOnly=false){
    for(const [key,c] of this.claims){
      if(c.owner===owner && (!temporaryOnly||!c.occupied))this.claims.delete(key)
    }
  }
  get size(){return this.claims.size}
  dispose(){this.claims.clear()}
}
