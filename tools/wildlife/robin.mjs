// node tools/wildlife/robin.mjs. Centimetres, +Z forward, origin at the breast.
import { wildlifeRig } from './rig.mjs'
import { parts,patch,vec,col,clamp,tau,sin,cos,cord,random } from '../explorer/mesh.mjs'

const {joint,bind,save}=wildlifeRig('EuropeanRobin',.9,.14)
joint('Body','',0,0,0)
joint('Head','Body',0,1.65,2.1)
joint('Mandible','Head',0,2.45,4.65)
joint('Tail','Body',0,.2,-3)
joint('Fan','Tail',0,.4,-4)
const wing=['Shoulder','Upper','Fore','Tip']
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Cover','Body',s*2.42,.61,-.93)
  joint(side+'Eye','Head',s*1.73,3,3.62)
  joint(side+'Foot','Body',s*.87,-1.92,-.1)
  for(const [i,name] of wing.entries())
    joint(side+name,i?side+wing[i-1]:'Body',s*[2.14,3.65,5.82,8.24][i],1.13,.94)
}

const russet='#ee6923',chin='#fe9135',slate='#858483',back='#796449',ivory='#f4e6cf',ink='#221f20'
function plumage(name,p,u,v){
  const head=name==='Head'
  const c=col(back).lerp(col('#534b39'),clamp(.22+p.y*.06-p.z*.05))
  const edge=(head?p.z-2.48-Math.max(0,p.y-3.28)*.97:
    p.z-1.56+Math.min(0,p.y+.22)*1.45)+.045*sin(51*u+v*11)+.027*sin(84*u)
  if(!head)c.lerp(col(ivory),clamp((-p.y+.35)*.97))
  c.lerp(col(slate),clamp((edge+.62)*2)*clamp((p.y+2.2)*2))
  const orange=col(russet).lerp(col(chin),clamp((p.z-2.5)*.39))
  c.lerp(orange,clamp((edge+.08)*5))
  return c.multiplyScalar(.94+.06*sin(v*17+u*5)+.06*random())
}
for(const far of [false,true]){
  parts.clear()
  const n=far?8:20
  function oval(name,color,x,y,z,w,h,d,lean=0,k=n,mat='Fur'){
    patch(mat,name,k,k/2,(u,v)=>{
      const a=tau*u,b=(v-.5)*Math.PI
      const p=vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b))
      return [p,color?col(color):plumage(name,p,u,v)]
    },true)
  }
  oval('Body',null,0,0,-.24,2.79,3.01,4.51,.32,far?14:48)
  oval('Head',null,0,2.58,2.57,2.12,2.18,2.59,-.29,far?14:44)
  // The two bill halves have independent hinges for song and pecking.
  for(const upper of [true,false]){
    patch('Fur',upper?'Head':'Mandible',far?8:16,6,(u,v)=>{
      const a=tau*u,r=(1-v)**.82
      const y=2.44+(upper?.08:-.075)*r+.25*r*cos(a)-.073*v*v
      return [vec(.46*r*sin(a),y,4.63+1.87*v),col(upper?'#282427':'#453733')]
    },true,true)
  }
  // Tapered overlapping vanes with a darker rachis and warm edges.
  function feather(name,origin,axis,side,width,tint,shade){
    patch('Fur',name,far?6:10,far?3:6,(u,v)=>{
      const a=tau*u,r=sin(Math.PI*v)**.36*(1.17-.32*v),offset=sin(a)
      const p=origin.clone().addScaledVector(axis,v).addScaledVector(side,width*offset*r)
      p.y+=r*(.075*cos(a)+.075*(1-offset*offset))
      const c=col(tint).lerp(col(shade),clamp((Math.abs(offset)-.69)*2.9)*clamp(v*3))
      if(!far && Math.abs(offset)<.05)c.multiplyScalar(.78)
      return [p,c]
    },true,axis.clone().cross(side).y>0)
  }
  for(let i=-3;i<=3;i++){
    feather('Fan',vec(.22*i,.44,-3.22),vec(.28*i,.47,-5.24+.16*Math.abs(i)),vec(1,0,0),.47,'#514334','#9c805d')
  }
  for(const s of [-1,1]){
    const side=s<0?'L':'R'
    oval('Head','#f5bf81',1.735*s,3.01,3.64,.47,.554,.569,0,far?8:16)
    oval(side+'Eye','#181314',1.81*s,3.01,3.67,.475,.501,.487,0,far?8:20,'Eye')
    if(!far){
      oval(side+'Eye','#fff9e7',2.173*s,3.234,3.898,.105,.11,.106,0,8,'Eye')
      oval('Head',ink,s*.302,2.62,5.18,.04,.054,.116,0,8)
    }
    const leg=side+'Foot',x=s*.87
    oval('Body','#d6c4ab',x,-2.16,-.15,.56,.91,.71,0,far?6:12)
    const shank='#9a624e',toes='#704234'
    cord('Fur',leg,shank,[[x,-1.84,-.16],[x,-3.12,-.68],[x,-3.38,-.6]],.132)
    cord('Fur',leg,shank,[[x,-3.28,-.66],[x,-4.27,-.27],[x,-5.03,.04]],.091)
    if(!far){
      oval(leg,shank,x,-3.23,-.62,.153,.2,.16,0,8)
      for(const k of [-1,0,1]){
        const z=1.13-.31*Math.abs(k)
        cord('Fur',leg,toes,[[x,-5,.04],[x+k*.26,-5.1,z*.65],[x+k*.43,-5.13,z]],.055)
        cord('Fur',leg,ink,[[x+k*.43,-5.13,z],[x+k*.45,-5.19,z+.15]],.026)
      }
    }
    cord('Fur',leg,toes,[[x,-5,.1],[x,-5.09,-.51],[x,-5.14,-.86]],.064)
    // The overlapping scapulars fill out the shoulder at rest. Their
    // lifting edge disappears below the spreading primaries in flight.
    const cover=side+'Cover'
    oval(cover,'#674f38',s*2.42,.51,-1.17,.71,1.54,2.63,.51,far?8:18)
    for(let k=0;k<(far?3:6);k++){
      const v=k/(far?2:5)
      const tone=k%2?'#856747':'#75583d'
      oval(cover,tone,s*(3.01-.25*(2*v-1)**2),1.42-1.95*v,-1.21-.64*v,.137,.39,1.72+.22*v,.96,far?6:12)
    }
    // Each panel follows one segment of the articulated wing. The ranks of
    // shorter coverts overlap the bases of the longer flight feathers.
    const spans=[2.05,3.65,5.82,8.24,10.93]
    for(let j=0;j<4;j++){
      const id=side+wing[j],from=spans[j],span=spans[j+1]-from
      oval(id,'#66533c',s*(from+.46*span),1.13,.53,.67*span,.24,.87,0,far?8:12)
      for(let row=0;row<(far?1:2);row++){
        const count=far?2:5
        for(let k=0;k<count;k++){
          const x=from+span*k/count,t=(x-2)/9
          const length=(row?2.33:4.45)*(1-.73*t**2)
          feather(id,vec(s*x,1.06+row*.19,1.04),vec(s*(.48+.61*t),-.19,-length),
            vec(-s,0,-.15),span/count*1.04,row?'#806545':'#514538',row?'#b99a72':'#927757')
        }
      }
    }
  }
  bind(far,name=>[name,name,0])
}
await save('public/assets/wildlife/robin.glb')
