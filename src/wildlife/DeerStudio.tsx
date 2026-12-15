import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { DirectionalLight, MathUtils } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DeerAsset, disposeRig } from './rendering'
import type { Posture } from './animation'

const flat=()=>0
const params=new URLSearchParams(location.search)
const view=params.get('view')
const face=view==='face'

// Repeatable animation inspection only. The island never runs this sequence.
function Preview() {
  const scene=useThree(s=>s.scene)
  const light=useRef<DirectionalLight>(null)
  const deer=useRef<ReturnType<DeerAsset['create']> | null>(null)
  const pose=useRef({x:0,y:0,z:0,speed:0,distance:0,heading:0,pitch:0,roll:0})
  const clock=useRef(0)
  useEffect(()=>{
    let disposed=false
    let asset:DeerAsset | undefined
    new GLTFLoader().load('/assets/wildlife/roe.glb',({scene:template})=>{
      asset=new DeerAsset(template)
      if(disposed) return asset.dispose()
      deer.current=asset.create(params.has('doe')?1:0)
      scene.add(deer.current.root)
    })
    return ()=>{
      disposed=true
      if(deer.current){
        deer.current.root.removeFromParent()
        disposeRig(deer.current.root)
        deer.current=null
      }
      asset?.dispose()
    }
  },[scene])
  useFrame(({camera,gl},delta)=>{
    if(!deer.current)return
    const dt=Math.min(delta,.06)
    const p=pose.current
    clock.current+=dt
    const t=clock.current
    const speed=view==='gait' ? t<2?0:t<5?1:t<7?1.6:t<11?3.6:0 : 0
    p.speed=MathUtils.damp(p.speed,speed,3.5,dt)
    p.z+=p.speed*dt
    p.distance+=p.speed*dt
    light.current!.position.z=p.z+4
    light.current!.target.position.z=p.z
    light.current!.target.updateMatrixWorld()
    const posture:Posture=view==='poses' ? t<2?'alert':t<5?'graze':t<8?'drink':t<11?'stand':t<15?'rest':'stand' : 'stand'
    deer.current.animator.update(p,flat,dt,posture)
    const angle=face?.88:view==='gait'?1.45:1.12+.52*Math.sin(t*.56)
    const radius=face?1.15:3.65
    camera.position.set(radius*Math.sin(angle),face?1.04:.82,p.z+(face?.535:.1)+radius*Math.cos(angle))
    camera.lookAt(0,face?.998:.6,p.z+(face?.535:.1))
    gl.domElement.dataset.preview=JSON.stringify({t,speed:p.speed,posture,phase:deer.current.animator.phase})
  })
  return <directionalLight ref={light} position={[3,5,4]} color="#fff0db" intensity={2.55} castShadow
        shadow-mapSize={[2048,2048]} shadow-normalBias={.002} shadow-bias={-.00015}
        shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2}/>
}

export default function DeerStudio() {
  return <div style={{position:'fixed',inset:0,background:'linear-gradient(#3e5759,#9caa9a)'}}>
    <Canvas shadows="percentage" dpr={1} gl={{antialias:true,alpha:true}} camera={{fov:23,near:.02,far:100}}>
      <hemisphereLight args={['#fffbf3','#dbbfa6',1.58]}/>
      <directionalLight position={[-4,2,-1]} color="#ffedc7" intensity={3.2}/>
      <mesh rotation-x={-Math.PI/2} receiveShadow>
        <planeGeometry args={[100,100]}/><shadowMaterial opacity={.4}/>
      </mesh>
      <Preview/>
    </Canvas>
  </div>
}
