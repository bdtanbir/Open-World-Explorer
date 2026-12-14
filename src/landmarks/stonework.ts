import { PointLight, BufferGeometry, IcosahedronGeometry, Vector3, Float32BufferAttribute } from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { type Workshop, type Point, tau } from './workshop'

const {sin,cos,PI}=Math
const brass='#e2ad55', iron='#32514f'
const sandstone=['#d49267','#f1bd89','#c88860','#ecb992','#bf8366','#efc99d']

export function ivy(b:Workshop,x:number,y:number,z:number,length:number){
  const rand=b.random
  for(let k=0;k<6;k++){
    const start=x+(rand()-.5)*1.24
    const drop=length*(.42+.58*rand())
    const nodes:Point[]=[]
    for(let j=0;j<=10;j++){
      const t=j/10
      const px=start+.14*sin(8*t+k),py=y-drop*t,pz=z+.14*sin(3*t)+.035*k
      nodes.push([px,py,pz])
      for(const s of [-1,1]){
        const size=(.09+rand()*.14)*(1-.52*t)
        const angle=s*(.35+rand())
        const leaf:Point[]=[[0,0,0],[-.86,-.4,.08],[-.71,-1,.03],[0,-1.7,.22],[.68,-1,-.08],[.83,-.32,.08],[0,-.63,.45]]
        const g=new BufferGeometry().setFromPoints(leaf.map(([x,y,z])=>new Vector3(x*size,y*size,z*size)))
        g.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6])
        g.computeVertexNormals()
        b.add(g,'leaf',['#5d9031','#a3b936','#346a28','#6c9c38'][Math.floor(rand()*4)],[px,py,pz],[rand()*.6,rand()-.5,angle])
      }
    }
    b.line(nodes,.017,'#54452b','wood')
  }
}

// Uneven, fractured sections keep the strata readable around the silhouette.
export function crag(b:Workshop,x:number,z:number,w:number,d:number,top:number,base:number,color:string,lean=0){
  const n=9,points:number[]=[],faces:number[]=[]
  const rand=b.random
  const phase=rand()
  const sides=Array.from({length:n},()=>.86+.22*rand())
  const rings=[[0,1],[.48,1.06],[.86,.93],[1,.62]]
  for(let j=0;j<rings.length;j++)for(let i=0;i<n;i++){
    const [h,r]=rings[j],a=tau*i/n+phase
    const radius=sides[i]*r
    const k=j*n+i,next=j*n+(i+1)%n
    points.push(x+sin(a)*radius*w+h*lean,base+(top-base)*(h+(rand()-.5)*.094),z+cos(a)*radius*d)
    if(j)faces.push(k-n,next-n,k,k,next-n,next)
    if(j===0 && i>0 && i<n-1)faces.push(0,next,k)
    if(j===3 && i>0 && i<n-1)faces.push(3*n,k,next)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setIndex(faces)
  const flat=g.toNonIndexed()
  flat.computeVertexNormals()
  b.add(flat,'stone',color,[0,0,0],[0,0,0],true)
}

function sun(b:Workshop,x:number,y:number,z:number,r:number){
  b.rod([x,y,z-.1],[x,y,z],r,iron,'metal',r,false,32)
  for(const radius of [r,r*.74,r*.39])b.ring([x,y,z+.02],radius,.027,brass)
  for(let i=0;i<16;i++){
    const a=tau*i/16, rad=r*(i%2?.53:.64)
    b.rod([x+.39*r*sin(a),y+.39*r*cos(a),z+.028],[x+rad*sin(a),y+rad*cos(a),z+.028],.047,brass,'metal',.004)
  }
  b.add(new IcosahedronGeometry(r*.32,1),'metal',brass,[x,y,z])
}

export function gate(b:Workshop){
  const pick=()=>sandstone[Math.floor(b.random()*sandstone.length)]
  for(const s of [-1,1]){
    const x=s*2.35
    const first=b.structure.length
    for(let i=-2;i<7;i++){
      b.block([x,.23+i*.48,0],[1.41+b.random()*.07,.48,1.36],pick(),'stone',.056,[0,.04*(b.random()-.5),0])
    }
    for(const [y,w,h] of [[.36,1.9,.36],[.64,1.67,.18],[2.81,1.67,.21],[3.12,1.88,.38],[3.4,2,.18]])
      b.block([x,y,0],[w,h,w-.16],'#f8d49b','stone',.045)
    for(const dx of [-.51,.51])b.rod([x+dx,.71,.68],[x+dx,2.72,.68],.125,'#e6c08e','stone')
    sun(b,x,1.82,.79,.39)
    b.focus(first,[x,1.85,.81])
    for(let row=-2;row<10;row++){
      const count=Math.max(0,4-Math.floor(Math.max(0,row)*(s===1?.5:.33)))
      for(let i=0;i<count;i++){
        const px=s*(3.44+i*.84+(row%2)*.16)
        b.block([px,row*.47-.53,-.24],[.836,.47,1.04],pick(),'stone',.055,[0,.06*b.random(),0])
      }
    }
    for(let j=0;j<10;j++){
      const px=s*(3.6+b.random()*3),pz=.6+b.random()*2
      b.block([px,b.ground(px,pz)+.07,pz],[.48+b.random()*.41,.21+b.random()*.36,.48],pick(),'stone',.069,[.3*b.random(),b.random()*2,.26])
    }
    ivy(b,s*3.36,s>0?2.96:3.77,.42,2.24)
  }
  for(let i=0;i<17;i++){
    const arch=new RoundedBoxGeometry(1,1,1.46,2,.058)
    const p=arch.attributes.position
    for(let j=0;j<p.count;j++){
      const a=(i+.5+.989*p.getX(j))*PI/17,r=2.41+p.getY(j)*(i===8?1.98:1.53)
      p.setXYZ(j,cos(a)*r,3.4+sin(a)*r,p.getZ(j)+(i===8?.14:0))
    }
    arch.computeVertexNormals()
    b.add(arch,'stone',i===8?'#ffe0a6':pick(),[0,0,0],[0,0,0],true)
  }
  sun(b,0,5.89,1,.52)
  for(const r of [1.73,2.98]){
    const path:Point[]=Array.from({length:30},(_,i)=>[r*cos(i*PI/29),3.42+r*sin(i*PI/29),.734])
    b.line(path,.061,'#ffd491','stone')
  }
  ivy(b,-1.45,6.04,.86,2.18)
  ivy(b,2.62,4.63,.78,1.73)
}

export function grotto(b:Workshop){
  const glow=new PointLight(0x68dcff,23,6,1.65)
  glow.position.set(0,2.88,-1.66)
  b.group.add(glow)
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const z=1.1-i*1.62
      crag(b,side*3.73,z,1.96,1.56,4.82+b.random()*1.33,-2,'#646875',-.28*side)
      crag(b,side*5.54,z,2.41,2.14,2.2+b.random()*2.6,-2.5,'#99957b',-.74*side)
    }
    for(let i=0;i<3;i++){
      crag(b,side*(2.32+i*1.45),2.65,1.04,1.3,3.28-i*.82,-2,'#797c70',.39*side)
    }
    ivy(b,side*2.63,4.63,2.17,2.65)
  }
  crag(b,0,-5.88,3.49,2,6.4,0,'#384353')
  for(let i=0;i<4;i++){
    crag(b,0,.76-i*1.96,3.78,1.84,6.07+i*.24,3.83+i*.37,'#626c65')
  }
  // A recessed blue geode catches light at the end of the walkable chamber.
  for(let i=0;i<32;i++){
    const x=(i%2?1:-1)*(1.53+b.random()*4.62),z=2.25+b.random()*2.3
    const r=.14+b.random()*.49
    crag(b,x,z,r,r*1.36,b.ground(x,z)+r*.69,b.ground(x,z)-.58,'#999896')
  }
  const start=b.structure.length
  crag(b,0,-3.68,1.37,.92,1.95,.38,'#353e57')
  // A broad bedding plane gives the capsule one continuous face at the seam.
  b.block([0,1.1,-3.21],[2.24,1.54,1.69],'#47576d','stone',.13)
  for(let i=0;i<31;i++){
    const x=(b.random()-.5)*2.16,z=-3.36+b.random()*.57
    const h=2.04+b.random()**2*1.98,r=.11+b.random()*.22
    const points:Vector3[]=[]
    for(let k=0;k<6;k++){
      const a=tau*k/6
      points.push(new Vector3(x+r*sin(a),1.38,z+r*cos(a)))
      points.push(new Vector3(x*1.51+r*sin(a),h-.57*b.random(),z+.21+r*cos(a)))
    }
    points.push(new Vector3(x*1.62,h+.14,z+.32))
    b.add(new ConvexGeometry(points),'metal',['#158c99','#02678c','#56e7cc','#2176a3'][i%4],[0,0,0],[0,0,0],true)
  }
  b.focus(start,[0,2.1,-2.49])
  for(let i=0;i<24;i++){
    const x=(b.random()-.5)*5,z=.6-b.random()*4.7
    b.rod([x,4.58,z],[x+.1,3.6+b.random()*.57,z],.19,'#5f655e','stone',.014)
  }
  ivy(b,-.9,5.83,2.46,2.27)
  ivy(b,.74,5.91,2.45,1.49)
}
