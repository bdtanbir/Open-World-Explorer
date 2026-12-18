import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, type Scene, type Vector3 } from 'three'
import { wildlifeRandom } from './simulation'
import type { Population } from './population'
import type { TroutBehavior } from './troutBehavior'

// The seam follows the belly. Each side wraps from the cream belly through
// a lateral rose stripe to a dark, irregularly spotted olive back.
function skin(){
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=512
  const c=canvas.getContext('2d')!,random=wildlifeRandom(116)
  for(const side of [0,1]){
    c.save()
    if(side){c.translate(0,512);c.scale(1,-1)}
    const g=c.createLinearGradient(0,0,0,256)
    ;['#fff2cf','#d9d5ad','#b5bc99','#d08979','#899977','#536543','#344632'].forEach((v,i)=>g.addColorStop(i/6,v))
    c.fillStyle=g
    c.fillRect(0,0,768,256)
    for(let j=0;j<40;j++)for(let i=0;i<83;i++){
      c.beginPath()
      c.arc(i*8+(j%2)*4,j*7,5,-1,1)
      c.strokeStyle='rgba(255,252,218,'+(.12+random()*.42)+')'
      c.stroke()
    }
    for(let i=0;i<240;i++){
      c.beginPath()
      c.ellipse(random()*680,94+random()*175,2+random()*4,2+random()*3,random(),0,6.29)
      c.fillStyle='#232a21'
      c.fill()
    }
    c.strokeStyle='#51392f'
    c.lineWidth=3
    c.beginPath()
    c.moveTo(654,66)
    c.quadraticCurveTo(581,120,648,169)
    c.moveTo(768,119)
    c.lineTo(682,104)
    c.stroke()
    c.restore()
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  return map
}

function body(){
  const points:number[]=[],uv:number[]=[],indices:number[]=[]
  const widths=[.008,.011,.018,.025,.03,.032,.032,.029,.026,.019,0]
  for(let i=0;i<=40;i++){
    const k=Math.min(9,i>>2),r=widths[k]+(widths[k+1]-widths[k])*(i/4-k)
    for(let j=0;j<=32;j++){
      const a=j*Math.PI/16,n=points.length/3
      points.push(Math.sin(a)*r*.64,-Math.cos(a)*r,-.105+i*.00625)
      uv.push(i/40,j/32)
      if(i&&j)indices.push(n-34,n-33,n,n-34,n,n-1)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A fan of individually shaded rays around the fin insertion.
function fins(){
  const points:number[]=[],colors:number[]=[]
  function fan(root:number[],edge:number[][]){
    for(let i=1;i<edge.length;i++)for(let j=0;j<6;j++){
      points.push(...root)
      for(const t of [j/6,(j+1)/6])points.push(...edge[i].map((v,k)=>v*t+edge[i-1][k]*(1-t)))
      const color=new Color(j%2?0x996444:0x654934)
      for(let k=0;k<3;k++)colors.push(color.r,color.g,color.b)
    }
  }
  fan([0,0,-.087],[[0,.009,-.098],[0,.034,-.165],[0,0,-.151],[0,-.034,-.165],[0,-.009,-.098]])
  fan([0,.024,.035],[[0,.053,.008],[0,.049,-.011],[0,.025,-.03]])
  fan([0,.013,-.061],[[0,.024,-.077],[0,.01,-.084]])
  fan([0,-.016,-.035],[[0,-.037,-.064],[0,-.013,-.073]])
  for(const s of [-1,1])for(const z of [.075,.001])
    fan([s*.013,-.014,z],[[s*.041,-.026,z-.041],[s*.034,-.036,z-.05],[s*.009,-.026,z-.022]])
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

export function troutGroup(pop:Population,scene:Scene){
  const map=skin(),sphere=new SphereGeometry(1,12,8)
  const scales=new MeshStandardMaterial({map,roughness:.4,metalness:.15,side:DoubleSide})
  const rays=new MeshStandardMaterial({vertexColors:true,side:DoubleSide})
  const gold=new MeshStandardMaterial({color:0xe9b34e})
  const black=new MeshStandardMaterial({color:0x121813})
  const drops=new MeshStandardMaterial({color:0xc7efff,roughness:.1})
  const simple=new MeshStandardMaterial({color:0x748465})
  const group=new Group()
  scene.add(group)
  function model(f:TroutBehavior){
    const root=new Group(),detail=new Group(),low=new Mesh(sphere,simple)
    low.scale.set(.02,.03,.14)
    root.add(low,detail)
    const spray=new InstancedMesh(sphere,drops,22),matrix=new Matrix4()
    spray.frustumCulled=false
    group.add(root,spray)
    for(const s of [-1,1])for(const pupil of [false,true]){
      const eye=new Mesh(sphere,pupil?black:gold)
      eye.position.set(s*(pupil?.0135:.011),.007,.111)
      eye.scale.set(.003,pupil?.004:.007,pupil?.004:.007)
      detail.add(eye)
    }
    const parts=[new Mesh(body(),scales),new Mesh(fins(),rays)].map(mesh=>{
      detail.add(mesh)
      const p=mesh.geometry.attributes.position
      return {mesh,p,base:p.array.slice()}
    })
    return {
      update(camera:Vector3){
        const d=camera.distanceTo(f.center)
        root.visible=pop.isActive(f.fish)&&f.tier!=='dormant'&&d<27
        spray.visible=root.visible&&f.spray<.42
        if(!root.visible)return
        root.position.copy(f.center)
        root.rotation.set(f.pitch,f.motion.pose.yaw,0,'YXZ')
        detail.visible=d<10
        low.visible=!detail.visible
        if(!detail.visible)return
        const effort=Math.min(1,.23+f.motion.velocity.length())
        for(const {p,base} of parts){
          for(let i=0;i<p.count;i++){
            const z=p.getZ(i),t=(.11-z)/.275
            p.setX(i,base[3*i]+effort*t*t*.046*Math.sin(f.phase-5*t))
            if(Math.abs(base[3*i])>.022)p.setY(i,base[3*i+1]+.005*Math.sin(f.phase))
          }
          p.needsUpdate=true
        }
        if(spray.visible){
          const t=f.spray
          for(let i=0;i<spray.count;i++){
            const r=t*(.34+i%7*.11),y=t*(1.1+i%6*.19-4.905*t)
            const size=y>0?.005*(1-t):0
            matrix.makeScale(size,size*1.8,size).setPosition(Math.cos(i*2.4)*r,y,Math.sin(i*2.4)*r)
            spray.setMatrixAt(i,matrix)
          }
          spray.position.copy(f.impact)
          spray.instanceMatrix.needsUpdate=true
        }
      },
      dispose(){
        spray.dispose()
        for(const {mesh} of parts)mesh.geometry.dispose()
      }
    }
  }
  const models=pop.residents.flatMap(a=>a.trout?[model(a.trout)]:[])
  return {
    update(camera:Vector3){for(const m of models)m.update(camera)},
    dispose(){
      scene.remove(group)
      for(const m of models)m.dispose()
      for(const resource of [sphere,map,scales,rays,gold,black,drops,simple])resource.dispose()
    }
  }
}
