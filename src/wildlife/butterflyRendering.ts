import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Float32BufferAttribute, Group, InstancedMesh,
  Matrix4, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, SRGBColorSpace, Vector3, type Scene, type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Butterfly } from './butterflyBehavior'
import { butterflyLimit } from './butterflies'

// A copper forewing and scalloped hindwing, with dark veins radiating from
// the basal cell. Paint in wing space so every marking follows the hinge.
function pattern(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=640
  const c=canvas.getContext('2d')!
  const ink='#231b23'
  function spot(x:number,y:number,w:number,h:number,color:string,angle=0){
    c.fillStyle=color
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function panel(path:string,veins:string){
    const shape=new Path2D(path)
    c.save()
    c.clip(shape)
    const wash=c.createRadialGradient(90,312,20,140,314,380)
    wash.addColorStop(0,'#8d3b20')
    wash.addColorStop(.35,'#f87922')
    wash.addColorStop(.8,'#ffb332')
    wash.addColorStop(1,'#ffdf86')
    c.fillStyle=wash
    c.fill(shape)
    c.strokeStyle=ink
    c.lineWidth=92
    c.stroke(shape)
    c.lineWidth=7
    c.lineCap='round'
    c.stroke(new Path2D(veins))
    c.restore()
  }
  panel('M6 301 Q168 239 339 298 Q431 358 395 416 Q407 470 351 483 Q334 540 284 532 Q249 588 198 559 Q144 604 106 556 Q46 562 42 488 Q8 467 6 301Z',
    'M25 323 Q142 401 330 310 M142 353 L402 425 M121 353 L354 483 M107 349 L283 541 M88 352 L194 574 M66 344 L97 563 M48 340 L42 496')
  for(const [x,y,a] of [[83,509,-.6],[143,546,-.3],[225,539,.2],[303,506,.5],[361,457,.8],[383,392,1.2]]){
    spot(x,y,16,8,'#70c5cc',-a)
    spot(x-3,y+12,5,4,'#fffada')
  }
  panel('M6 325 C58 211 208 80 416 35 Q504 10 493 85 Q476 205 413 302 Q382 363 278 343 Q121 341 6 325Z',
    'M17 321 Q116 245 231 205 L296 227 L271 268 L32 322 M230 205 L300 68 M265 217 L407 52 M294 229 L474 135 M285 252 L452 222 M271 268 L414 304 M185 289 L302 348 M132 303 L169 338')
  c.fillStyle=ink
  c.fill(new Path2D('M281 94 Q345 111 357 191 L444 245 Q481 170 490 64 Q461 3 281 94'))
  for(const [x,y,w,h] of [[334,110,21,10],[372,134,22,12],[394,173,19,10],[414,205,12,9],[432,115,8,6]])
    spot(x,y,w,h,'#ffefb4',-.7)
  for(let i=0;i<10;i++){
    const t=i/9
    spot(470-69*t*t,66+219*t,6,5,'#fffde8')
    spot(451-68*t*t,74+220*t,4,4,'#fffde8')
  }
  for(let i=0;i<7;i++)spot(202+i*26,320+Math.sin(i*.5)*5,6,4,'#fff3ca')
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

function wing(){
  const points:number[]=[],uv:number[]=[],index:number[]=[]
  for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
    const u=i/8,v=j/8,k=points.length/3
    points.push(.001+.055*u,.003*Math.sin(u*Math.PI)-.004*u*v,.034-.068*v)
    uv.push(u,1-v)
    if(i&&j)index.push(k-10,k-9,k,k-10,k,k-1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function anatomy(){
  const pieces:BufferGeometry[]=[]
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,tint:string,angle=0){
    const g=new SphereGeometry(1,10,6).scale(w,h,d).rotateY(angle).translate(x,y,z)
    const color=new Color(tint),colors:number[]=[]
    for(let i=0;i<g.attributes.position.count;i++)colors.push(color.r,color.g,color.b)
    g.setAttribute('color',new Float32BufferAttribute(colors,3))
    pieces.push(g)
    return g
  }
  oval(0,0,-.009,.0023,.0025,.011,'#382528')
  oval(0,0,.003,.0037,.0038,.006,'#261d21')
  oval(0,.001,.01,.003,.003,.003,'#392323')
  for(const s of [-1,1]){
    oval(.0025*s,.001,.011,.0016,.002,.0016,'#151317')
    oval(.0045*s,.003,.019,.00032,.00032,.0094,'#25171c',.4*s)
    oval(.008*s,.003,.027,.00068,.00068,.0016,'#f6bc62',.4*s)
    for(let i=0;i<3;i++){
      oval(.003*s,-.004,.008-i*.005,.00038,.0051,.00038,'#25171c')
        .translate(-.003*s,.004,0).rotateZ(.62*s).translate(.003*s,-.004,0)
      oval(.002*s,.001,-.004-i*.004,.0006,.0007,.0008,'#fff2bc')
    }
  }
  const merged=mergeGeometries(pieces)
  for(const piece of pieces)piece.dispose()
  return merged
}

// The group owns the atlas and all draw buffers until disposal.
export function butterflyGroup(scene:Scene,map:Texture=pattern()){
  const group=new Group()
  const wings=new MeshLambertMaterial({map,side:DoubleSide,alphaTest:.35})
  const body=new MeshLambertMaterial({vertexColors:true})
  const tip=new MeshBasicMaterial({color:0x351826})
  const panel=wing()
  const parts=[
    new InstancedMesh(panel,wings,butterflyLimit),
    new InstancedMesh(panel.clone().scale(-1,1,1),wings,butterflyLimit),
    new InstancedMesh(anatomy(),body,butterflyLimit),
    new InstancedMesh(new SphereGeometry(1,6,4).scale(.00038,.0046,.00038).translate(0,-.0046,0),tip,butterflyLimit)
  ]
  for(const mesh of parts){
    mesh.frustumCulled=false
    mesh.count=0
    group.add(mesh)
  }
  scene.add(group)
  const root=new Matrix4(),local=new Matrix4(),angles=new Euler()
  function instance(slot:number){
    const mesh=parts[slot]
    mesh.setMatrixAt(mesh.count++,local.premultiply(root))
  }
  return {
    update(flock:Iterable<Butterfly>,camera:Vector3){
      for(const mesh of parts)mesh.count=0
      for(const b of flock){
        const d=camera.distanceToSquared(b.pose)
        if(d>18**2)continue
        root.makeRotationFromEuler(angles.set(b.pitch,b.yaw,b.bank,'YXZ')).setPosition(b.pose)
        for(let j=0;j<2;j++){
          local.makeRotationZ(j?-b.wing:b.wing)
          instance(j)
        }
        if(d>5**2)continue
        local.identity()
        instance(2)
        if(b.probe>.01){
          local.makeScale(1,b.probe,1).setPosition(0,.0006,.011)
          instance(3)
        }
      }
      for(const mesh of parts){
        mesh.visible=mesh.count>0
        if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
      }
    },
    dispose(){
      scene.remove(group)
      for(const mesh of parts){mesh.dispose();mesh.geometry.dispose()}
      for(const item of [wings,body,tip,map])item.dispose()
    }
  }
}
