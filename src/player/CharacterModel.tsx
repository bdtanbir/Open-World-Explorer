import { useMemo } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Locomotion } from './locomotion'

export function useCharacter() {
  const { scene, animations } = useLoader(GLTFLoader, '/assets/characters/rowan.glb')
  return useMemo(() => {
    const model = clone(scene)
    model.traverse(part => {
      if (part instanceof Mesh) {
        part.castShadow = true
        part.receiveShadow = true
        // Animated extremities can extend beyond the bind-pose bounds.
        part.frustumCulled = false
      }
    })
    return { model, animator: new Locomotion(model,animations) }
  }, [scene,animations])
}

export function CharacterModel() {
  const { model, animator } = useCharacter()
  const idle=useMemo(()=>({position:new Vector3(),velocity:new Vector3(),speed:0,grounded:true,facing:0,swimming:0}),[])
  useFrame(({gl},dt)=>{
    animator.update(idle,dt)
    gl.domElement.dataset.blink=String(animator.face.blink)
  })
  return <primitive object={model} dispose={null} />
}
