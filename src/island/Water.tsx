import type {WaterWakes} from './waterWakes'
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { Matrix4, ShaderMaterial, UnsignedByteType, Vector4 } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import type { Atmosphere } from './atmosphere'
import { rippleMap, waterSurface } from './waterSurface'
import { fragmentShader, vertexShader } from './waterShader'

interface WaterProps {
  atmosphere: Atmosphere
  positions: Float32Array
  indices: Uint32Array
  wakes: WaterWakes
  walker: Vector4
}

export function Water({ atmosphere, positions, indices, walker, wakes }: WaterProps) {
  const size = useThree(state => state.size)
  const gl = useThree(state => state.gl)
  const water = useMemo(() => {
    const geometry = waterSurface(positions,indices)
    const ripples = rippleMap()
    // A single clipped reflection of the scene serves every connected water body.
    const mesh = new Reflector(geometry,{
      textureWidth: 640, textureHeight: 360, multisample: 0,
      shader: {
        uniforms: { tDiffuse:{value:null}, color:{value:null}, textureMatrix:{value:null} },
        vertexShader,fragmentShader,
      },
    })
    if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) {
      mesh.getRenderTarget().texture.type = UnsignedByteType
    }
    mesh.rotation.x = -Math.PI/2
    const material = mesh.material as ShaderMaterial
    Object.assign(material.uniforms,atmosphere.uniforms,{ ripples:{value:ripples}, walker:{value:walker},
      rings:{value:wakes.rings},ringCount:wakes.count })
    material.transparent = true
    material.depthWrite = false

    // Refresh immediately when moving. A stationary view can reuse its image
    // between sky/foliage updates while the water still animates every frame.
    const render = mesh.onBeforeRender
    const last = new Matrix4()
    let previous = -1
    mesh.onBeforeRender = function (...args) {
      const camera = args[2]
      const time = atmosphere.uniforms.cycle.value.w
      const moving = camera.matrixWorld.elements.some((v,i)=>Math.abs(v-last.elements[i])>.0006)
      if (!moving && time-previous < 1/24 && !mesh.forceUpdate) return
      render.apply(mesh,args)
      previous = time
      last.copy(camera.matrixWorld)
    }
    return { mesh, geometry, ripples }
  },[positions,indices,atmosphere,walker,wakes,gl])

  useEffect(()=>{
    const scale = Math.min(.6,800/size.width,512/size.height)
    water.mesh.getRenderTarget().setSize(Math.max(1,Math.round(size.width*scale)),Math.max(1,Math.round(size.height*scale)))
    water.mesh.forceUpdate = true
  },[water,size.width,size.height])
  useEffect(()=>()=>{
    water.mesh.dispose()
    water.geometry.dispose()
    water.ripples.dispose()
  },[water])
  return <primitive object={water.mesh} />
}
