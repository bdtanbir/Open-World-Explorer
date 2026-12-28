import { Group, type Object3D } from 'three'
import { RabbitAnimator } from './rabbitAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { Point } from './types'

export class RabbitAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,10,12,.52,1)
    root.scale.setScalar(.94+.12*variation)
    return {root,detail,animator:new RabbitAnimator(root,variation)}
  }
}

export function rabbitGroup(asset:RabbitAsset,population:Population,scene:Object3D,height:(x:number,z:number)=>number){
  const group=new Group()
  scene.add(group)
  const foxes=population.residents.filter(a=>a.fox)
  const models=population.residents.filter(a=>a.rabbit).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model,elapsed:0}
  })
  return {
    update(dt:number,player:Point){
      for(const entry of models){
        const {animal,model}=entry
        const m=animal.motion!,p=m.pose
        const d=Math.hypot(player.x-p.x,player.y-p.y,player.z-p.z)
        const active=population.isActive(animal)
        const feeding=!active && foxes.find(a=>a.fox?.meal===animal && population.isActive(a))
        if(feeding){
          const f=feeding.motion!.pose
          const x=f.x+.38*Math.sin(f.heading),z=f.z+.38*Math.cos(f.heading)
          model.root.visible=d<65
          model.root.position.set(x,height(x,z)+.074,z)
          model.root.rotation.set(0,f.heading+.85,Math.PI/2,'YXZ')
          continue
        }
        const wasVisible=model.root.visible
        model.root.visible=active&&d<65
        if(!model.root.visible) continue
        entry.elapsed+=dt
        const interval=d>40 ? .1 : d>20 ? .04 : 0
        if(wasVisible && entry.elapsed<interval){
          model.animator.place(p,m.hop!.phase)
          continue
        }
        model.detail(d)
        model.animator.update(p,m.hop!.phase,animal.rabbit!.state,entry.elapsed)
        entry.elapsed=0
      }
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible && population.isActive(e.animal)).map(({animal:a})=>({
        id:a.id,...a.motion!.pose,state:a.rabbit!.state,phase:a.motion!.hop!.phase
      }))
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models) disposeRig(model.root)
      asset.dispose()
    }
  }
}
