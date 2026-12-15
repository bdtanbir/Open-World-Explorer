import { test,expect } from '@playwright/test'
import { Bone,Quaternion,Vector3 } from 'three'
import { FlightAnimator } from '../src/wildlife/flightAnimation'
import { agile,broad,instrument } from '../src/wildlife/flightFixtures'
import type { FlightPose } from '../src/wildlife/flightTypes'

function pose():FlightPose{
  return {position:new Vector3(1,3,5),normal:new Vector3(0,1,0),yaw:.4,pitch:.2,
    state:'powered',phase:.2,bank:.2,effort:1,feet:0,speed:4,spread:1}
}

test('both articulated fixtures animate independently without driving displacement',()=>{
  for(const profile of [agile,broad]){
    const a=instrument(profile),b=instrument(profile)
    const p=pose()
    a.visual.update(p,.05,'near',2,false)
    const bones=a.root.getObjectsByProperty('isBone',true)
    const other=b.root.getObjectsByProperty('isBone',true)
    expect(bones.length).toBe(14)
    const previous=bones.map(v=>v.quaternion.clone())
    p.phase+=.35
    a.animator.update(p,.05)
    expect(bones.filter((v,i)=>v.quaternion.angleTo(previous[i])>.01).length).toBeGreaterThanOrEqual(7)
    expect(other.every(v=>v.quaternion.equals(new Quaternion()))).toBeTruthy()
    expect(a.root.position.equals(p.position)).toBeTruthy()
    p.state='glide'
    p.effort=0
    a.animator.update(p,.05)
    const gliding=bones.map(v=>v.quaternion.clone())
    p.phase+=.25
    a.animator.update(p,.05)
    expect(bones.every((v,i)=>v.quaternion.angleTo(gliding[i])<1e-6)).toBeTruthy()
    a.visual.update(p,.05,'mid',31,true)
    expect(a.root.visible).toBeFalsy()
    a.visual.update(p,.05,'dormant',90,false)
    expect(a.root.visible).toBeFalsy()
    a.visual.update(p,.05,'near',5,true)
    expect(a.root.visible).toBeTruthy()
    a.dispose()
    b.dispose()
  }
})

test('invalid wing mappings fail early and bind rotations survive repeated samples',()=>{
  const wing=():[Bone,Bone,Bone,Bone]=>[new Bone(),new Bone(),new Bone(),new Bone()]
  const left=wing(),right=wing()
  left[0].rotation.x=.4
  const bindings={body:new Bone(),head:new Bone(),tail:new Bone(),fan:new Bone(),left,right,feet:[new Bone(),new Bone()] as [Bone,Bone]}
  expect(()=>new FlightAnimator({...bindings,right:left})).toThrow()
  const animator=new FlightAnimator(bindings)
  const p=pose()
  animator.update(p,.05)
  const q=left[0].quaternion.clone()
  for(let i=0;i<100;i++)animator.update(p,.05)
  expect(left[0].quaternion.angleTo(q)).toBeLessThan(.00001)
  p.state='flare'
  animator.update(p,.05)
  expect(bindings.fan.scale.x).toBeGreaterThan(1)
})
