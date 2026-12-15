import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Solid } from '../island/scenery'
import { createHabitat } from './habitat'
import { WildlifeSimulation } from './simulation'
import type { PlayerSnapshot } from './types'

interface Props {
  height: (x:number,z:number)=>number
  solids: readonly Solid[]
  player: PlayerSnapshot
}

export function Wildlife({height,solids,player}:Props) {
  const canvas = useThree(state=>state.gl.domElement)
  const simulation = useRef<WildlifeSimulation | null>(null)
  useEffect(()=>{
    const manager = new WildlifeSimulation(player,createHabitat(height,solids))
    simulation.current = manager
    return ()=>{
      simulation.current = null
      manager.dispose()
      if (import.meta.env.DEV) delete canvas.dataset.wildlife
    }
  },[height,solids,player,canvas])

  const elapsed = useRef(0)
  useFrame((_,dt)=>{
    const manager = simulation.current
    if (!manager) return
    manager.advance(dt)
    manager.updateVisuals()
    if (import.meta.env.DEV && (elapsed.current+=dt)>=.25) {
      elapsed.current=0
      canvas.dataset.wildlife = JSON.stringify(manager.diagnostics())
    }
  })
  return null
}
