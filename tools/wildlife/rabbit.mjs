// Run from the project root with node tools/wildlife/rabbit.mjs.
// Dimensions are centimetres, +Z forward. Share Rowan's surface tools.
import { wildlifeRig } from './rig.mjs'
import { parts, patch, cord, vec, col, clamp, sin, cos, tau } from '../explorer/mesh.mjs'

const {joint,bind,save}=wildlifeRig('Rabbit',.94,.18)
joint('Pelvis','',0,10,-9)
joint('Chest','Pelvis',0,12,0)
joint('Head','Chest',0,16,10)
joint('Nose','Head',0,15,20)
joint('Tail','Pelvis',0,11,-17)
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Ear','Head',s*2,21,12)
  joint(side+'Arm','Chest',s*3.6,12,8)
  joint(side+'Wrist',side+'Arm',s*3.6,2,9)
  joint(side+'Thigh','Pelvis',s*5,12,-10)
  joint(side+'Hock',side+'Thigh',s*5,6,-6)
  joint(side+'Foot',side+'Hock',s*5,2,-13)
}

const cream='#f4e4cd',brown='#a58a70'
function weights(name,y,z){
  if(name==='Body')return ['Pelvis','Chest',clamp((z+9)/14)]
  if(name==='Head')return ['Head','Nose',clamp((z-18)/4)]
  return [name,name,0]
}
for(const far of [false,true]){
  parts.clear()
  function oval(name,color,x,y,z,w,h,d,lean=0,n=far?8:20,mat='Fur'){
    patch(mat,name,n,n/2,(u,v)=>{
      const a=tau*u,b=(v-.5)*Math.PI
      const p=vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b))
      const c=col(color)
      if(name==='Body'||name==='Head'||name==='Tail'){
        c.lerp(col(cream),clamp((.38-v)*5))
        c.lerp(col('#56493e'),clamp(v-.52))
      }
      return [p,c]
    },true)
  }
  oval('Body',brown,0,11,-4,7.9,8.6,14, -2,far?12:32)
  oval('Chest',brown,0,13,6,6.1,7.4,6,3)
  oval('Head','#ac9073',0,17,14,5.7,5.9,7,-2)
  oval('Tail','#c6af94',0,11,-19,3.1,3.5,3.4,-1)
  oval('Nose','#73504a',0,15.3,21.4,.92,.55,.57,0,8,'Eye')
  for(const s of [-1,1]){
    const side=s<0?'L':'R'
    oval('Head','#d5bda1',s*1.35,14,19.4,1.95,1.65,2.2)
    oval('Head','#dac6a6',s*4.7,18,16.55,1.1,1.48,1.58,-.3)
    oval('Head','#1f1612',s*4.98,18,16.7,1.03,1.14,1.2,0,far?8:16,'Eye')
    if(!far){
      oval('Head','#fff8e9',s*5.81,18.46,17.16,.16,.16,.16,0,8,'Eye')
      for(const k of [-1,0,1])cord('Fur','Head','#bba994',
        [[s*2,14.5,21],[s*5,14.6+k*.6,21.8],[s*8,14+k*1.6,21]],.035)
    }
    patch('Fur',side+'Ear',far?8:24,far?6:16,(u,v)=>{
      const a=tau*u,w=sin(v*Math.PI)**.55
      const p=vec(s*(2+2.8*v)+1.95*w*sin(a),20+12*v,12-4*v+w*(.85*cos(a)-.56*Math.max(0,cos(a))**4))
      const c=col(brown).lerp(col('#483e36'),clamp((v-.78)*5))
      c.lerp(col('#db9d91'),clamp((cos(a)-.55)*4)*clamp((.94-v)*12))
      return [p,c]
    },true)
    oval(side+'Arm',brown,s*3.6,7,8.6,1.85,6,1.95,-.6)
    oval(side+'Wrist','#d4bda0',s*3.6,1.28,11,1.65,1.28,3.65)
    oval(side+'Thigh','#99806b',s*5,9,-9,4.3,7.6,6.9,-2)
    oval(side+'Hock',brown,s*5,4.2,-9.6,2,3.4,2.9,4.2)
    oval(side+'Foot','#c8ae91',s*5,1.42,-8.4,2,1.42,6.4)
  }
  bind(far,weights)
}
await save('public/assets/wildlife/rabbit.glb')
