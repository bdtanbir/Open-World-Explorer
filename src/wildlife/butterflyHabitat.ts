import { Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { HomeGrid, distanceSq } from './spatial'

export type Landing={point:Vector3,bend:number}
export type Meadow={x:number,z:number,seed:number,flowers:Landing[],blades:Landing[]}

// Read only the surviving scenery batches so sheltered or culled planting
// candidates never become perches. A bloom shares its XZ with a grass tuft.
export function butterflyMeadows(group:Group){
  const blooms=new Map<number,Map<number,Landing>>()
  const matrix=new Matrix4()
  for(const mesh of group.children){
    if(!(mesh instanceof InstancedMesh)||mesh.name!=='flower')continue
    const top=mesh.geometry.boundingBox
    if(!top)mesh.geometry.computeBoundingBox()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const point=new Vector3(0,mesh.geometry.boundingBox!.max.y,0).applyMatrix4(matrix)
      const row=blooms.get(point.x)??new Map()
      row.set(point.z,{point,bend:0})
      blooms.set(point.x,row)
    }
  }
  const grid=new HomeGrid<Meadow>(),patches:Meadow[]=[],nearby:Meadow[]=[]
  for(const mesh of group.children){
    if(!(mesh instanceof InstancedMesh)||mesh.name!=='grass')continue
    const {position,bend}=mesh.geometry.attributes
    let tip=0
    for(let j=1;j<position.count;j++)if(position.getY(j)>position.getY(tip))tip=j
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const x=matrix.elements[12],z=matrix.elements[14]
      const flower=blooms.get(x)?.get(z)
      if(!flower||flower.point.y-matrix.elements[13]<.18)continue
      grid.nearby(flower.point,3.4,nearby)
      let patch=nearby.sort((a,b)=>distanceSq(a,flower.point)-distanceSq(b,flower.point))[0]
      if(!patch){
        patch={x,z,seed:patches.length+117,flowers:[],blades:[]}
        grid.add(patch)
        patches.push(patch)
      }
      patch.flowers.push(flower)
      patch.blades.push({point:new Vector3().fromBufferAttribute(position,tip).applyMatrix4(matrix),bend:bend.getX(tip)})
    }
  }
  return patches.filter(p=>p.flowers.length>=2)
}

// Match the grass vertex displacement in foliage.ts. Flower heads are rigid.
export function contact(site:Landing,wind:number,out:Vector3){
  const {point,bend}=site
  out.copy(point)
  if(bend){
    const gust=Math.sin(point.x*.37+point.z*.23+wind*1.68)
    const ripple=Math.sin(point.z*2.7+point.x*1.8+wind*3.25)
    out.x+=(gust+.25*ripple)*bend
    out.y+=.13*ripple*bend
    out.z+=.42*gust*bend
  }
  out.y+=.008
  return out
}
