import { writeFileSync } from 'node:fs'
import { Bone, BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial,
  Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { parts,vec } from '../explorer/mesh.mjs'

// Species generators supply joint locations in centimetres and emit patches
// into the shared mesh builder, one level of detail at a time.
export function wildlifeRig(name,roughness,shine){
  const root=new Group()
  root.name=name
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

  const coat=new MeshStandardMaterial({vertexColors:true,roughness})
  const gloss=new MeshStandardMaterial({vertexColors:true,roughness:shine})
  let rig
  function bind(far,weights,blendNormals){
    if(!rig){
      root.updateMatrixWorld(true)
      rig=new Skeleton(bones)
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
      if(material==='Fur')blendNormals?.(p,n)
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

  async function save(file){
    // GLTFExporter only uses the binary reader for this texture-free asset.
    globalThis.FileReader=class {
      async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
    }
    const data=await new GLTFExporter().parseAsync(root,{binary:true})
    writeFileSync(file,new Uint8Array(data))
  }
  return {joint,bind,save}
}
