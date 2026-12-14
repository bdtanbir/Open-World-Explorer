import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { MathUtils } from 'three'

const keys = new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space'])

export function useControls() {
  const canvas = useThree(state => state.gl.domElement)
  const input = useMemo(() => ({
    held: new Set<string>(), jump: false, yaw: 0, pitch: 0.26, distance: 5,
  }), [])

  useEffect(() => {
    let drag: PointerEvent | undefined
    function down(e: KeyboardEvent) {
      if (!keys.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
      e.preventDefault()
      if (e.repeat) return
      input.held.add(e.code)
      if (e.code === 'Space') input.jump = true
    }
    function up(e: KeyboardEvent) { input.held.delete(e.code) }
    function reset() {
      input.held.clear()
      input.jump = false
      if(drag && canvas.hasPointerCapture(drag.pointerId))canvas.releasePointerCapture(drag.pointerId)
      drag = undefined
    }
    function start(e: PointerEvent) {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      drag = e
    }
    function move(e: PointerEvent) {
      if (drag?.pointerId !== e.pointerId) return
      input.yaw -= (e.clientX - drag.clientX) * 0.006
      input.pitch = MathUtils.clamp(input.pitch + (e.clientY - drag.clientY) * 0.005, -0.15, 1.18)
      drag = e
    }
    function end() { drag = undefined }
    function zoom(e: WheelEvent) {
      e.preventDefault()
      const scale = e.deltaMode === 0 ? 1 : 16
      input.distance = MathUtils.clamp(input.distance + e.deltaY * scale * 0.005, 2.5, 9)
    }
    const events = new AbortController()
    const signal = events.signal
    window.addEventListener('keydown', down, { signal })
    window.addEventListener('keyup', up, { signal })
    window.addEventListener('blur', reset, { signal })
    window.addEventListener('map-open', reset, { signal })
    window.addEventListener('map-close', reset, { signal })
    window.addEventListener('journal-open', reset, { signal })
    document.addEventListener('visibilitychange', reset, { signal })
    canvas.addEventListener('pointerdown', start, { signal })
    canvas.addEventListener('pointermove', move, { signal })
    canvas.addEventListener('lostpointercapture', end, { signal })
    canvas.addEventListener('wheel', zoom, { signal, passive: false })
    return () => events.abort()
  }, [canvas, input])
  return input
}
