// Mallard, centimetres. The waterline crosses the breast at y=0.
import {wildlifeRig} from './rig.mjs'
import {parts,patch,vec,col,tau,sin,cos,cord,clamp} from '../explorer/mesh.mjs'

const {joint,bind,save}=wildlifeRig('Mallard',.74,.14)
const panels=['Shoulder','Upper','Fore','Tip'],spans=[7,14,24,34,44]
const cream='#fff6dd',charcoal='#252532',orange='#ed7918',blue='#3853a1'
joint('Body','',0,0,0)
joint('Neck','Body',0,4,12)
joint('Head','Neck',0,13,14)
joint('Mandible','Head',0,14,19.5)
joint('Tail','Body',0,3,-12)
joint('Fan','Tail',0,4,-16)
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Eye','Head',s*5,16,16.8)
  joint(side+'Foot','Body',s*4,-5,-3)
  joint(side+'Web',side+'Foot',s*4,-16.8,-3)
  joint(side+'Cover','Body',s*8,3,-3)
  panels.forEach((name,i)=>joint(side+name,i?side+panels[i-1]:'Body',s*spans[i],4,6))
}

for(const far of [false,true]){
  parts.clear()
  const n=far?8:20
  function oval(id,color,x,y,z,w,h,d,lean=0,k=n,mat='Fur'){
    patch(mat,id,k,k/2,(u,v)=>{
      const a=u*tau,b=Math.PI*(v-.5)
      const p=vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)+lean*sin(b))
      return [p,col(color).multiplyScalar(.85+.15*v)]
    },true)
  }
  // Longitudinal rings create the high stern, rounded breast and low keel.
  patch('Fur','Body',far?16:48,far?14:52,(u,v)=>{
    const a=u*tau,z=-23+43*v,r=sin(Math.PI*v)**.51*(.72+.52*v)
    const x=10.6*r*sin(a),y=4*(1-v)**3+9.8*r*cos(a)
    const c=col('#c8c2b7').lerp(col('#70665c'),clamp((y-3)*.28))
    c.lerp(col('#713523'),clamp((z-6+.3*y)*.37))
    c.lerp(col('#20252b'),clamp((-z-12)*.34))
    c.multiplyScalar(.94+.06*sin(v*220+sin(62*u)*2)+.06*cos(113*u+z*2))
    return [vec(x,y,z),c]
  },true,true)
  // White collar separates the chestnut bib from the bottle-green crown.
  const rings=[[0,11,5,5],[5,12,6.2,6],[8,12,4.5,4.4],[11,12.4,4.2,4.3],
    [14,14,5.7,6.9],[17,14.5,5.8,7.1],[19,14.5,4.9,6.1],[21,14,2.9,3.6],[21.7,14,0,0]]
  patch('Fur','Neck',far?14:32,far?16:48,(u,v)=>{
    const i=Math.min(7,Math.floor(v*8)),t=v*8-i
    const [y,z,w,d]=rings[i].map((b,k)=>{
      const a=rings[Math.max(0,i-1)][k],c=rings[i+1][k],e=rings[Math.min(8,i+2)][k]
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-e+t*(3*(b-c)+e-a)))
    })
    const c=col('#073932').lerp(col('#14826b'),clamp(.58+.42*sin(u*tau*2+v*5)))
    c.lerp(col('#0c2630'),clamp((y-17)*.23))
    return [vec(w*sin(tau*u),y,z+d*cos(tau*u)),y<8.5?col('#763b28'):y<9.8?col(cream):c]
  },true)
  // Broad spatulate bill, dark nail, nostrils and independently opening lower jaw.
  for(const top of [true,false]){
    patch('Fur',top?'Head':'Mandible',far?10:24,far?8:18,(u,v)=>{
      const a=tau*u,w=(2.55+.52*cos(v*7))*(1-clamp((v-.83)/.17)**2)**.5
      const h=top?.58+1.05*(1-v)**3:.44
      return [vec(w*sin(a),14-1.45*v+(top?.35:-.36)+h*cos(a),19+(top?8.4:8)*v),
        col(v>.93&&Math.abs(sin(a))<.66?charcoal:top?'#edbb28':'#cd8018')]
    },true,true)
  }
  function feather(id,start,axis,side,width,tone,edge){
    patch('Fur',id,far?6:10,far?4:8,(u,v)=>{
      const a=u*tau,r=sin(Math.PI*v)**.37
      const p=start.clone().addScaledVector(axis,v).addScaledVector(side,r*width*sin(a))
      p.y+=r*(.23*cos(a)+.38*cos(a)**2)
      const c=col(tone).lerp(col(edge),clamp((v-.75)*5))
      if(!far&&Math.abs(sin(a))<.1)c.multiplyScalar(.75)
      return [p,c]
    },true,axis.clone().cross(side).y>0)
  }
  for(let i=-4;i<=4;i++)
    feather('Fan',vec(i,3,-13),vec(i*.92,3,-15+i*i*.16),vec(1,0,0),2.1,'#897f6a',cream)
  for(const s of [-1,1]){
    const side=s<0?'L':'R',x=s*4,foot=side+'Foot',web=side+'Web'
    oval(side+'Eye','#895526',5.18*s,16.3,16.9,.66,1.08,1.16)
    oval(side+'Eye','#151214',5.43*s,16.3,16.9,.72,1,1.04,0,n,'Eye')
    if(!far){
      oval(side+'Eye',cream,6*s,16.64,17.16,.16,.18,.17,0,8,'Eye')
      oval('Head','#584425',1.34*s,15.06,21.7,.26,.12,.6,0,10)
      cord('Fur','Tail',charcoal,[[s,7,-18],[s,8,-22],[s,10,-23],[s,11,-21],[s,10,-20]],.38)
    }
    oval('Body','#b9ac99',x,-6,-3,2.6,4.5,4)
    cord('Fur',foot,orange,[[x,-6,-3],[x,-11,-5],[x,-16.9,-3]],.63)
    oval(foot,orange,x,-11,-5,.82,1,.8,0,8)
    patch('Fur',web,10,6,(u,v)=>{
      const a=tau*u
      return [vec(x+3.3*sin(a)*v,-17.14+.24*cos(a),-3+v*(7.6-1.2*Math.abs(sin(a)))),col('#f49021')]
    },true,true)
    for(const k of [-1,0,1])
      cord('Fur',web,orange,[[x,-16.9,-3],[x+1.9*k,-17.15,1],[x+3.3*k,-17.18,4.7-1.13*Math.abs(k)]],.24)
    const cover=side+'Cover'
    oval(cover,'#796c58',s*8.4,3,-4,2.8,5.2,14,3)
    for(let k=0;k<7;k++){
      const tone=['#928678','#ad9c85','#746752',cream,blue,'#262b53',cream][k]
      oval(cover,tone,s*(10.84-.18*(k-3)**2),6.2-1.05*k,-6-k,.59,1.05,9-k*.46,3,far?8:16)
    }
    for(let j=0;j<4;j++){
      const id=side+panels[j],from=spans[j],width=spans[j+1]-from
      oval(id,'#837767',s*(from+.45*width),4,4-j*.65,width*.67,1.3,4.4,0,far?8:16)
      for(let row=0;row<(far?1:2);row++){
        const count=far?3:6
        for(let k=0;k<count;k++){
          const x=from+width*k/count,t=(x-7)/37,patchBlue=t>.16&&t<.62
          feather(id,vec(s*x,4+row*.75,7-4*t*t),vec(s*(2+3*t),-.7,-(row?10:20)*(1-.72*t**3)),
            vec(-s,0,-.33),width/count*1.32,row?'#887762':patchBlue?blue:charcoal,patchBlue?cream:'#786959')
        }
      }
    }
  }
  bind(far,(name,y)=>name==='Neck'?(y<8?['Body','Neck',clamp((y-2)/6)]:['Neck','Head',clamp((y-10)/4)]):[name,name,0])
}
await save('public/assets/wildlife/duck.glb')
