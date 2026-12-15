import type { PlayerSnapshot } from '../wildlife/types'
import {trackPlayer} from '../map/player'
import { useEffect, useMemo, useRef } from 'react'
import { Group, MathUtils, Vector3, type Vector4 } from 'three'
import { useFrame } from '@react-three/fiber'
import {
  CapsuleCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody,
} from '@react-three/rapier'
import { useRuntime } from '../runtime'
import { FollowCamera } from './camera'
import { Explorer } from './Explorer'
import { useControls } from './input'

import { useCharacter } from './CharacterModel'
import { useInteractions } from '../interaction/useInteractions'
import type { Targets } from '../interaction/targets'
import type { Surface } from './foley'

interface PlayerProps {
  targets?: Targets
  surfaceAt?: (x:number,z:number,y:number,slope:number)=>Surface
  spawn?: [number,number,number]
  waterLevel?: number
  snapshot?: PlayerSnapshot
  wake?: Vector4
  swimmingAt?: (x:number,z:number,depth:number) => number
}

export function Player({ spawn = [0,0.92,0], waterLevel, wake, snapshot, swimmingAt, surfaceAt, targets }: PlayerProps) {
  const body = useRef<RapierRigidBody>(null)
  const anchor = useRef<Group>(null)
  const { world, rapier } = useRapier()
  const input = useControls()
  const character = useCharacter()
  const gesture=character.animator.gesture
  const interact = useInteractions(gesture,targets)
  const cameraRig = useMemo(() => new FollowCamera(rapier), [rapier])
  const probe = useMemo(()=>new rapier.Ray({x:0,y:0,z:0},{x:0,y:-1,z:0}),[rapier])
  const motion = useMemo(() => ({
    grounded: false, swimming: 0, facing: 0, speed: 0, velocity: new Vector3(),
    target: new Vector3(), next: new Vector3(), position: new Vector3(),
    frames: 0, elapsed: 0,
    ground(x:number,z:number,y:number) {
      probe.origin.x=x
      probe.origin.y=y-.4
      probe.origin.z=z
      const hit=world.castRayAndGetNormal(probe,1.2,false,undefined,undefined,undefined,body.current??undefined)
      const height=hit ? probe.origin.y-hit.timeOfImpact : y-.9
      const slope=hit ? 1-hit.normal.y : 0
      const surface=surfaceAt && hit?.collider.shapeType()===rapier.ShapeType.TriMesh ?
        surfaceAt(x,z,height,slope) : 'stone' as const
      return {height,slope,surface}
    },
  }), [world,probe,rapier,surfaceAt])
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  useEffect(() => {
    const control = world.createCharacterController(0.01)
    control.enableSnapToGround(0.18)
    control.setMaxSlopeClimbAngle(Math.PI / 4)
    control.setMinSlopeSlideAngle(Math.PI / 4)
    controller.current = control
    return () => {
      controller.current = null
      world.removeCharacterController(control)
    }
  }, [world])

  useBeforePhysicsStep(() => {
    const player = body.current
    const control = controller.current
    if (!player || !control || !player.numColliders()) return
    const dt = world.timestep
    const { velocity, target, next } = motion
    const held = input.held
    const x = gesture.locked ? 0 : Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'))
    const z = gesture.locked ? 0 : Number(held.has('KeyS') || held.has('ArrowDown')) - Number(held.has('KeyW') || held.has('ArrowUp'))
    const pos = player.translation()
    const immersion = swimmingAt && waterLevel!==undefined ? swimmingAt(pos.x,pos.z,waterLevel+.91-pos.y) : 0
    motion.swimming = MathUtils.damp(motion.swimming,immersion,7,dt)
    const running = held.has('ShiftLeft') || held.has('ShiftRight')
    const speed = MathUtils.lerp(running ? 6 : 3,running ? 3.3 : 2,motion.swimming)
    const yaw = cameraRig.yaw
    target.set(x * Math.cos(yaw) + z * Math.sin(yaw), 0, z * Math.cos(yaw) - x * Math.sin(yaw))
      .normalize().multiplyScalar(speed)
    if (x || z) motion.facing = Math.atan2(-target.x, -target.z)
    if(gesture.target && gesture.locked){
      const dx=gesture.target.anchor.x-pos.x,dz=gesture.target.anchor.z-pos.z
      const distance=Math.hypot(dx,dz)
      if(distance>.08)motion.facing=Math.atan2(-dx,-dz)
      const clearance=gesture.pickup?.clearance ?? 0
      if(gesture.approach>0 && distance>clearance){
        target.set(dx,0,dz).normalize().multiplyScalar(Math.min(2.55,(distance-clearance)*9))
      }
    }
    const response = motion.grounded ? 16 : 5
    velocity.x = MathUtils.damp(velocity.x, target.x, response, dt)
    velocity.z = MathUtils.damp(velocity.z, target.z, response, dt)
    if (motion.grounded) velocity.y = input.jump && !gesture.locked ? 7.2 : 0
    input.jump = false
    velocity.y -= 19 * dt

    control.computeColliderMovement(player.collider(0), next.copy(velocity).multiplyScalar(dt))
    const delta = control.computedMovement()
    motion.grounded = control.computedGrounded() && velocity.y <= 0
    motion.speed = Math.hypot(delta.x, delta.z) / dt
    // Downward ground probing projects a small sideways displacement onto slopes.
    // Hold only at rest on walkable ground, never during jumps or steep slides.
    if (!x && !z && motion.grounded && motion.speed<.21 && Math.hypot(velocity.x,velocity.z)<.015 &&
        (control.computedCollision(0)?.normal1.y ?? 0) >= Math.SQRT1_2) {
      motion.speed=0
      next.copy(pos)
    } else {
      next.set(pos.x + delta.x, pos.y + delta.y, pos.z + delta.z)
    }
    if (snapshot) {
      snapshot.velocity.x = (next.x-pos.x)/dt
      snapshot.velocity.y = (next.y-pos.y)/dt
      snapshot.velocity.z = (next.z-pos.z)/dt
    }
    player.setNextKinematicTranslation(next)
  })

  useFrame(({ camera, gl }, dt) => {
    if (!anchor.current || !body.current) return
    const pos = anchor.current.getWorldPosition(motion.position)
    if (snapshot) {
      Object.assign(snapshot.position,pos)
      snapshot.grounded = motion.grounded
      snapshot.swimming = motion.swimming
      snapshot.speed = motion.speed
    }
    trackPlayer?.(pos.x,pos.z,character.animator.heading)
    if (wake) {
      const strength = pos.y < .91+(waterLevel ?? 0) ? Math.min(1,motion.speed/2) : 0
      wake.set(pos.x,pos.y,pos.z,MathUtils.damp(wake.w,strength,6,dt))
    }
    cameraRig.update(camera, pos, input, world, body.current, dt, waterLevel)
    character.animator.audio.ambience?.update(pos,cameraRig.yaw,useRuntime.getState().minute)
    // Keep the view clear when a wall leaves no room behind the character.
    anchor.current.visible = cameraRig.distance > 0.65
    interact(body.current,pos,camera,anchor.current.visible && motion.grounded && motion.swimming<.4,character.animator.audio,dt)
    motion.frames++
    motion.elapsed += dt
    if (motion.elapsed >= 0.1) {
      useRuntime.setState({
        fps: Math.round(motion.frames / motion.elapsed),
        height: Math.max(0, pos.y - 0.91),
      })
      if (import.meta.env.DEV) {
        gl.domElement.dataset.motion = JSON.stringify({
          x: pos.x, y: pos.y, z: pos.z, swimming: motion.swimming, wake: wake?.w, speed: motion.speed, grounded: motion.grounded,
          yaw: cameraRig.yaw, pitch: cameraRig.pitch, distance: cameraRig.distance,
          calls: gl.info.render.calls, triangles: gl.info.render.triangles, cameraY: camera.position.y, cameraX: camera.position.x, cameraZ: camera.position.z, visible: anchor.current.visible,
        })
      }
      motion.frames = motion.elapsed = 0
    }
  })

  return (
    <RigidBody ref={body} type="kinematicPosition" position={spawn} colliders={false}>
      <CapsuleCollider args={[0.55, 0.35]} />
      <group ref={anchor}><Explorer motion={motion} character={character} /></group>
    </RigidBody>
  )
}
