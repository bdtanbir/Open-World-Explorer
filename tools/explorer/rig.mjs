import { Matrix4, Euler, Quaternion, MathUtils } from 'three'
import { front } from './portrait.mjs'

const {smoothstep} = MathUtils
const {abs, sin, cos, PI} = Math
const bones = []
const ids = {}
function bone(name,parent,x,y,z=0) {
  ids[name]=bones.length
  bones.push({name,parent,point:[x/100,y/100,z/100]})
}
bone('Hips',null,0,90)
bone('Spine','Hips',0,102)
bone('Chest','Spine',0,117)
bone('Neck','Chest',0,136)
bone('Head','Neck',0,146)
bone('Pack','Chest',0,129,-12)
bone('Scarf','Chest',-14,137,-7)
for(const s of [-1,1]){
  const side=s>0?'L':'R'
  const add=(name,parent,x,y,z)=>bone(name+side,parent,x*s,y,z)
  add('Thigh','Hips',9,90)
  add('Shin','Thigh'+side,9,50)
  add('Foot','Shin'+side,9,10)
  add('Toe','Foot'+side,10,4,10)
  add('Clavicle','Chest',6,130)
  add('Arm','Clavicle'+side,19,129)
  add('Elbow','Arm'+side,24,104,-1)
  add('Hand','Elbow'+side,26.7,84,4)
  for(let i=0;i<5;i++) {
    const z=i===4?9:8.74-2.03*i
    add('Digit'+i,'Hand'+side,i===4?25:26.5,i===4?81:76,z)
    add('Tip'+i,'Digit'+i+side,i===4?24:26,i===4?78:73,z)
  }
  add('Brow','Head',5,162,11)
  add('Gaze','Head',5,158.6,11)
  add('Smile','Head',3,150.6,11)
}

// Use the authoring region as well as position to distinguish overlapping layers.
function weights(region,x,y,z){
  const {name,side}=region
  const suffix=side>0?'L':'R'
  const limb=n=>n+suffix
  const a=abs(x)
  if(name==='neck')return ['Neck','Head',smoothstep(y,139,147)]
  if(/iris|sclera|eye catchlight/.test(name)){
    // Deform the white and iris as one surface with fixed inner/outer corners.
    return ['Head',x>0?'GazeL':'GazeR',1-smoothstep(abs(a-5.02),1.66,3.14)]
  }
  if(name==='eyebrow')return [limb('Brow')]
  if(name==='head'||name==='lips'||name==='lip line'){
    const smile=smoothstep(a,.4,3)*(1-smoothstep(a,3.5,6))*(1-smoothstep(abs(y-150.5),.68,2.45))*smoothstep(z,6,9)
    return ['Head',x>0?'SmileL':'SmileR',smile]
  }
  if(name==='scarf tail')return ['Chest','Scarf',1-smoothstep(y,111,137)]
  if(name.includes('cowl'))return ['Chest']
  if(y>143 || /^ear|hair|locks|wisps|nape|crown|tousled|lid|lash|sclera|freckle|nostril/.test(name))return ['Head']
  if(/pack|bedroll|roll straps|rolled hem/.test(name)||z < -15.9)return ['Pack']
  if(/sleeve|rolled cuff|forearm|bracer|rivet/.test(name)){
    if(y>120)return [limb('Clavicle'),limb('Arm'),smoothstep(a,13,20)]
    return [limb('Elbow'),limb('Arm'),smoothstep(y,99,110)]
  }
  if(/finger|thumb/.test(name)){
    const i=name.startsWith('thumb')?4:Number(name.slice(-1))
    return [limb('Digit'+i),limb('Tip'+i),1-smoothstep(y,i===4?77:72,i===4?79:74)]
  }
  if(/palm|glove/.test(name))return [limb('Hand')]
  if(name==='field trousers'||name.startsWith('cargo')||y<83||name==='saddle stitch'&&y<90){
    if(y>70)return [limb('Thigh'),'Hips',smoothstep(y,79,95)]
    if(y>34)return [limb('Shin'),limb('Thigh'),smoothstep(y,43,57)]
    if(z>7 && y<9)return [limb('Foot'),limb('Toe'),smoothstep(z,8,14)]
    return [limb('Foot'),limb('Shin'),smoothstep(y,6,15)]
  }
  // Follow the advancing thigh at the tunic hem.
  if(name==='linen tunic' && y<98)return ['Hips',x>0?'ThighL':'ThighR',.61*smoothstep(a,0,7)*(1-smoothstep(y,89,98))]
  return y<111?['Hips','Spine',smoothstep(y,101,111)]:['Spine','Chest',smoothstep(y,111,122)]
}

export function bind({regions,p},attr){
  const joints=[], strengths=[], blink=[]
  let r=0
  const bounds=[Infinity,Infinity,Infinity], high=bounds.map(()=>-Infinity)
  for(let i=0;i<p.length;i+=3){
    if(regions[r+1]?.start===i/3)r++
    const region=regions[r], name=region.name
    const x=p[i]*100,y=p[i+1]*100,z=p[i+2]*100
    const [a,b,t=0]=weights(region,x,y,z)
    if(ids[a]===undefined || t && ids[b]===undefined)throw Error(name)
    joints.push(t===1?0:ids[a],t?ids[b]:0,0,0)
    strengths.push(1-t,t,0,0)
    // Close the eye along a curved seam, drawing the iris under the lids.
    let dy=0,dz=0
    if(/lid|lash|iris|sclera|eye catchlight/.test(name)){
      const u=MathUtils.clamp((abs(x)-1.84)/6.46,0,1)
      const seam=158.22+.52*u-.49*sin(PI*u)
      const lid=name.includes('lid'), lash=name.includes('lash')
      const open=158.22+.52*u+sin(PI*u)**.84*(name.includes('upper')?1.65:-1.49)
      dy=lash ? seam-open : (seam-y)*(lid?.88:1)
      dz=front(abs(x),y+dy)+(lash?.19:lid?.08:-.19)-z
    }
    const d=[0,dy*.01,dz*.01]
    blink.push(...d)
    for(let k=0;k<3;k++){bounds[k]=Math.min(bounds[k],d[k]);high[k]=Math.max(high[k],d[k])}
  }
  return {skin:{JOINTS_0:attr(new Uint16Array(joints),4),WEIGHTS_0:attr(new Float32Array(strengths),4)},
    targets:[{POSITION:attr(new Float32Array(blink),3,{min:bounds,max:high})}]}
}

export function rig(doc,attr){
  const inverse=[]
  for(const {name,parent,point} of bones){
    const origin=parent?bones[ids[parent]].point:[0,0,0]
    const translation=point.map((n,i)=>n-origin[i])
    const node=doc.nodes.push({name,translation})-1
    if(parent)(doc.nodes[ids[parent]+1].children??=[]).push(node)
    else doc.scenes[0].nodes.push(node)
    inverse.push(...new Matrix4().makeTranslation(...point).invert().elements)
  }
  doc.nodes[0].skin=0
  doc.skins=[{joints:bones.map((_,i)=>i+1),skeleton:1,inverseBindMatrices:attr(new Float32Array(inverse),16)}]
  doc.meshes[0].extras={targetNames:['Blink']}
  doc.meshes[0].weights=[0]
  // In-place shoulder and spine clips. The game solves leg targets against the ground.
  const times=Array.from({length:33},(_,i)=>i/32)
  const input=attr(new Float32Array(times),1,{min:[0],max:[1]},true)
  doc.animations=['Idle','Walk','Run','Rise','Fall','Land','Swim'].map(name=>{
    const channels=[],samplers=[]
    function track(joint,pose){
      const q=times.flatMap(t=>new Quaternion().setFromEuler(new Euler(...pose(t*2*PI))).toArray())
      const output=attr(new Float32Array(q),4,{},true)
      const sampler=samplers.push({input,output})-1
      channels.push({sampler,target:{node:ids[joint]+1,path:'rotation'}})
    }
    const run=name==='Run', gait=run?1:name==='Walk'?.56:0
    track('Spine',p=>[({Idle:.018*sin(p),Walk:.046,Run:.18,Rise:.14,Fall:.035,Land:.34,Swim:.07})[name],0,0])
    track('Chest',p=>[.012*sin(p),-.15*gait*cos(p),-.055*gait*sin(p)])
    for(const side of ['L','R']){
      const s=side==='L'?1:-1
      track('Arm'+side,p=>{
        const swing=s*cos(p-.24)
        switch(name){
          case 'Idle':return [.075+.025*sin(p),0,s*.038]
          case 'Rise':return [s*.71,0,s*.45]
          case 'Fall':return [.14,0,s*1.03]
          case 'Land':return [.84,0,s*.34]
          case 'Swim':return [-.82+.73*sin(p),s*.2,s*(1.12+.71*cos(p))]
          default:return [(run?.35:.17)+gait*.81*swing,0,s*(.08+.04*gait)]
        }
      })
      track('Elbow'+side,p=>[({Idle:-.14,Walk:-.35,Run:-1.27,Rise:-.9,Fall:-.43,Land:-.54,Swim:-.73})[name]+.19*gait*s*cos(p-.59),0,0])
    }
    return {name,channels,samplers}
  })
}
