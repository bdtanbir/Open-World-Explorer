// node tools/wildlife/squirrel.mjs — centimetres, facing +Z.
import { wildlifeRig } from './rig.mjs'
import { parts,patch,vec,col,clamp,tau,sin,cos,cord } from '../explorer/mesh.mjs'
const {joint,bind,save}=wildlifeRig('Squirrel',.96,.16)
joint('Hip','',0,7,-6)
joint('Chest','Hip',0,7,0)
joint('Head','Chest',0,10,6)
joint('Jaw','Head',0,9,10)
joint('Tail','Hip',0,7,-10)
joint('Plume','Tail',0,14,-18)
joint('Curl','Plume',0,24,-15)
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Ear','Head',s*2.1,13,7)
  joint(side+'Eye','Head',s*3.2,11.7,10.1)
  joint(side+'Arm','Chest',s*2.55,7,4)
  joint(side+'Wrist',side+'Arm',s*2.55,1,4.8)
  joint(side+'Thigh','Hip',s*3.1,7,-6)
  joint(side+'Shin',side+'Thigh',s*3.1,4,-3)
  joint(side+'Foot',side+'Shin',s*3.1,1,-7)
}
const tawny='#ae5429',buff='#fbe3bb',tip='#552b22',paw='#743723'
function weights(name,y,z,v){
  if(name==='Body')return ['Hip','Chest',clamp((z+6)/10)]
  if(name==='Brush')return v<.45?['Tail','Plume',clamp((v-.13)/.32)]:['Plume','Curl',clamp((v-.51)/.32)]
  return [name,name,0]
}
for(const far of [false,true]){
  parts.clear()
  const n=far?8:18
  function oval(name,color,x,y,z,w,h,d,lean=0,gloss=false,k=n){
    patch(gloss?'Eye':'Fur',name,k,k/2,(u,v)=>{
      const a=tau*u,b=(v-.5)*Math.PI
      const c=col(color)
      if(name==='Body'||name==='Head'||name==='Chest'){
        c.lerp(col(buff),clamp((.42-v)*5))
        c.lerp(col('#683a2e'),clamp(v-.51))
      }
      return [vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b)),c]
    },true)
  }
  oval('Body',tawny,0,7,-2,4.35,5.1,9.9,-2)
  oval('Chest','#c2642d',0,8,3.4,3.68,4.14,4.6,2)
  oval('Head','#bb6029',0,11,8.8,3.92,4.05,4.6,-1)
  oval('Jaw',buff,0,8.75,11.6,1.95,1.1,2.5)
  oval('Head','#ce8145',0,10,12.5,2.15,1.55,2.35)
  oval('Head','#392020',0,10.37,14.63,.84,.54,.55,0,true,8)
  for(const s of [-1,1]){
    const side=s<0?'L':'R'
    oval('Head','#ecd1a4',s*3.18,11.65,10.5,.93,1.26,1.25,0,false,far?8:14)
    oval(side+'Eye','#211411',s*3.39,11.7,10.63,.97,1.11,1.07,0,true,far?8:16)
    if(!far){
      oval(side+'Eye','#fff6da',s*4.1,12.12,11.22,.19,.19,.19,0,true,8)
      for(let i=-1;i<2;i++)cord('Fur','Head','#ecd6aa',[[s*1.35,9.7,13.4],[s*3,9.7+i*.48,14],[s*5.3,9.6+i,14.5]],.023)
    }
    patch('Fur',side+'Ear',n,far?6:12,(u,v)=>{
      const a=tau*u,w=sin(Math.PI*v)**.7*(1.32-v*.76)
      const c=col(tawny).lerp(col(tip),clamp((v-.6)*3))
      c.lerp(col('#e29572'),clamp((cos(a)-.38)*3)*clamp((.76-v)*8))
      return [vec(s*(2.15+1.26*v)+sin(a)*w*1.65,12.2+6.1*v,7.5-2*v+w*(cos(a)-.61*Math.max(0,cos(a))**5)),c]
    },true)
    oval(side+'Arm','#bc6331',s*2.55,4.36,4.42,1.14,3.92,1.27,-.5)
    oval(side+'Wrist',paw,s*2.55,.88,5.9,.98,.84,2.12)
    oval(side+'Thigh',tawny,s*3.1,5.82,-5,2.47,4.03,3.3,-1.3)
    oval(side+'Shin','#99421f',s*3.1,2.6,-5.25,1.3,2.42,1.62,2.4)
    oval(side+'Foot',paw,s*3.1,.87,-5.15,1.35,.86,2.94)
    if(!far)for(const i of [-1,0,1]){
      oval(side+'Wrist',tip,s*2.55+i*.53,.55,7.5,.245,.37,1.08,0,false,8)
      oval(side+'Foot',tip,s*3.1+i*.65,.52,-2.95,.32,.39,1.2,0,false,8)
    }
  }
  // Curved cross sections follow the centreline of the plume.
  const rings=[[7,-9,1.7],[7,-13,2.2],[9,-16,3.1],[13,-18,4.2],[18,-18,4.9],
    [22,-16,5.2],[25,-12,4.85],[26,-8,4.15],[25,-4,3.05],[23,-1,1.72],[21,0,0]]
  patch('Fur','Brush',far?10:32,10,(u,v)=>{
    const i=Math.round(10*v),[y,z,r]=rings[i]
    const [ay,az]=rings[Math.max(0,i-1)],[by,bz]=rings[Math.min(10,i+1)]
    const a=tau*u,l=Math.hypot(by-ay,bz-az)
    const w=r*(1+.043*sin(a*9+v*2))
    const c=col('#904123').lerp(col('#df8947'),.55+.4*cos(a))
    c.lerp(col('#f2ca91'),clamp((v-.8)*4+.34*Math.max(0,cos(a))))
    return [vec(.83*w*sin(a),y-w*cos(a)*(bz-az)/l,z+w*cos(a)*(by-ay)/l),c]
  },true)
  bind(far,weights)
}
await save('public/assets/wildlife/squirrel.glb')
