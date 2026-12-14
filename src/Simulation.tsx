import { Player } from './player/Player'
import { Course } from './Course'
import { lazy, useRef } from 'react'
import { islandMode, rangeMode, useRuntime } from './runtime'
import { useFrame } from '@react-three/fiber'
import { Physics, RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier'

const Island = lazy(async () => ({ default: (await import('./island/Island')).Island }))

function Probe() {
  const ball = useRef<RapierRigidBody>(null)
  const drop = useRuntime(s => s.drop)
  const sample = useRef({ frames: 0, seconds: 0 })

  useFrame((_, dt) => {
    const counter = sample.current
    counter.frames++
    counter.seconds += dt
    if (ball.current && counter.seconds >= 0.25) {
      useRuntime.setState({
        fps: Math.round(counter.frames / counter.seconds),
        height: Math.max(0, ball.current.translation().y - 0.65),
      })
      counter.frames = counter.seconds = 0
    }
  })

  return (
    <RigidBody key={drop} ref={ball} position={[0, 4, 0]} colliders="ball" restitution={0.68}>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[0.65, 64, 40]} />
        <meshStandardMaterial color="#ff580a" roughness={0.31} />
      </mesh>
    </RigidBody>
  )
}

export function Simulation() {
  return (
    <Physics updatePriority={-1} gravity={[0, -9.81, 0]} timeStep={1 / 60}>
      {islandMode ? <Island /> : <>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[40, 0.1, 40]} position={[0, -0.1, 0]} restitution={0.68} />
        </RigidBody>
        {rangeMode ? <Probe /> : <><Course /><Player /></>}
      </>}
    </Physics>
  )
}
