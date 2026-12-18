// Coastal gull in centimetres, breast origin, +Z toward the bill.
import { wildlifeRig } from './rig.mjs'
import { parts,patch,vec,col,tau,sin,cos,cord,clamp } from '../explorer/mesh.mjs'

const {joint,bind,save}=wildlifeRig('SilverMantleGull',.82,.16)
const panels=['Shoulder','Upper','Fore','Tip'],span=[7,17,31,44,59]
const white='#fffdf5',silver='#abbacb',ink='#242938',gold='#ffae18',leg='#ed9170'
joint('Body','',0,0,0)
joint('Head','Body',0,5,12)
joint('Mandible','Head',0,10,21)
joint('Tail','Body',0,1,-11)
joint('Fan','Tail',0,1,-14)
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Eye','Head',s*4.9,12,18.3)
  joint(side+'Foot','Body',s*3.3,-6,0)
  joint(side+'Cover','Body',s*8,3,-3)
  panels.forEach((name,i)=>joint(side+name,i?side+panels[i-1]:'Body',s*span[i],3,6))
}
for(const far of [false,true]){
  parts.clear()
  const n=far?8:24
  function oval(id,c,x,y,z,w,h,d,lean=0,k=n,mat='Fur'){
    patch(mat,id,k,k/2,(u,v)=>{
      const a=u*tau,b=(v-.5)*Math.PI
      const p=vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b))
      const tint=c?col(c):col(white).lerp(col(silver),clamp((p.y-1.8-p.z*.32)*.55))
      return [p,tint.multiplyScalar(.95+.05*v)]
    },true)
  }
  oval('Body',null,0,0,-1,9.2,9,19,1,far?14:40)
  // Continuous neck and crown. Ease the lower rings into the chest.
  const neck=[[-4,10,0,0],[-2,10,5,6],[1,11,6.65,7.6],[4,12,6.35,7.15],
    [7,14,5.53,6.6],[9,15.25,5.55,6.9],[11,16,5.74,7],[13,16.1,5.45,6.6],
    [15,16,4.42,5.34],[16.4,15.94,2.55,3.06],[16.9,15.94,0,0]]
  patch('Fur','Head',far?12:36,far?10:30,(u,v)=>{
    const i=Math.min(9,Math.floor(v*10)),t=v*10-i
    const [y,z,w,d]=neck[i].map((b,k)=>{
      const a=neck[Math.max(0,i-1)][k],c=neck[i+1][k],e=neck[Math.min(10,i+2)][k]
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-e+t*(3*(b-c)+e-a)))
    })
    return [vec(w*sin(tau*u),y,z+d*cos(tau*u)),col(white)]
  },true)
  for(const top of [true,false]){
    patch('Fur',top?'Head':'Mandible',far?8:18,far?6:16,(u,v)=>{
      const a=tau*u,r=(1-v)**.38*(1-.28*sin(v*4))
      const hook=Math.max(0,(v-.76)/.24)**2
      return [vec(1.85*sin(a)*r,10+(top?.75:-.66)*r+.98*r*cos(a)-hook*(top?1.35:.67),21+v*(top?9:8.4)),
        col(top?'#ffc12b':v>.66&&v<.89?'#dc4121':gold)]
    },true,true)
  }
  // Cambered vanes with a pale trailing edge and white primary mirrors.
  function vane(id,start,axis,width,side,tint,mirror=false){
    patch('Fur',id,far?6:12,far?4:10,(u,v)=>{
      const a=u*tau,b=sin(Math.PI*v)**.4
      const p=start.clone().addScaledVector(axis,v).addScaledVector(side,width*b*sin(a))
      p.y+=b*(.23*cos(a)+.38*cos(a)**2)
      const c=col(tint).lerp(col(white),mirror?(v>.86||v>.62&&v<.77?1:0):clamp(5*v-3.9))
      if(!far && Math.abs(sin(a))<.05)c.multiplyScalar(.84)
      return [p,c]
    },true,axis.clone().cross(side).y>0)
  }
  for(let i=-4;i<=4;i++)
    vane('Fan',vec(i,1,-10),vec(i*1.15,1,-19+.21*i*i),2,vec(1,0,0),'#e3e8ec')
  for(const s of [-1,1]){
    const side=s<0?'L':'R',foot=side+'Foot',x=s*3.3
    oval('Head','#dd6b30',s*5,12,18.3,.67,1.13,1.15,0,far?6:14)
    oval(side+'Eye','#f8d66b',s*5.18,12,18.3,.65,.97,1,0,far?6:16,'Eye')
    oval(side+'Eye','#141822',s*5.6,12,18.35,.39,.67,.66,0,far?6:16,'Eye')
    if(!far){
      oval(side+'Eye',white,s*5.93,12.28,18.56,.13,.14,.14,0,8,'Eye')
      oval('Head','#753e1d',s*1.17,10.85,23.8,.11,.21,.7,0,10)
    }
    oval('Body',white,x,-6,0,2.4,4,3,-1)
    cord('Fur',foot,leg,[[x,-6,0],[x,-12,-2],[x,-19.3,.1]],.48)
    oval(foot,leg,x,-12,-2,.7,.87,.7,0,8)
    for(const k of [-1,0,1]){
      cord('Fur',foot,leg,[[x,-19,.1],[x+k*1.1,-19.35,2],[x+k*2,-19.46,4.6-Math.abs(k)]],.21)
    }
    patch('Fur',foot,8,3,(u,v)=>[vec(x+(u-.5)*4*v,-19.42, .1+v*(4.4-Math.abs(u-.5)*2)),col('#ef8154')],false,true)
    const cover=side+'Cover'
    oval(cover,silver,8*s,2,-5,2.6,5.6,14,3)
    for(let i=0;i<5;i++)
      oval(cover,i%2?'#90a1b9':'#b5c4d5',s*(10.3-.27*(i-2)**2),5-i*1.6,-8-i,.52,1.37,10,4,far?6:14)
    for(let i=0;i<4;i++){
      const id=side+panels[i],base=span[i],w=span[i+1]-base
      const lead=t=>7+4*sin(t*Math.PI)-10*t**4
      const t=(base+w*.5-7)/52
      oval(id,i===3?ink:silver,s*(base+w*.46),3,lead(t)-3,w*.64,1.12,i===3?3:4,0,far?6:16)
      for(let row=0;row<(far?1:2);row++){
        const count=far?3:7
        for(let j=0;j<count;j++){
          const x=base+w*j/count,u=(x-7)/52
          const length=(row?11:21)*(1-.76*u**3)
          const tip=u>.72
          vane(id,vec(s*x,3+row*.68,lead(u)),vec(s*(3+5*u),-.9,-length),
            w/count*1.29,vec(-s,0,-.42),tip?ink:row?'#bdcbd8':'#899bb2',tip&&!row)
        }
      }
    }
  }
  bind(far,(name,y)=>name==='Head'?[name,'Body',clamp((6-y)/9)]:[name,name,0])
}
await save('public/assets/wildlife/gull.glb')
