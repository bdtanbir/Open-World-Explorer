import { Bone,BoxGeometry,Group,Mesh,MeshStandardMaterial,SphereGeometry,type Object3D } from 'three'
import { FlightAnimator,FlightVisual,type FlightBones } from './flightAnimation'

// Synthetic dimensions for the development studio and motion tests only.
import type { FlightProfile } from './flightTypes'

export const agile:FlightProfile={
  bodyRadius:.105,wingspan:.64,foldedWidth:.23,footDrop:.14,
  cruiseSpeed:3.6,escapeSpeed:5.8,acceleration:6,deceleration:6,climbRate:2.6,
  descentRate:2,turnRate:3.8,turnRadius:.72,maxBank:.8,minClearance:.68,
  wingbeatRate:4.6,glideRatio:6,landingSpeed:.62,perchRadius:.034,launchDistance:1.35
}
export const broad:FlightProfile={
  bodyRadius:.17,wingspan:1.55,foldedWidth:.4,footDrop:.24,
  cruiseSpeed:5.6,escapeSpeed:8,acceleration:4.6,deceleration:4.8,climbRate:3.1,
  descentRate:2.4,turnRate:1.9,turnRadius:2.6,maxBank:.66,minClearance:1.2,
  wingbeatRate:2.4,glideRatio:11,landingSpeed:1.05,perchRadius:.076,launchDistance:2.9
}

// A colour-coded articulated test instrument. No production assets.
export function instrument(profile:FlightProfile){
  const root=new Group()
  const sphere=new SphereGeometry(1,16,10),box=new BoxGeometry()
  const paints=[0x16415a,0xf2f5e9,0x18c5ba,0xff962d].map(color=>
    new MeshStandardMaterial({color,roughness:.55,metalness:.16,emissive:color,emissiveIntensity:.16}))
  function part(parent:Object3D,x:number,y:number,z:number,w:number,h:number,d:number,paint:number,round=false){
    const mesh=new Mesh(round?sphere:box,paints[paint])
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    mesh.castShadow=true
    parent.add(mesh)
    return mesh
  }
  function joint(parent:Object3D,x=0,y=0,z=0){
    const bone=new Bone()
    bone.position.set(x,y,z)
    parent.add(bone)
    return bone
  }
  const body=joint(root),head=joint(body,0,.023,.109)
  part(body,0,0,0,.064,.066,.155,1,true)
  part(body,0,.025,-.01,.065,.052,.112,0,true)
  part(head,0,0,0,.047,.041,.068,3,true)
  part(head,0,.012,.028,.044,.028,.052,0,true)
  const tail=joint(body,0,0,-.103),fan=joint(tail)
  for(let i=-2;i<=2;i++){
    const vane=part(fan,i*.023,0,-.07,.023,.012,.15-Math.abs(i)*.014,i===0?3:2)
    vane.rotation.y=-i*.14
  }
  function wing(s:number):FlightBones['left']{
    const span=profile.wingspan*.5/profile.footDrop*.14-.048
    const shoulder=joint(body,s*.048,.015,.026)
    const upper=joint(shoulder,s*span*.17)
    const fore=joint(upper,s*span*.3)
    const tip=joint(fore,s*span*.29)
    for(const [i,bone] of [shoulder,upper,fore,tip].entries()){
      const width=span*[.17,.30,.29,.24][i]
      part(bone,0,0,0,.014,.014,.014,3,true)
      part(bone,s*width*.5,0,.012,width,.021,.035,0)
      for(let k=0;k<3;k++){
        const depth=.116-i*.012-k*.006
        const vane=part(bone,s*width*(k+.5)/3,-.004,-depth*.37,width*.34,.013,depth,
          i===3&&k===2?3:i===2?2:1)
        vane.rotation.y=-s*.09
      }
    }
    return [shoulder,upper,fore,tip]
  }
  function leg(s:number){
    const foot=joint(body,s*.034,-.04,0)
    part(foot,0,-.047,0,.01,.094,.012,0)
    part(foot,0,-.094,.01,.021,.012,.056,3)
    return foot
  }
  const animator=new FlightAnimator({body,head,tail,fan,left:wing(-1),right:wing(1),feet:[leg(-1),leg(1)]})
  root.scale.setScalar(profile.footDrop/.14)
  const smallParts=body.getObjectsByProperty('isMesh',true).filter(m=>m.scale.x<.018)
  const visual=new FlightVisual(root,animator,near=>{for(const part of smallParts)part.visible=near})
  return {root,animator,visual,dispose(){
    root.removeFromParent()
    sphere.dispose()
    box.dispose()
    for(const paint of paints)paint.dispose()
  }}
}
