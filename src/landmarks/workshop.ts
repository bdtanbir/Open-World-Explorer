import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Object3D, Quaternion, TorusGeometry, TubeGeometry,
  CatmullRomCurve3, Vector3, type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { randomStream } from '../island/terrain'
import type { Site } from './sites'

export type Point = [number, number, number]
export type Finish = 'stone'|'wood'|'metal'|'cloth'|'leaf'
export type Palette = Record<Finish,MeshStandardMaterial>
export const v=(a:Point)=>new Vector3(...a)
const up=new Vector3(0,1,0)
export const tau=Math.PI*2

// Emit triangles once per material and site. Collision meshes share the
// transformed coordinates of structural pieces, omitting trim and foliage.
export class Workshop {
  private batches=new Map<Material,{p:number[],n:number[],uv:number[],colors:number[],indices:number[]}>()
  private transform=new Object3D()
  readonly group=new Group()
  readonly structure:number[]=[]
  readonly features:{vertices:number[],anchor:Point}[]=[]
  readonly random=randomStream()
  readonly base:number
  update?: (time:number,distanceSq:number)=>void

  constructor(readonly site:Site, private height:(x:number,z:number)=>number, private materials:Palette){
    this.base=height(site.x,site.z)+(site.id==='spire'?.29:0)
    this.group.position.set(site.x,this.base,site.z)
    this.group.name=site.name
  }
  ground(x:number,z:number){return this.height(this.site.x+x,this.site.z+z)-this.base}

  add(g:BufferGeometry,finish:Finish,color:string,at:Point,rot:Point|Quaternion=[0,0,0],solid=false){
    const material=this.materials[finish]
    let batch=this.batches.get(material)
    if(!batch){
      batch={p:[],n:[],uv:[],colors:[],indices:[]}
      this.batches.set(material,batch)
    }
    const t=this.transform
    t.position.set(...at)
    if(rot instanceof Quaternion)t.quaternion.copy(rot)
    else t.rotation.set(...rot)
    t.updateMatrix()
    g.applyMatrix4(t.matrix)
    const {position,normal,uv}=g.attributes
    const tint=new Color(color)
    // Keep shared vertices when batching. UV and normal seams stay intact.
    const offset=batch.p.length/3
    for(let j=0;j<position.count;j++){
      const x=position.getX(j),y=position.getY(j),z=position.getZ(j)
      const a=normal.getX(j),b=normal.getY(j),c=normal.getZ(j)
      batch.p.push(x,y,z)
      batch.n.push(a,b,c)
      const shade=.84+.16*b
      batch.colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
      if(finish==='stone'){
        const top=Math.abs(b)>Math.max(Math.abs(a),Math.abs(c))
        batch.uv.push((Math.abs(c)>Math.abs(a)||top?x:z)*.42,(top?z:y)*.42)
      }else batch.uv.push(uv?.getX(j)??0,uv?.getY(j)??0)
    }
    for(let i=0;i<(g.index?.count??position.count);i++){
      const j=g.index?.getX(i)??i
      batch.indices.push(offset+j)
      if(solid)this.structure.push(position.getX(j),position.getY(j),position.getZ(j))
    }
    g.dispose()
  }

  // Transfer the most recently added solid parts to their own queryable collider.
  focus(start:number,anchor:Point){
    this.features.push({vertices:this.structure.splice(start),anchor})
  }

  block(at:Point,size:Point,color:string,finish:Finish='stone',radius=.045,rot:Point=[0,0,0],solid=true){
    const g=new RoundedBoxGeometry(...size,1,radius)
    this.add(g,finish,color,at,rot,solid)
  }

  rod(a:Point,b:Point,r:number,color:string,finish:Finish='wood',end=r,solid=false,sides=10){
    const dir=v(b).sub(v(a))
    const g=new CylinderGeometry(end,r,dir.length(),sides)
    this.add(g,finish,color,v(a).lerp(v(b),.5).toArray(),new Quaternion().setFromUnitVectors(up,dir.normalize()),solid)
  }

  line(points:Point[],r:number,color:string,finish:Finish='metal',solid=false){
    const curve=new CatmullRomCurve3(points.map(v))
    this.add(new TubeGeometry(curve,points.length*3,r,6),finish,color,[0,0,0],[0,0,0],solid)
  }
  ring(at:Point,r:number,thick:number,color:string,rot:Point=[0,0,0],finish:Finish='metal',solid=false){
    this.add(new TorusGeometry(r,thick,6,48),finish,color,at,rot,solid)
  }

  // A parametric sheet for curved planking, sailcloth and masonry wedges.
  sheet(nx:number,ny:number,point:(u:number,w:number)=>Point,color:string,finish:Finish,solid=false){
    const p:number[]=[],uv:number[]=[],indices:number[]=[]
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const k=p.length/3
      p.push(...point(i/nx,j/ny))
      uv.push(i/nx,j/ny)
      if(i&&j)indices.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(p,3))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g,finish,color,[0,0,0],[0,0,0],solid)
  }

  finish(){
    for(const [material,{p,n,uv,colors,indices}] of this.batches){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(p,3))
      g.setAttribute('normal',new Float32BufferAttribute(n,3))
      g.setAttribute('color',new Float32BufferAttribute(colors,3))
      g.setAttribute('uv',new Float32BufferAttribute(uv,2))
      g.setIndex(indices)
      const mesh=new Mesh(g,material)
      mesh.castShadow=mesh.receiveShadow=true
      this.group.add(mesh)
    }
    this.batches.clear()
  }
}
