import type {GroundSounds} from '../audio/ground'
import { Group, type Object3D } from 'three'
import { SquirrelAnimator } from './squirrelAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { Point } from './types'

export class SquirrelAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,11,11,.51)
    root.scale.setScalar(.94+.12*variation)
    let near=true
    function lod(distance:number){
      const next=distance<=(near?12:10)
      if(next!==near)detail(distance)
      near=next
    }
    return {root,detail:lod,animator:new SquirrelAnimator(root,variation)}
  }
}

export function squirrelGroup(asset:SquirrelAsset,population:Population,scene:Object3D){
  const group=new Group()
  scene.add(group)
  const models=population.residents.filter(a=>a.squirrel).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model,elapsed:0}
  })
  return {
    update(dt:number,player:Point,sounds?:GroundSounds){
      for(const entry of models){
        const {animal,model}=entry
        const m=animal.squirrel!,p=m.pose
        const d=Math.hypot(player.x-p.x,player.y-p.y,player.z-p.z)
        const wasVisible=model.root.visible
        model.root.visible=population.isActive(animal)&&d<46
        if(!model.root.visible) continue
        entry.elapsed+=dt
        const interval=d>26 ? .1 : d>14 ? .04 : 0
        if(wasVisible && entry.elapsed<interval){
          model.animator.place(m)
          continue
        }
        model.detail(d)
        const phase=model.animator.phase
        model.animator.update(m,entry.elapsed)
        if(wasVisible && model.animator.phase<phase && p.speed>.04 && m.state!=='mount' && m.state!=='land')sounds?.step(animal)
        entry.elapsed=0
      }
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible).map(({animal:a,model})=>({
        id:a.id,...a.motion!.pose,state:a.squirrel!.state,phase:model.animator.phase,
        threatened:a.squirrel!.threatened,sites:a.squirrel!.siteCount,rotation:a.squirrel!.rotation.toArray()
      }))
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models) disposeRig(model.root)
      asset.dispose()
    }
  }
}
