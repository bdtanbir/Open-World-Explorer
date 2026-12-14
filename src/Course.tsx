import { markers } from './markers'
import { CylinderCollider, RigidBody } from '@react-three/rapier'

type XYZ = [number, number, number]

function Block({ position, size, tilt = 0, color = '#537178' }: {
  position: XYZ, size: XYZ, tilt?: number, color?: string
}) {
  return (
    <mesh position={position} rotation-x={tilt} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

export function Course() {
  return (
    <RigidBody type="fixed" colliders="cuboid">
      {markers.map(({ x, z }) => (
        <CylinderCollider key={x} args={[0.68, 0.16]} position={[x, 0.68, z]} />
      ))}
      <Block position={[0, 0.65, -7]} size={[4, 0.3, Math.sqrt(38.56)]} tilt={Math.atan2(1.6, 6)} color="#d59a64" />
      <Block position={[0, 0.8, -12]} size={[6, 1.6, 4]} />
      <Block position={[5, 1.6, 0]} size={[1, 3.2, 6]} />
      <Block position={[-5, 0.4, 0]} size={[2, 0.8, 3]} color="#d59a64" />
      {[-1, 1].map(side => (
        <group key={side}>
          <Block position={[side * 39.8, 1, 0]} size={[0.4, 2, 80]} />
          <Block position={[0, 1, side * 39.8]} size={[80, 2, 0.4]} />
        </group>
      ))}
    </RigidBody>
  )
}
