import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Vector3 } from 'three'
import type { Targets } from '../interaction/targets'
import { discoveries } from './finds'

type Find=typeof discoveries[number]
const gold='#ffbd49'
function Model({id}:{id:Find['id']}){
  return <>
    {id==='book' || id==='chest' ? <group rotation={[id==='book'?.76:0,-.28,0]}>
      <mesh>
        <boxGeometry args={[.56,id==='book'?.66:.42,id==='book'?.12:.4]}/>
        <meshStandardMaterial color={id==='book'?'#fff1be':'#803316'}/>
      </mesh>
      {id==='book' && [-1,1].map(side=><mesh key={side} position={[0,0,side*.076]}>
        <boxGeometry args={[.6,.7,.035]}/><meshStandardMaterial color="#b43526"/>
      </mesh>)}
      {[-1,1].map(side=><mesh key={side} position={[side*.21,0,0]}>
        <boxGeometry args={[.058,id==='book'?.71:.44,id==='book'?.198:.42]}/>
        <meshStandardMaterial color={gold}/>
      </mesh>)}
      <mesh position={[0,0,id==='book'?.1:.21]} rotation={[0,0,Math.PI/4]}>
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
  const anchor=useMemo(()=>new Vector3(x,height(x,z)+.64,z),[height,x,z])
  const group=useRef<Group>(null!)
  const sparks=useRef<Group>(null!)
  const collected=useRef(false)
  const started=useRef(0)
  useEffect(()=>{
    try { if(localStorage.getItem(key)==='1')collected.current=true } catch { /* session only */ }
    if(collected.current)return
    return targets.registerPoint({
      name,action:'Collect',anchor,range:id==='crystal' ? 1.3 : 2.35,available:()=>!collected.current,
      activate:()=>{
        collected.current=true
        started.current=performance.now()
        try { localStorage.setItem(key,'1') } catch { /* session only */ }
        return {message:note,sound:'discovery'}
      },
    })
  },[targets,anchor,key,name,note])
  useFrame(({camera,clock})=>{
    const g=group.current
    const p=collected.current ? started.current ? Math.min(1,(performance.now()-started.current)/850) : 1 : 0
    g.visible=p<1 && camera.position.distanceToSquared(anchor)<55**2
    if(!g.visible)return
    const t=clock.elapsedTime
    g.position.y=anchor.y+.055*Math.sin(2*t)+1.45*p
    g.rotation.y=.38*Math.sin(t)+p*p*6.28
    g.scale.setScalar(1+.18*Math.sin(p*Math.PI)-p**4)
    sparks.current.children.forEach((spark,i)=>{
      const a=t+i*2.4,r=.4+p*.48
      spark.position.set(r*Math.cos(a),.36*Math.sin(a*1.5)+.15,r*Math.sin(a))
      spark.scale.setScalar(.024+.018*Math.sin(4*t+i)+p*.05)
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
