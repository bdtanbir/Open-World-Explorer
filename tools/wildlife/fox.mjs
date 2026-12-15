// Centimetres, nose along +Z. Run with node tools/wildlife/fox.mjs.
import { wildlifeRig } from './rig.mjs'
import { parts,patch,vec,col,clamp,tau,sin,cos } from '../explorer/mesh.mjs'

const {joint,bind,save}=wildlifeRig('Fox',.94,.19)
joint('Pelvis','',0,31,-16)
joint('Spine','Pelvis',0,31,0)
joint('Chest','Spine',0,31,14)
joint('Neck','Chest',0,34,19)
joint('Head','Neck',0,41,28)
joint('Jaw','Head',0,39,33)
joint('Brush','Pelvis',0,33,-21)
joint('Middle','Brush',0,26,-33)
joint('Tip','Middle',0,17,-46)
const red='#dc6b29',dark='#342528',cream='#fff1d5'
const legs=[]
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Eye','Head',5*s,42.5,35.5)
  joint(side+'Ear','Head',4*s,46,28)
  for(const front of [true,false]){
    const id=side+(front?'F':'H'),x=s*5
    const points=front?[[32,16],[21,12],[8,16],[2,17]]:[[32,-16],[21,-9],[11,-20],[2,-18]]
    let parent=front?'Chest':'Pelvis'
    for(const [i,key] of ['Upper','Lower','Cannon','Foot'].entries()){
      joint(id+key,parent,x,...points[i])
      parent=id+key
    }
    legs.push({id,x,points,front})
  }
}

function weights(name,y,z,v){
  // Blend the ends of the limb patches into the moving joint below.
  const next={Upper:'Lower',Lower:'Cannon',Cannon:'Foot'}[name.slice(2)]
  if(next)return [name,name.slice(0,2)+next,clamp((.27-v)*4)]
  if(name==='Coat')return z<0?['Pelvis','Spine',clamp((z+16)/16)]:['Spine','Chest',clamp(z/14)]
  if(name==='Ruff')return ['Neck','Head',clamp((y-36)/7)]
  if(name==='Tail')return z>-33?['Brush','Middle',clamp((-z-23)/10)]:['Middle','Tip',clamp((-z-36)/10)]
  return [name,name,0]
}

for(const far of [false,true]){
  parts.clear()
  const n=far?8:20
  function oval(name,color,x,y,z,w,h,d,lean=0,eye=false){
    const k=eye?far?6:12:n
    patch(eye?'Eye':'Fur',name,k,k/2,(u,v)=>{
      const a=tau*u,b=Math.PI*(v-.5)
      return [vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b)),col(color)]
    },true)
  }
  // Longitudinal sections [depth, centre height, half width, half height].
  function loft(name,rings,shade){
    patch('Fur',name,n,rings.length-1,(u,v)=>{
      const [z,y,w,h]=rings[Math.round(v*(rings.length-1))]
      const a=tau*u
      return [vec(w*sin(a),y+h*cos(a),z),shade(cos(a),z,v)]
    },true,true)
  }
  const fur=(up,z)=>col(red).lerp(col('#993a1d'),clamp(up*.55)).lerp(col(cream),clamp((-up-.45)*3+(z-18)*.12))
  loft('Coat',[[-25,31,0,0],[-23,31,6,6],[-18,31,8,8],[-10,31,7,7],[-3,31,6.5,7],
    [7,30,7.4,9],[15,30,8,10],[20,31,7,9],[23,33,5,6],[25,34,0,0]],fur)
  loft('Ruff',[[12,35,0,0],[17,35,7,6],[21,35,8,9],[25,37,7,8],[30,40,5,6],[32,41,0,0]],fur)
  loft('Head',[[22,42,0,0],[25,42,6,6],[29,42,7.6,7.4],[33,41.5,7,6.5],
    [36,41,5,4.7],[39,40,3.5,3],[44,39.6,2,1.6],[45,40,0,0]],
    (up,z)=>col('#e9782c').lerp(col(cream),clamp((.04-up)*5+(z-36)*.045)))
  oval('Jaw',cream,0,37.6,38,3,1.5,6)
  oval('Head',dark,0,40,44.2,2.1,1.45,1.45,0,true)
  loft('Tail',[[-59,12,0,0],[-55,13,4,4],[-51,14,6,6],[-49,15,6.5,7],[-47,16,7,7.5],
    [-42,19,7.4,8],[-36,24,6.7,7.5],[-30,29,5,6],[-24,32,4,4],[-19,33,0,0]],
    (up,z)=>col('#c65b21').lerp(col('#542e27'),clamp(.35-up*.44)).lerp(col(cream),clamp((-z-47)/3)))
  for(const s of [-1,1]){
    patch('Fur',(s<0?'L':'R')+'Ear',n,8,(u,v)=>{
      const a=tau*u,w=(1-v)**.72
      const c=col(dark).lerp(col('#e98b48'),clamp(cos(a)*4)*clamp((.87-v)*7))
      c.lerp(col('#743f39'),clamp((cos(a)-.55)*5)*clamp((.72-v)*8))
      return [vec(s*(4+2.8*v)+4.1*w*sin(a),44+13*v,28-2*v+w*(2.6*cos(a)-1.5*Math.max(0,cos(a))**5)),c]
    },true)
    const eye=s<0?'LEye':'REye'
    oval(eye,dark,5.06*s,42.5,35.5,1.28,1.17,1.28,0,true)
    if(!far){
      oval(eye,'#b05913',5.56*s,42.5,36.14,.78,.84,.74,0,true)
      oval(eye,'#150e10',5.81*s,42.5,36.57,.32,.76,.38,0,true)
      oval(eye,'#ffffff',5.94*s,42.87,36.86,.165,.165,.16,0,true)
      oval('Head','#ffd698',5.3*s,44.3,34.9,1,.52,1)
    }
  }
  for(const {id,x,points,front} of legs){
    for(const [i,key] of ['Upper','Lower','Cannon'].entries()){
      const [y,z]=points[i],[end,tip]=points[i+1]
      const r=[front?3.5:4.6,2.3,1.52][i]
      patch('Fur',id+key,n,6,(u,v)=>{
        const a=tau*u,b=Math.PI*(v-.5),t=.5+.62*sin(b)
        const h=end+(y-end)*t,w=r*cos(b)*(1+.26*sin(b))
        return [vec(x+w*sin(a),h,tip+(z-tip)*t+w*cos(a)*(i?1:1.38)),col(red).lerp(col(dark),clamp((19-h)/7))]
      },true)
    }
    oval(id+'Foot',dark,x,1.7,points[3][1]+1.25,2.15,1.7,3.7)
  }
  bind(far,weights)
}
await save('public/assets/wildlife/fox.glb')
