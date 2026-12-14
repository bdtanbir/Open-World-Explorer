import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { CharacterModel } from './CharacterModel'

const angles: Record<string, number> = {
  front: 0, side: Math.PI / 2, back: Math.PI, face: 0, profile: Math.PI / 2,
  portrait: -0.32, threequarter: -0.58,
}

export default function Studio() {
  const view = new URLSearchParams(location.search).get('model') ?? 'front'
  const close = ['face','profile','portrait'].includes(view)
  const y = close ? 1.579 : .908
  return (
    <div style={{position:'fixed',inset:0,background:'radial-gradient(ellipse at 50% 46%,#657679,#263037 72%,#182126)'}}>
      <Canvas shadows="percentage" dpr={1} gl={{ antialias:true, alpha:true }}
        camera={{ rotation:[0,0,0], position:[0,y,close ? 1.13 : 4.88], near:.02,far:20,fov:close ? 24 : 23.7 }}>
        <hemisphereLight args={['#fffbf3','#ebcebd',1.55]} />
        <directionalLight position={[-2,3.4,3.3]} color="#fff0dc" intensity={2.12}
          castShadow shadow-mapSize={[2048,2048]} shadow-normalBias={.0012}
          shadow-bias={-.00012} shadow-radius={3} shadow-camera-far={10}
          shadow-camera-left={-1.4} shadow-camera-right={1.4} shadow-camera-top={2} shadow-camera-bottom={-1} />
        <directionalLight position={[3,2.4,-2]} color="#ccedff" intensity={3.5}/>
        <directionalLight position={[1,1,2]} color="#daeaff" intensity={.48}/>
        <group rotation-y={angles[view] ?? 0}>
          <Suspense fallback={null}><CharacterModel /></Suspense>
        </group>
        <mesh receiveShadow rotation-x={-Math.PI/2} position-y={-.002}>
          <planeGeometry args={[10,10]}/><shadowMaterial opacity={.32}/>
        </mesh>
      </Canvas>
    </div>
  )
}
