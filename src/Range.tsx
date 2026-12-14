import { useFrame } from '@react-three/fiber'
import { markers } from './markers'
import { rangeMode } from './runtime'
import { useMemo, useRef } from 'react'
import { DirectionalLight, PlaneGeometry } from 'three'

// A decorative, faceted backdrop beyond the flat test range.
function Ridge({ depth, color, phase }: { depth: number, color: string, phase: number }) {
  const geometry = useMemo(() => {
    const plane = new PlaneGeometry(220, 1, 100, 6)
    const points = plane.attributes.position
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i)
      const t = points.getY(i) + 0.5
      const peak = 10 + 5 * Math.sin(x * 0.12 + phase) + 2 * Math.sin(x * 0.37) + Math.cos(x * 2)
      points.setXYZ(i, x, t * 0.79 * peak - 2, (1 - t) * 16 + Math.sin(i * 32))
    }
    plane.computeVertexNormals()
    return plane
  }, [phase])
  return (
    <mesh geometry={geometry} position={[0, 0, -depth]}>
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  )
}

function Marker({ x, z }: { x: number, z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow position-y={0.08}>
        <cylinderGeometry args={[0.24, 0.31, 0.16, 8]} />
        <meshStandardMaterial color="#203334" />
      </mesh>
      {['#304346', '#ff621c', '#ffffff', '#ff621c'].map((color, i) => (
        <mesh key={i} castShadow position-y={0.31 + i * 0.3}>
          <cylinderGeometry args={[0.09, 0.09, 0.3, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
    </group>
  )
}

export function Range() {
  const sun = useRef<DirectionalLight>(null)
  useFrame(({ camera }) => {
    if (rangeMode || !sun.current) return
    const light = sun.current
    const x = Math.round(camera.position.x)
    const z = Math.round(camera.position.z)
    light.position.set(x - 8, 9, z - 4)
    light.target.position.set(x, 0, z)
    light.target.updateMatrixWorld()
  })
  return (
    <>
      <fog attach="fog" args={['#e4f1f0', 10, 92]} />
      <hemisphereLight args={['#e3f6ff', '#edd4b6', 1.55]} />
      <directionalLight ref={sun} position={[-8, 9, -4]} intensity={2.3} castShadow
        shadow-mapSize={[2048, 2048]} shadow-normalBias={0.015}
        shadow-camera-left={-12} shadow-camera-right={12}
        shadow-camera-top={12} shadow-camera-bottom={-12} />
      <Ridge depth={72} phase={2} color="#7795a6" />
      <Ridge depth={rangeMode ? 51 : 60} phase={-1} color="#507a79" />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#c0c4ba" />
      </mesh>
      <gridHelper args={[80, 80, '#818e88', '#98a39e']} position-y={0.003} />
      {[0.98, 1.92, 2.04].map(r => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.008}>
          <ringGeometry args={[r, r + 0.045, 128]} />
          <meshBasicMaterial color="white" />
        </mesh>
      ))}
      {markers.map(({ x, z }) => <Marker key={x} x={x} z={z} />)}
    </>
  )
}
