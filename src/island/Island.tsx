import {WaterWakes} from './waterWakes'
import {createWaterSampler} from './waterSurface'
import { Wildlife } from '../wildlife/Wildlife'
import { createPlayerSnapshot } from '../wildlife/types'
import {useMapSource} from '../map/source'
import { Discoveries } from './Discoveries'
import { starts } from './starts'
import { Landmarks } from '../landmarks/Landmarks'
import { sheltered } from '../landmarks/sites'
import { Targets } from '../interaction/targets'
import { sceneryInteraction } from './interactions'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera, Vector3, Vector4 } from 'three'
import { RigidBody, TrimeshCollider, CuboidCollider, useRapier } from '@react-three/rapier'
import { Player } from '../player/Player'
import { generateTerrain, extent, footSurface } from './terrain'
import { vegetationMaterials } from './foliage'
import { scenery } from './scenery'
import { useGroundMaterials } from './materials'
import { createAtmosphere } from './atmosphere'
import { Lighting } from './Lighting'
import { Sky } from './Sky'
import { swimWeight } from './waterSurface'
import { Water } from './Water'

const groveFocus = new Vector3(60,11.32,79)

// Development-only fixed viewpoints for visual regression captures.
const views = {
  aerial: [new Vector3(87,79,129),new Vector3(13,0,23)],
  grove: [groveFocus,new Vector3(58,10.8,69)],
  ocean: [new Vector3(-28,32,244),new Vector3(4,0,185)],
  swell: [new Vector3(14,2.7,216),new Vector3(-8,.15,236)],
  shoreline: [new Vector3(-6,2.1,183),new Vector3(10,0,198)],
  stream: [new Vector3(11,2.65,133),new Vector3(8,1.1,115)],
  lakeside: [new Vector3(-2,1.8,42),new Vector3(7,3,-10)],
}

function Survey({ view, landscape }: { view: Vector3[], landscape: ReturnType<typeof scenery> }) {
  const still = new URLSearchParams(location.search).has('still')
  const lens = useMemo(() => {
    const camera = new PerspectiveCamera(56,1,.1,1000)
    camera.position.copy(view[0])
    camera.lookAt(view[1])
    return camera
  },[view])
  useFrame(({gl,scene,size},dt) => {
    lens.aspect = size.width/size.height
    lens.updateProjectionMatrix()
    landscape.update(lens.position,still ? 0 : dt)
    gl.render(scene,lens)
  },1)
  return null
}

export function Island() {
  const atmosphere = useMemo(createAtmosphere,[])
  const player = useMemo(createPlayerSnapshot,[])
  const walker = useMemo(()=>new Vector4(0,0,0,0),[])
  const materials = useGroundMaterials()
  const foliage = useMemo(vegetationMaterials,[])
  const {terrain, landscape} = useMemo(() => {
    const terrain = generateTerrain()
    const scene = scenery(terrain.height,materials.boulder,foliage)
    // Bake soft contact shading into the ground beyond the dynamic shadow radius.
    for (const {x,z,tree,radius} of scene.solids) {
      terrain.shade(x,z,tree ? 3.65 : radius*1.8,tree)
    }
    const {position,biome,color}=terrain.geometry.attributes
    for(let i=0;i<position.count;i++){
      if(!sheltered(position.getX(i),position.getZ(i)))continue
      biome.setZ(i,1)
      color.setXYZ(i,.48,.48,.48)
    }
    return {terrain, landscape: scene}
  },[materials,foliage])

  const wakes=useMemo(()=>new WaterWakes(),[])
  const water=useMemo(()=>createWaterSampler(terrain.height,()=>atmosphere.uniforms.cycle.value.w),[terrain,atmosphere])
  useFrame((_,dt)=>wakes.advance(dt))
  const { rapier, world } = useRapier()
  const targets=useMemo(()=>new Targets(rapier),[rapier])
  useEffect(() => {
    // Create static colliders in bulk, avoiding a React component per instance.
    const body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
    const vertex = new Vector3()
    const points = landscape.rock.attributes.position
    const unregister: Array<()=>void>=[]
    for (const solid of landscape.solids) {
      const { x,y,z,radius,tree }=solid
      let collider
      if (tree) {
        const half = 2.3*radius/0.27
        collider=world.createCollider(rapier.ColliderDesc.cylinder(half,radius).setTranslation(x,y+half-0.4,z),body)
      } else {
        const hull = new Float32Array(points.count*3)
        for (let i = 0; i < points.count; i++) vertex.fromBufferAttribute(points,i).multiplyScalar(radius).toArray(hull,i*3)
        const shape = rapier.ColliderDesc.convexHull(hull)
        if (shape) collider=world.createCollider(shape.setTranslation(x,y,z),body)
      }
      if(collider)unregister.push(targets.register(collider,sceneryInteraction(solid)))
    }
    return () => {
      for(const remove of unregister)remove()
      world.removeRigidBody(body)
    }
  },[world,rapier,landscape,targets])

  const site = import.meta.env.DEV ? new URLSearchParams(location.search).get('site') : null
  const survey = site && Object.hasOwn(views,site) ? views[site as keyof typeof views] : undefined
  useFrame(({camera},dt) => {
    if (!survey) landscape.update(camera.position,dt)
  })
  useEffect(()=>{
    if(survey)return
    useMapSource.setState({height:terrain.height,source:{
      positions:terrain.positions,extent,solids:landscape.solids,
      biome:terrain.geometry.attributes.biome.array as Float32Array,
    }})
    return ()=>useMapSource.setState({height:undefined,source:undefined})
  },[terrain,landscape,survey])
  const [x,z] = survey ? starts.forest
    : site==='dragonfly' ? [-2.5,97.5]
    : site==='butterfly' ? [-6.5,141]
    : site==='trout' ? [-2,104]
    : site==='ducks' ? [100,85]
    : site==='gulls' ? [38,-194]
    : site && Object.hasOwn(starts,site) ? starts[site] : starts.river
  return <>
    {survey && <Survey view={survey} landscape={landscape} />}
    <Sky atmosphere={atmosphere} />
    <Lighting atmosphere={atmosphere} focus={survey?.[0]} />
    <mesh geometry={terrain.geometry} material={materials.ground} castShadow receiveShadow />
    <primitive object={landscape.group} />
    <Discoveries height={terrain.height} targets={targets} />
    <Landmarks height={terrain.height} rock={materials.rock} targets={targets} atmosphere={atmosphere} focus={survey?.[0]} />
    <Water wakes={wakes} walker={walker} atmosphere={atmosphere} positions={terrain.positions} indices={terrain.indices} />
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider args={[terrain.positions,terrain.indices]} />
      {[-1,1].map(side => <group key={side}>
        <CuboidCollider args={[1,4,extent]} position={[side*(extent-2),0,0]} />
        <CuboidCollider args={[extent,4,1]} position={[0,0,side*(extent-2)]} />
      </group>)}
    </RigidBody>
    <Player snapshot={survey ? undefined : player} targets={survey ? undefined : targets} surfaceAt={footSurface} swimmingAt={swimWeight} wake={walker} waterLevel={0} spawn={[x,terrain.height(x,z)+1.05,z]} />
    {!survey && <Wildlife plants={landscape.group} wind={foliage.wind} water={water} wakes={wakes} height={terrain.height} solids={landscape.solids} player={player} />}
  </>
}
