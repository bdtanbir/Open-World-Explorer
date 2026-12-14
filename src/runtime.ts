import { create } from 'zustand'
import { useEffect } from 'react'

const query = new URLSearchParams(globalThis.location?.search)
export const rangeMode = query.has('range')

export const islandMode = !rangeMode && !query.has('course')

interface Runtime {
  locationName:string
  minute: number
  drop: number
  statsVisible: boolean
  fps: number
  height: number | null
}

export const useRuntime = create<Runtime>(() => ({
  locationName:'', minute: 840, drop: 0, statsVisible: true, fps: 0, height: null,
}))

export const dropBall = () => useRuntime.setState(s => ({ drop: s.drop + 1 }))
export const toggleStats = () => useRuntime.setState(s => ({ statsVisible: !s.statsVisible }))

export function useInput() {
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return
      if (event.code === 'KeyH') toggleStats()
      if (rangeMode && event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        dropBall()
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [])
}
