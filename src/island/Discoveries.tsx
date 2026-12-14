import { record, useProgress } from '../journal/progress'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Vector3 } from 'three'
import type { Targets } from '../interaction/targets'
import { discoveries } from './finds'

type Find=typeof discoveries[number]
const gold='#ffbd49'
function Journal(){
  return <group name="binding">
    {[0,1].map(cover=><group key={cover} name={cover?'cover':'back'} scale-z={cover?-1:1}>
      <mesh position={[.145,0,.04]}>
        <boxGeometry args={[.3,.42,.018]}/><meshStandardMaterial color="#a92c1d"/>
      </mesh>
      <mesh position={[.145,0,.017]}>
        <boxGeometry args={[.278,.395,.03]}/><meshStandardMaterial color="#ffebb5"/>
      </mesh>
      <mesh position={[.145,0,.052]} rotation-z={Math.PI/4}>
        <boxGeometry args={[.09,.09,.01]}/><meshStandardMaterial color={gold}/>
      </mesh>
      {Array.from({length:8},(_,i)=><mesh key={i} position={[.14,.135-i*.036,0]}>
        <boxGeometry args={[i%3===0?.13:.2,.008,.005]}/><meshBasicMaterial color="#8c6040"/>
      </mesh>)}
    </group>)}
  </group>
}

function Model({id}:{id:Find['id']}){
  if(id==='book')return <Journal/>
  return <>
    {id==='chest' ? <group>
      <mesh>
        <boxGeometry args={[.56,.42,.4]}/>
        <meshStandardMaterial color="#803316"/>
      </mesh>
      {[-1,1].map(side=><mesh key={side} position={[side*.21,0,0]}>
        <boxGeometry args={[.058,.44,.42]}/>
        <meshStandardMaterial color={gold}/>
      </mesh>)}
      <mesh position={[0,0,.21]} rotation={[0,0,Math.PI/4]}>
        <boxGeometry args={[.16,.16,.04]}/><meshStandardMaterial color={gold}/>
      </mesh>
    </group> : id==='crystal' ? <group>
      {[-1,0,1].map(side=><mesh key={side} position={[side*.14,-Math.abs(side)*.12,0]}
        rotation={[0,.35,-side*.45]} scale={[side ? .63 : 1,side ? 1.2 : 2,side ? .63 : 1]}>
        <octahedronGeometry args={[.19]}/><meshStandardMaterial color="#70fff6" emissive="#078796" flatShading/>
      </mesh>)}
    </group> : <group>
      <mesh><torusGeometry args={[.25,.036,8,32]}/><meshStandardMaterial color={gold}/></mesh>
      {Array.from({length:id==='sun'?4:2},(_,i)=><mesh key={i} rotation={[0,0,i*Math.PI/(id==='sun'?4:2)]} scale={[.07,.35,.055]}>
        <octahedronGeometry/><meshStandardMaterial color={gold} emissive="#884211"/>
      </mesh>)}
      <mesh position={[0,0,.05]}><icosahedronGeometry args={[.11]}/>
        <meshStandardMaterial color={id==='sun'?'#fa4921':'#12c5da'} emissive="#572810"/>
      </mesh>
    </group>}
  </>
}

interface Props {height:(x:number,z:number)=>number, targets:Targets}
function Pickup({item,height,targets}:Props & {item:Find}){
  const {x,z,id,name,note}=item
  const key='island.discovery.'+id
  const low=id==='book' || id==='sun'
  const anchor=useMemo(()=>new Vector3(x,height(x,z)+(low ? .39 : .64),z),[height,x,z,low])
  const group=useRef<Group>(null!)
  const sparks=useRef<Group>(null!)
  const collected=()=>useProgress.getState().found.has(id)
  const pickup=useRef({
    object:null! as Group,book:id==='book',low,busy:false,
    // Keep the raised pendant clear of the lookout railing.
    clearance:id==='star' ? 1.1 : .56,
    width:id==='crystal' ? .245 : .29,
  })
  useEffect(()=>{
    try { if(localStorage.getItem(key)==='1')record(id) } catch { /* session only */ }
    if(collected())return
    pickup.current.object=group.current
    return targets.registerPoint({
      pickup:pickup.current,
      name,action:'Collect',anchor,range:id==='crystal' ? 1.3 : 2.35,available:()=>!collected(),
      activate:()=>{
        record(id)
        try { localStorage.setItem(key,'1') } catch { /* session only */ }
        return {message:note,sound:'discovery'}
      },
    })
  },[targets,anchor,key,name,note])
  useFrame(({camera,clock})=>{
    const g=group.current
    sparks.current.visible=!pickup.current.busy
    if(pickup.current.busy)return
    g.visible=!collected() && camera.position.distanceToSquared(anchor)<55**2
    if(!g.visible)return
    const t=clock.elapsedTime
    g.position.y=anchor.y+.055*Math.sin(2*t)
    g.rotation.y=.38*Math.sin(t)
    if(id==='book'){
      g.rotation.y+=.45
      g.scale.setScalar(1.5)
      g.getObjectByName('binding')!.position.x=-.145
      g.getObjectByName('cover')!.rotation.y=0
    }
    sparks.current.children.forEach((spark,i)=>{
      const a=t+i*2.4,r=.4
      spark.position.set(r*Math.cos(a),.36*Math.sin(a*1.5)+.15,r*Math.sin(a))
      spark.scale.setScalar(.024+.018*Math.sin(4*t+i))
    })
  })
  return <group ref={group} position={anchor} visible={false}>
    <Model id={id}/>
    <group ref={sparks}>
      {Array.from({length:7},(_,i)=><mesh key={i}>
        <octahedronGeometry args={[1]}/><meshBasicMaterial color="#fff3a2" toneMapped={false}/>
      </mesh>)}
    </group>
  </group>
}

export function Discoveries(props:Props){
  return <>{discoveries.map(item=><Pickup key={item.id} item={item} {...props}/>)}</>
}
