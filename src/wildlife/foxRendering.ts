import type {GroundSounds} from '../audio/ground'
import type { Height } from './animation'
import { Group, type Object3D } from 'three'
import { FoxAnimator } from './foxAnimation'
import { WildlifeAsset,disposeRig } from './rendering'
import type { Population } from './population'
import type { Point } from './types'

export class FoxAsset extends WildlifeAsset {
  create(index:number){
    const {root,variation,detail}=this.instance(index,16,16,.83)
    root.scale.setScalar(.94+.12*variation)
    let near=true
    function lod(distance:number){
      const next=distance<=(near?17:15)
      if(next!==near)detail(distance)
      near=next
    }
    return {root,detail:lod,animator:new FoxAnimator(root,variation)}
  }
}

export function foxGroup(asset:FoxAsset,population:Population,scene:Object3D,height:Height){
  const group=new Group()
  scene.add(group)
  const models=population.residents.filter(a=>a.fox).map((animal,i)=>{
    const model=asset.create(i)
    model.root.visible=false
    group.add(model.root)
    return {animal,model,elapsed:0}
  })
  return {
    update(dt:number,player:Point,sounds?:GroundSounds){
      for(const entry of models){
        const {animal,model}=entry
        const m=animal.motion!,p=m.pose
        const d=Math.hypot(player.x-p.x,player.y-p.y,player.z-p.z)
        const wasVisible=model.root.visible
        model.root.visible=population.isActive(animal)&&d<75
        if(!model.root.visible) continue
        entry.elapsed+=dt
        const interval=d>40 ? .1 : d>20 ? .04 : 0
        if(wasVisible && entry.elapsed<interval){
          model.animator.place(p,animal.fox!.pouncePhase)
          continue
        }
        model.detail(d)
        model.animator.update(p,height,entry.elapsed,animal.fox!.state,animal.fox!.look,animal.fox!.pouncePhase)
        entry.elapsed=0
        if(sounds && p.speed>.06 && model.animator.legs.some(leg=>leg.landed))sounds.step(animal)
      }
    },
    diagnostics(){
      return models.filter(e=>e.model.root.visible).map(({animal:a,model})=>({
        id:a.id,...a.motion!.pose,state:a.fox!.state,prey:a.fox!.prey?.id,phase:model.animator.phase,
        awareness:a.fox!.awareness,fatigue:a.fox!.fatigue,
        gait:a.motion!.pose.speed<.05?'still':a.motion!.pose.speed>3?'sprint':
          a.fox!.state==='stalk'?'stalk':a.motion!.pose.speed>1.45?'trot':'walk'
      }))
    },
    dispose(){
      group.removeFromParent()
      for(const {model} of models) disposeRig(model.root)
      asset.dispose()
    }
  }
}
