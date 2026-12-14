import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { useRapier, type RapierRigidBody } from '@react-three/rapier'
import { Vector3, type Camera } from 'three'
import type { Interaction, Targets } from './targets'
import type { Gesture } from '../player/gesture'
import type { Foley } from '../player/foley'

interface Prompt {
  target: Interaction|null
  message: string
}
export const usePrompt = create<Prompt>(()=>({target:null,message:''}))

export const useDiscovery=create<{name:string,message:string}>(()=>({name:'',message:''}))

export function useInteractions(gesture:Gesture,targets?:Targets) {
  const {world}=useRapier()
  const state=useMemo(()=>({
    active:null as Interaction|null, request:null as Interaction|null,
    nextScan:0, cooldown:0, until:0, point:new Vector3(),
  }),[targets])

  useEffect(()=>{
    if(!targets)return
    function reset(){
      gesture.finish()
      state.active=state.request=null
      state.until=0
      usePrompt.setState({target:null,message:''})
    }
    function resetProgress(){
      // An in-flight reach must not record a pickup after the save was cleared.
      reset()
      state.cooldown=0
      useDiscovery.setState({name:'',message:''})
    }
    function onKey(e:KeyboardEvent){
      if(e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.defaultPrevented)return
      if(e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select')))return
      if(!state.active)return
      if(e.code==='Escape'){
        state.request=null
        state.until=0
        usePrompt.setState({message:''})
      }else if(e.code==='KeyE'){
        e.preventDefault()
        if(!state.until && performance.now()>=state.cooldown)state.request=state.active
      }
    }
    window.addEventListener('keydown',onKey)
    window.addEventListener('blur',reset)
    window.addEventListener('progress-reset',resetProgress)
    document.addEventListener('visibilitychange',reset)
    return ()=>{
      window.removeEventListener('keydown',onKey)
      window.removeEventListener('blur',reset)
      window.removeEventListener('progress-reset',resetProgress)
      document.removeEventListener('visibilitychange',reset)
      reset()
    }
  },[targets,state,gesture])

  return (player:RapierRigidBody, position:Vector3, camera:Camera, eligible:boolean, audio:Foley, dt:number)=>{
    if(!targets)return
    const now=performance.now()
    const previous=state.active
    const request=state.request
    state.request=null
    if(gesture.target){
      const step=Math.min(.08,dt)
      if(gesture.approach>0){
        gesture.approach=Math.max(0,gesture.approach-step)
        return
      }
      gesture.time+=step
      if(!gesture.contacted && gesture.time>=gesture.contact){
        const target=gesture.target
        gesture.contacted=true
        const result=target.activate()
        audio.interact(result.sound,target.pickup?.book,target.site)
        state.cooldown=now+550
        if(target.pickup){
          state.active=null
          useDiscovery.setState({name:target.name,message:result.message})
        }else{
          state.until=now+3200
          usePrompt.setState({target,message:result.message})
        }
      }
      if(gesture.time>=gesture.end || (gesture.contacted && !gesture.pickup && !eligible))gesture.finish()
      else if(gesture.locked)return
    }
    // Check again on the action frame. Never transfer a press to a new target.
    if(request || !eligible || now>=state.nextScan){
      const next=eligible && !document.hidden ? targets.select(world,player,position,camera,state.active) : null
      state.nextScan=now+50
      if(next!==state.active){
        state.active=next
        state.until=0
        usePrompt.setState({target:next,message:''})
      }
    }
    const target=state.active
    if(!target)return
    if(request===target && !gesture.target && now>=state.cooldown && !state.until){
      gesture.begin(target,position)
      usePrompt.setState({target:null,message:''})
      return
    }else if(state.until && now>=state.until){
      state.until=0
      usePrompt.setState({message:''})
    }
    // Track the moving projection without scheduling React renders every frame.
    const marker=document.getElementById('target-marker')
    if(marker){
      camera.updateMatrixWorld()
      const p=state.point.copy(target.anchor).project(camera)
      // Leave the avatar clear. A dead band around centre avoids repeated swaps.
      const side=p.x<0?'right':'left'
      if((previous!==target || Math.abs(p.x)>.18) && marker.dataset.side!==side)marker.dataset.side=side
      marker.style.left=(50+50*p.x)+'%'
      marker.style.top=(50-50*p.y)+'%'
    }
  }
}
