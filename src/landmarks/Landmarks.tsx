import { record } from '../journal/progress'
import { useMemo,useEffect,useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { Vector3, Mesh, Points, type Material, type Texture } from 'three'
import { useRuntime } from '../runtime'
import type { Targets } from '../interaction/targets'
import type { Atmosphere } from '../island/atmosphere'
import { Workshop } from './workshop'
import { palette } from './materials'
import { sites } from './sites'
import { gate, grotto } from './stonework'
import { camp, spire, wreck } from './trail'
import { falls } from './falls'

const build={gate,grotto,camp,spire,wreck,falls}
interface Props {
  height:(x:number,z:number)=>number
  rock:Texture[]
  targets:Targets
  atmosphere:Atmosphere
  focus?:Vector3
}
export function Landmarks({height,rock,targets,atmosphere,focus}:Props){
  const {rapier,world}=useRapier()
  const materials=useMemo(()=>palette(rock),[rock])
  const places=useMemo(()=>sites.map(site=>{
    const b=new Workshop(site,height,materials)
    build[site.id](b)
    b.finish()
    return b
  }),[height,materials])
  useEffect(()=>{
    const clean=places.map(({site,base,structure,features})=>{
      const body=world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(site.x,base,site.z))
      function collider(vertices:number[]){
        const indices=Uint32Array.from({length:vertices.length/3},(_,i)=>i)
        return world.createCollider(rapier.ColliderDesc.trimesh(new Float32Array(vertices),indices),body)
      }
      collider(structure)
      const remove=features.map(({vertices,anchor})=>targets.register(collider(vertices),{
        site:site.id,name:site.name,action:site.verb,range:2.6,
        anchor:new Vector3(site.x+anchor[0],base+anchor[1],site.z+anchor[2]),
        activate:()=>({message:site.text,sound:site.id==='falls'||site.id==='camp'?'leaves':'stone'}),
      }))
      return ()=>{remove.forEach(fn=>fn());world.removeRigidBody(body)}
    })
    return ()=>clean.forEach(f=>f())
  },[places,targets,rapier,world])

  useEffect(()=>()=> {
    const owned=new Set<Material>(Object.values(materials))
    for(const {group} of places)group.traverse(part=>{
      if(part instanceof Mesh||part instanceof Points){
        part.geometry.dispose()
        owned.add(part.material)
      }
    })
    // The rock maps are shared with the island and owned by the loader.
    owned.forEach(material=>material.dispose())
    materials.wood.map?.dispose()
    materials.cloth.map?.dispose()
  },[places,materials])

  // Record arrivals only during gameplay, never from a survey camera.
  const nearby=useRef<Workshop|null>(null)
  useEffect(()=>()=>useRuntime.setState({locationName:''}),[])
  useFrame(({camera})=>{
    for(const place of places){
      const distanceSq=place.group.position.distanceToSquared(focus??camera.position)
      if(!focus && !nearby.current && distanceSq<17*17){
        record(place.site.id)
        nearby.current=place
        useRuntime.setState({locationName:place.site.name})
      }else if(nearby.current===place && distanceSq>24*24){
        nearby.current=null
        useRuntime.setState({locationName:''})
      }
      place.group.visible=distanceSq<190*190
      if(place.update && place.group.visible)place.update(atmosphere.uniforms.cycle.value.w,distanceSq)
    }
  })
  return <>{places.map(({group})=><primitive key={group.name} object={group} dispose={null}/>)}</>
}
