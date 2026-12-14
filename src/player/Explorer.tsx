import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import type { useCharacter } from './CharacterModel'
import type { Motion } from './locomotion'

export function Explorer({ motion, character }: { motion: Motion, character: ReturnType<typeof useCharacter> }) {
  const root = useRef<Group>(null)
  const pose = useRef<Group>(null)
  const { model, animator } = character
  useEffect(()=>animator.audio.listen(),[animator])
  useFrame(({gl}, dt) => {
    if (!root.current || !pose.current) return
    animator.update(motion,dt)
    root.current.rotation.y=animator.heading
    const pitch = motion.swimming * (.65 + .47 * Math.min(1, motion.speed / 2))
    pose.current.rotation.x = -pitch
    pose.current.position.set(0, -.9 * Math.cos(pitch) - (.36 + .105 * Math.min(1,motion.speed/2)) * motion.swimming, .9 * Math.sin(pitch))
    animator.applyGesture(model)
    if(import.meta.env.DEV){
      const {state,heading,face,audio}=animator
      gl.domElement.dataset.actor=JSON.stringify({gesture:animator.gesture.phase,gripError:animator.gesture.error,state,heading,blink:face.blink,smile:face.smile,
        surface:audio.surface,cue:audio.cue,count:audio.count})
    }
  })

  return (
    <group ref={root}>
      <group ref={pose} position-y={-.9}>
        <primitive object={model} rotation-y={Math.PI} dispose={null} />
      </group>
    </group>
  )
}
