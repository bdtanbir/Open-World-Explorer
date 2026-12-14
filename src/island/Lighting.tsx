import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DirectionalLight, FogExp2, HemisphereLight, Vector3 } from 'three'
import { useRuntime } from '../runtime'
import { advanceHour, cycleSeconds, type Atmosphere } from './atmosphere'

function clock() {
  const params = new URLSearchParams(location.search)
  const start = Number(params.get('hour') ?? 14)
  const duration = import.meta.env.DEV ? Number(params.get('cycle')) : 0
  return {
    hour: Number.isFinite(start) && start>=0 && start<24 ? start : 14,
    duration: duration>=4 && Number.isFinite(duration) ? duration : cycleSeconds,
    frozen: import.meta.env.DEV && params.has('still'),
  }
}

const up = new Vector3(0,1,0)
const shadowSize = 1536
const halfWidth = 29
const texel = 2*halfWidth/shadowSize

export function Lighting({ atmosphere, focus }: { atmosphere: Atmosphere, focus?: Vector3 }) {
  const right = useMemo(()=>new Vector3(),[])
  const vertical = useMemo(()=>new Vector3(),[])
  const key = useRef<DirectionalLight>(null)
  const fill = useRef<HemisphereLight>(null)
  const fog = useRef<FogExp2>(null)
  const time = useMemo(clock,[])
  useFrame(({camera,gl},delta) => {
    if (!key.current || !fill.current || !fog.current) return
    const dt = time.frozen ? 0 : Math.min(delta,.25)
    time.hour = advanceHour(time.hour,dt,time.duration)
    const sky = atmosphere.update(time.hour,dt)
    const sun = atmosphere.uniforms.sunDir.value
    const light = key.current
    light.color.copy(sky.direct)
    light.intensity = sky.intensity
    // Snap in light space so subpixel camera motion cannot shimmer across the canopy.
    const direction = sun.y>=0 ? sun : atmosphere.uniforms.moonDir.value
    const center = focus ?? camera.position
    right.crossVectors(up,direction).normalize()
    vertical.crossVectors(direction,right)
    light.target.position.copy(right).multiplyScalar(Math.round(center.dot(right)/texel)*texel)
      .addScaledVector(vertical,Math.round(center.dot(vertical)/texel)*texel)
      .addScaledVector(direction,Math.round(center.dot(direction)))
    light.position.copy(light.target.position).addScaledVector(direction,82)
    light.target.updateMatrixWorld()
    fill.current.color.copy(sky.ambient)
    fill.current.groundColor.copy(sky.bounce)
    fill.current.intensity = sky.fill
    fog.current.color.copy(atmosphere.uniforms.horizon.value)
    fog.current.density = sky.density
    const minute = Math.floor(time.hour*60)
    if (minute!==useRuntime.getState().minute) useRuntime.setState({minute})
    if (import.meta.env.DEV) {
      gl.domElement.dataset.sky = JSON.stringify({
        hour:time.hour, elevation:sun.y, light:light.intensity,
        ambient:sky.fill, drift:atmosphere.uniforms.cycle.value.w, density:sky.density,
      })
    }
  })
  return <>
    <fogExp2 ref={fog} attach="fog" args={['#c8e5f3',.005]} />
    <hemisphereLight ref={fill} />
    <directionalLight ref={key} castShadow
      shadow-mapSize={[shadowSize,shadowSize]} shadow-radius={2} shadow-normalBias={0.035} shadow-bias={-0.00018}
      shadow-camera-far={165} shadow-camera-left={-halfWidth} shadow-camera-right={halfWidth}
      shadow-camera-top={halfWidth} shadow-camera-bottom={-halfWidth} />
  </>
}
