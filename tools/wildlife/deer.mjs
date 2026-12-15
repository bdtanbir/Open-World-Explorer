// Run from the project root with node tools/wildlife/deer.mjs.
// Dimensions are centimetres, +Z forward. Share Rowan's surface tools.
import { writeFileSync } from 'node:fs'
import { Bone, BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial,
  Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { parts, patch, loft, sweep, cord, profile, vec, col, clamp, bell, sin, cos, tau } from '../explorer/mesh.mjs'

const root=new Group()
root.name='Roe'
const bones=[], ids={}
function joint(name,parent,x,y,z) {
  const b=new Bone()
  b.name=name
  const base=bones[ids[parent]]??root
  base.updateWorldMatrix(true,false)
  b.position.copy(base.worldToLocal(vec(x,y,z).multiplyScalar(.01)))
  base.add(b)
  ids[name]=bones.push(b)-1
}
joint('Spine','',0,62,0)
joint('Chest','Spine',0,62,14)
joint('Neck','Chest',0,70,30)
joint('Poll','Neck',0,96,48)
joint('Jaw','Poll',0,93,51)
joint('Crown','Poll',0,102,49)
for(const s of [-1,1]){
  const side=s<0?'L':'R'
  joint(side+'Ear','Poll',s*4,101,47)
  for(const fore of [true,false]){
    const id=side+(fore?'F':'H')
    const x=s*(fore?8:8.6)
    joint(id+'Upper',fore?'Chest':'Spine',x,fore?63:65,fore?28:-28)
    joint(id+'Lower',id+'Upper',x,45,fore?19:-16)
    joint(id+'Cannon',id+'Lower',x,24,fore?28:-35)
    joint(id+'Foot',id+'Cannon',x,5.5,fore?25.5:-32)
  }
}
root.updateMatrixWorld(true)
const rig=new Skeleton(bones)
const coat=new MeshStandardMaterial({vertexColors:true,roughness:.92})
const gloss=new MeshStandardMaterial({vertexColors:true,roughness:.23})
const mix=(a,b,t)=>col(a).lerp(col(b),clamp(t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const spot=(p,y,z,w,h)=>bell(p.y-y,h)*bell(p.z-z,w)

// Dorsal and ventral landmarks in longitudinal order. Rotating the ring
// planes through the brisket keeps the withers and throat on one surface.
// [top y,z, bottom y,z, half breadth]
const sections=[
 [61.5,-44,61.5,-44,0],[69,-43,55,-42,6],[75,-38,50,-37,10.8],
 [78,-31,49,-29,13.5],[77,-23,49,-22,13.7],[75,-14,47,-14,13.9],
 [74.5,-4,44,-3,14.6],[75,6,42.5,8,14.2],[76,15,42,19,12.9],
 [77,21,44,29,12.5],[78,25,51,35,11.9],[80,29,61,39,10.7],
 [84,32,70,42.5,9],[89,35,79,46,7.3],[94,38,86,49,6.2],
 [99,40,89,52,6.1],[102,43,88,54,7],[103.5,47,87.5,56.5,7.5],
 [103,51,87,59,7],[101,55,86.2,61,6.2],[97.5,59,85.3,63,5],
 [94.5,62.5,84.6,65,4.2],[92,66,84.6,67.5,3.7],[90,68,85,69,2.9],
 [87,69.45,87,69.45,0],
]
function body(far){
  patch('Fur','Body',far?14:48,far?32:120,(u,v)=>{
    const [ty,tz,by,bz,w]=profile(sections,v)
    const a=u*tau, t=.5+.5*cos(a)
    const p=vec(w*sin(a),by+(ty-by)*t,bz+(tz-bz)*t)
    const {y,z}=p
    // Soft planes of flank, shoulder blade, brow and cheek.
    p.x*=1+.06*spot(p,63,24,8,10)-.055*spot(p,57,-17,8,10)
      +.11*spot(p,92,54,4,3)-.06*spot(p,96,55,3,2)
    let c=mix('#c87b40','#70422d',.68*smooth((t-.52)*2)+.24*bell(z-34,5))
    c=mix(c,'#452f26',.65*bell(a<Math.PI?a:tau-a,.23))
    c=mix(c,'#edd1a4',smooth((.18-t)*6)*smooth((45-z)/9))
    c=mix(c,'#fff1ce',smooth((-z-37+(65-y)*.15)/3)*smooth((74-y)/5))
    c=mix(c,'#f5d6a3',.9*spot(p,80,46,5,8))
    if(v>.61) {
      c=mix(c,'#604436',.65*smooth((y-89)/10))
      c=mix(c,'#382922',.72*spot(p,95,56,5,2.8))
      c=mix(c,'#eed5aa',.88*spot(p,97,55,2.35,1.25)+.74*spot(p,94,56,2.6,1))
      c=mix(c,'#48362e',.85*spot(p,91,64,4.5,3))
      c=mix(c,'#f8e4c3',smooth((88.5-y)*.9)*smooth((z-55)/6))
      c=mix(c,'#392f28',smooth((z-66)/2)*smooth((y-86.4)/1.7))
    }
    if(v<.5)c=coatShade(p,c)
    return [p,c,u*3,v*5]
  },true,true)
}

function coatShade(p,c){
  const y=p.y,z=p.z
  const back=smooth((y-61)/17)
  let chestnut=mix('#c57a41','#664231',back*.88+.12*bell(z-28,10))
  chestnut=mix(chestnut,'#d5ac78',smooth((53-y)/15)*.55)
  const weight=smooth((Math.abs(p.x)-2)/5)*smooth((41-Math.abs(z))/7)
  return mix(c,chestnut,weight)
}
function limbs(far,s,id,fore){
  const x=fore?8:8.6, z=fore?25.5:-32
  const upper=fore ? [
    [24,2.2,2.9,28],[28,1.9,2.6,27],[35,2.6,3.7,24],[42,3.6,5,22],
    [47,4.1,6.5,22],[53,5,8.6,23],[61,5.6,9.5,24],[68,4.2,8,24],[70,1,2,22]
  ] : [
    [24,2.1,3.4,-35],[28,2.2,3.4,-33],[34,3.3,5.3,-28],[41,4.5,7.4,-23],
    [46,5.3,9.5,-23],[52,6,11.8,-26],[61,6.2,12.7,-28],[69,5.1,10,-28],[72,1,3,-28]
  ]
  const rows=[[3,1.45,1.7,z+1.3],[5,1.9,2.2,z],[7,1.65,2.2,z-.4],
    [11,1.32,1.57,z],[18,1.37,1.7,fore?27:-34],[22,1.65,2,fore?27.7:-35],...upper]
  loft('Fur',id,p=>{
    let c=mix('#805339','#b76833',smooth((p.y-18)/36))
    c=mix(c,'#e9c393',.7*smooth((8-Math.abs(p.x))/6))
    c=mix(c,'#56382a',.55*smooth((p.y-60)/11))
    return mix(mix(c,'#352824',smooth((11-p.y)/8)),coatShade(p,c),smooth((p.y-34)/10))
  },rows.map(([y,w,d,f])=>[y,w,d,f,s*x*(y>68?.83:1)]),{n:far?7:20,m:far?15:42})
  for(const toe of [-1,1]){
    loft('Fur',id+'Foot','#2e2522',[
      [0,.86,2.95,z+1.65,s*x+toe*.94],[.7,.91,3.15,z+1.7,s*x+toe*.92],
      [2.1,.92,2.65,z+1.36,s*x+toe*.88],[3.8,.8,1.8,z+.75,s*x+toe*.72],
      [4.4,.68,1.4,z+.6,s*x+toe*.64]],{n:far?5:10,m:far?3:7,power:.8})
  }
}

function oval(mat,bone,color,x,y,z,w,h,d,n=16){
  patch(mat,bone,n,n/2,(u,v)=>{
    const a=u*tau,b=(v-.5)*Math.PI
    return [vec(x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)),color]
  },true)
}
function face(far,s,side){
  const ear=side+'Ear'
  // Cupped pinna with a dark rim, warm interior and pale guard hairs.
  patch('Fur',ear,far?10:32,far?9:24,(u,t)=>{
    const a=u*tau, w=3.6*Math.pow(Math.max(.001,sin(Math.PI*t)),.66)*(1.15-.36*t)+.18
    const across=sin(a)*w, front=cos(a)
    const hollow=front>0 ? 1.28*front*front : 0
    const p=vec(s*(4+9.7*t)+.85*across,100+11.8*t-.52*across*s,
      47-5*t+w*(front*.5-hollow*.24)-.48*s*across)
    let c=mix('#8d5638','#402d28',smooth((t-.7)*3.5))
    if(front>.28)c=mix(c,'#efd2aa',smooth((front-.28)*4)*smooth((.96-t)*10))
    if(front>.5)c=mix(c,'#ad7261',.94*bell(t-.41,.32)*front)
    return [p,c,u,t*.7]
  },true,false,true)
  oval('Eyes','Poll','#241914',s*6.42,95.6,55.4,1.12,1.27,1.7,far?8:24)
  if(!far){
    oval('Eyes','Poll','#57311a',s*7.08,95.5,55.7,.57,.98,1.14)
    oval('Eyes','Poll','#100e0b',s*7.4,95.6,55.9,.36,.54,1.05)
    oval('Eyes','Poll','#ffffff',s*7.64,96.04,56.25,.125,.17,.2,8)
    cord('Fur','Poll','#38241b',[[s*6.9,95.3,53.8],[s*7.25,96.7,55],[s*6.7,96.6,56.5],[s*5.75,95.3,57.8]],.19)
    cord('Fur','Jaw','#493127',[[s*3.84,87.4,63],[s*3.78,86.7,66],[s*2.95,86.55,68.1],[s*1.5,86.56,69.04],[0,86.55,69.45]],.135)
    oval('Fur','Poll','#0e0c0c',s*1.91,89.45,69.46,.66,.3,.23)
  }
  // Short, three-point roe buck antlers. The crown joint also supports does.
  const beam=(rows)=>sweep('Fur','Crown',p=>mix('#654634','#e4cfa1',(p.y-105)/15),
    rows.map(([x,y,z,r])=>[s*x,y,z,r]),{n:far?5:10,m:far?rows.length:rows.length*3})
  beam([[3,101,49,1.4],[3.45,104,49,1.24],[4.6,107,49,1],[6.2,111,47,.82],[7.1,115,46,.62],[7.4,119,47,.43],[7.2,122,49,.045]])
  beam([[5.2,109,48, .8],[5.7,111.7,50,.64],[6.5,114.3,53,.05]])
  beam([[6.8,114,46,.65],[8,116,43,.45],[8.9,118,41,.055]])
  if(!far) oval('Fur','Crown','#8b7255',s*3.7,104.7,49,1.62,.64,1.6)
}


function weights(region,y,z,v){
  if(region==='Body'){
    const ring=v/5*(sections.length-1)
    if(ring<10) return ['Spine','Chest',smooth((z-3)/19)]
    if(ring<14) return ['Chest','Neck',smooth((ring-10)/3)]
    if(ring<17) return ['Neck','Poll',smooth((ring-14)/2.5)]
    return ['Poll','Jaw',smooth((89-y)/3)*smooth((z-54)/6)]
  }
  if(region.length===2){
    const body=region[1]==='F'?'Chest':'Spine'
    if(y>50)return [region+'Upper',body,smooth((y-50)/12)]
    if(y>34)return [region+'Lower',region+'Upper',smooth((y-39)/12)]
    if(y>12)return [region+'Cannon',region+'Lower',smooth((y-20)/8)]
    return [region+'Foot',region+'Cannon',smooth((y-4)/4)]
  }
  return [region,region,0]
}

for(const far of [false,true]){
  parts.clear()
  body(far)
  oval('Fur','Poll','#241d1b',0,89,68.1,3.38,1.94,1.96,far?8:24)
  for(const s of [-1,1]){
    const side=s<0?'L':'R'
    limbs(far,s,side+'F',true)
    limbs(far,s,side+'H',false)
    face(far,s,side)
  }
  for(const [material,{p,f,c,uv,seams,regions}] of parts){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(p,3))
    g.setAttribute('color',new Float32BufferAttribute(c,3))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.setIndex(f)
    g.computeVertexNormals()
    const n=g.attributes.normal
    for(const [a,b] of seams){
      const normal=vec(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize()
      for(const i of [a,b])n.setXYZ(i,normal.x,normal.y,normal.z)
    }
    // Continue the haunch and scapula normals across the inset limb lofts.
    if(material==='Fur') for(let i=0;i<p.length/3;i++){
      const x=p[3*i]*100,y=p[3*i+1]*100,z=p[3*i+2]*100
      const k=smooth((y-42)/10)*smooth((75-y)/5)*smooth((Math.abs(x)-4)/4)*smooth((38-Math.abs(z))/7)
      if(!k)continue
      const muscle=z>0 ? 23 : -27
      const blended=vec(Math.sign(x),.041*(y-60),.033*(z-muscle)*bell(z-muscle,12)).normalize()
      const v=vec(n.getX(i),n.getY(i),n.getZ(i)).lerp(blended,k*.92).normalize()
      n.setXYZ(i,v.x,v.y,v.z)
    }
    const indices=[],influence=[]
    let r=0
    for(let i=0;i<p.length/3;i++){
      if(regions[r+1]?.start===i)r++
      const [a,b,t]=weights(regions[r].name,p[i*3+1]*100,p[i*3+2]*100,uv[i*2+1])
      if(ids[a]==null || ids[b]==null || !Number.isFinite(t))throw Error('Invalid joint '+a)
      indices.push(ids[a],ids[b],0,0)
      influence.push(1-t,t,0,0)
    }
    g.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4))
    g.setAttribute('skinWeight',new Float32BufferAttribute(influence,4))
    const mesh=new SkinnedMesh(g,material==='Fur'?coat:gloss)
    mesh.name=(far?'Far':'Near')+material
    root.add(mesh)
    mesh.bind(rig)
    console.log(mesh.name,f.length/3,'triangles')
  }
}
// GLTFExporter only uses the binary reader for this texture-free asset.
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
const data=await new GLTFExporter().parseAsync(root,{binary:true})
writeFileSync('public/assets/wildlife/roe.glb',new Uint8Array(data))
