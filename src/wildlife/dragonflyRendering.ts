import {
  BufferGeometry,CanvasTexture,Color,DoubleSide,Euler,Float32BufferAttribute,Group,InstancedMesh,
  Matrix4,MeshBasicMaterial,MeshStandardMaterial,SphereGeometry,SRGBColorSpace,Vector3,type Scene,type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Dragonfly } from './dragonflyBehavior'
import { dragonflyLimit } from './dragonflies'

function membrane(){
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=192
  const c=canvas.getContext('2d')!
  const shape=new Path2D('M0 89 Q245 6 654 15 C806 16 787 126 643 138 Q315 201 122 135 L0 105Z')
  c.clip(shape)
  const wash=c.createLinearGradient(0,0,768,180)
  wash.addColorStop(0,'#e58a25cc')
  wash.addColorStop(.22,'#9dedfa66')
  wash.addColorStop(.66,'#b4def942')
  wash.addColorStop(1,'#d8faff99')
  c.fillStyle=wash
  c.fill(shape)
  c.strokeStyle='#204054a0'
  c.lineWidth=1.6
  for(let row=0;row<9;row++)for(let i=0;i<27;i++){
    const x=i*30+(row%2)*15,y=row*23
    c.stroke(new Path2D(`M${x} ${y}l15 7v16l-15 7`))
  }
  c.strokeStyle='#192e3b'
  c.lineWidth=9
  c.stroke(shape)
  c.lineWidth=4
  c.stroke(new Path2D('M0 96 Q380 11 743 43 M0 98 Q340 59 758 72 M0 101 Q420 154 750 93 M128 82 L214 115 L353 70 L455 121 M389 69 L367 23'))
  c.fillStyle='#832f13'
  c.fill(new Path2D('M598 17 L679 17 L691 39 L615 34Z'))
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

function panel(side:number,rear:boolean){
  const points:number[]=[],uv:number[]=[],index:number[]=[]
  for(let j=0;j<=4;j++)for(let i=0;i<=10;i++){
    const u=i/10,v=j/4,k=points.length/3
    points.push(side*(.003+u*(rear?.064:.069)),.003*Math.sin(u*Math.PI)-.002*v,
      (rear?-.004:.004)+(rear?-.016:.012)*u+(.5-v)*(rear?.025:.019))
    uv.push(u,1-v)
    if(i&&j)index.push(k-12,k-11,k,k-12,k,k-1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(index)
  return g
}

function anatomy(){
  const pieces:BufferGeometry[]=[]
  const ink='#091e30',blue='#18cffe'
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,tint:string,angle=0){
    const g=new SphereGeometry(1,12,8).scale(w,h,d).rotateZ(angle).translate(x,y,z)
    const color=new Color(tint),colors:number[]=[]
    for(let i=0;i<g.attributes.position.count;i++)colors.push(color.r,color.g,color.b)
    g.setAttribute('color',new Float32BufferAttribute(colors,3))
    pieces.push(g)
  }
  oval(0,0,0,6,6,12,ink)
  oval(0,1,14,7,5,5,'#137777')
  oval(0,-1,17,4,2,2,'#e0c263')
  for(let i=0;i<10;i++){
    const r=3.4-i*.15,z=-12-i*6
    oval(0,0,z,r,r,5,ink)
    oval(0,.35,z+.5,r+.08,r,3.3,i===6||i===9?'#175483':blue)
    oval(0,r,z,.65,.55,3,ink)
  }
  for(const s of [-1,1]){
    oval(s*4,2,15,5,5,5,'#00bdae')
    oval(s*5,3,17,3.8,3.6,3.4,'#075365')
    oval(s*6,5,19,.95,.95,.95,'#ecffff')
    oval(s*4,3,1,1.6,2.3,9,blue,-s*.55)
    oval(s*5,0,2,1.4,1.7,7,'#8ff9bc')
    oval(s*1,0,-70,.7,.7,3,ink)
    for(let i=0;i<3;i++){
      oval(s*5,-3,7-i*6,.55,4.7,.55,ink,s*.99)
      oval(s*8,-6,7-i*6,.42,3,.42,ink,-s*.35)
    }
  }
  const body=mergeGeometries(pieces).scale(.001,.001,.001)
  for(const g of pieces)g.dispose()
  return body
}

export function dragonflyGroup(scene:Scene,map:Texture=membrane()){
  const group=new Group()
  const wings=new MeshBasicMaterial({map,transparent:true,depthWrite:false,side:DoubleSide})
  wings.forceSinglePass=true
  const body=new MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.32})
  const distant=new MeshBasicMaterial({color:'#1995b6'})
  const gnat=new MeshBasicMaterial({color:'#422e19'})
  const parts=[1,-1,1,-1].map((s,i)=>new InstancedMesh(panel(s,i>=2),wings,dragonflyLimit) as InstancedMesh)
  parts.push(new InstancedMesh(anatomy(),body,dragonflyLimit),
    new InstancedMesh(new SphereGeometry(1,6,4).scale(.006,.006,.045).translate(0,0,-.025),distant,dragonflyLimit),
    new InstancedMesh(new SphereGeometry(.0028,6,4),gnat,dragonflyLimit))
  for(const part of parts){
    part.frustumCulled=false
    part.count=0
    group.add(part)
  }
  scene.add(group)
  const root=new Matrix4(),local=new Matrix4(),angles=new Euler()
  return {
    update(flock:Iterable<Dragonfly>,camera:Vector3){
      for(const m of parts)m.count=0
      for(const b of flock){
        const d=camera.distanceToSquared(b.pose)
        if(d>16**2)continue
        root.makeRotationFromEuler(angles.set(b.pitch,b.yaw,b.bank,'YXZ')).setPosition(b.pose)
        const mesh=parts[d<5**2?4:5]
        mesh.setMatrixAt(mesh.count++,root)
        if(b.activity==='hunt'&&d<5**2){
          parts[6].setMatrixAt(parts[6].count++,local.makeTranslation(b.gnat))
        }
        if(d>10**2)continue
        for(let i=0;i<4;i++){
          const angle=i<2?b.fore:b.hind
          local.makeRotationZ(i%2?-angle:angle).setPosition(0,.004,0)
          parts[i].setMatrixAt(parts[i].count++,local.premultiply(root))
        }
      }
      for(const m of parts){
        m.visible=m.count>0
        if(m.visible)m.instanceMatrix.needsUpdate=true
      }
    },
    dispose(){
      scene.remove(group)
      for(const m of parts){m.dispose();m.geometry.dispose()}
      for(const resource of [map,wings,body,distant,gnat])resource.dispose()
    }
  }
}
