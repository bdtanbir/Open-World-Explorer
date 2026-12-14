import {
  AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh,
  MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial,
} from 'three'
import { type Workshop } from './workshop'
import { crag, ivy } from './stonework'

export function falls(b:Workshop){
  const rng=b.random
  const surface=-b.base
  for(let i=-4;i<=4;i++){
    const height=7.36+3.06*Math.sin(i*2.59)**2
    crag(b,i*1.66,-4.32,2.03,2.85,height,-1,'#7f8880',.42)
    crag(b,i*1.71,-2.5,1.52,1.69,6.32+Math.sin(i)*.81,-1,'#64746f')
  }
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const x=s*(3.45+i*1.43)
      crag(b,x,-.58,1.49,1.82,7.41-i*1.51+rng(),-1,'#818f7c',.17*s)
      ivy(b,x,6.94-i*1.53,1.1,3.37)
    }
    for(let i=0;i<6;i++){
      const x=s*(3.6+rng()*3.65)
      crag(b,x,1.37,1.26,1.18,rng()*1.83,-1,'#858b7d')
    }
  }
  crag(b,.17,-.59,.85,1.34,6.72,-.83,'#626e6a')
  const first=b.structure.length
  crag(b,-4.3,2.28,1.08,.93,1.24,-1,'#899282')
  b.focus(first,[-4.3,1.08,2.95])

  // Streamlines accelerate as they leave the shelf. Staggered streaks
  // scroll independently from geometry, sharing the island sky clock.
  const flow=new MeshStandardMaterial({color:0xa0e8f2,roughness:.32,transparent:true,
    depthWrite:false,side:DoubleSide})
  const clock={value:0}
  flow.onBeforeCompile=shader=>{
    shader.uniforms.fallTime=clock
    shader.vertexShader='varying vec2 flowUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nflowUV=uv;')
    shader.fragmentShader=`
      uniform float fallTime;
      varying vec2 flowUV;
      float hash(vec2 p){return fract(sin(dot(p,vec2(47.73,87.23)))*27741.12);}
      float spray(vec2 p){
        vec2 cell=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
          mix(hash(cell+vec2(0,1)),hash(cell+vec2(1,1)),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=flowUV;
      float t=fallTime*.92;
      float foam=spray(vec2(p.x*22.,p.y*3.-t*3.))*.65+spray(vec2(p.x*81.,p.y*9.-t*11.))*.35;
      float edge=smoothstep(0.,.11,min(p.x,1.-p.x)-.055*(1.-foam));
      diffuseColor.rgb=mix(vec3(.08,.31,.34),vec3(.95,1.,1.09),smoothstep(.18,.81,foam+p.y*.14));
      diffuseColor.a=edge*(.29+.59*foam);
    `)
  }
  for(const s of [-1,1])for(let j=0;j<3;j++){
    const g=new PlaneGeometry(1,1,28,24)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      const t=uv.getY(i),u=uv.getX(i)
      const x=s*(1.73+.12*j)+(u-.5)*(2.32-s*.58+.86*t)
      position.setXYZ(i,x,surface+(6.29+s*.85)*(1-t*t)-.13,
        -1.44+3.04*t+.22*j+.17*Math.cos(17*u+j)+.063*Math.sin(52*u))
    }
    g.computeVertexNormals()
    const curtain=new Mesh(g,flow)
    curtain.renderOrder=2
    b.group.add(curtain)
  }
  const sprayGeometry=new BufferGeometry()
  const pos=new Float32BufferAttribute(480*3,3)
  sprayGeometry.setAttribute('position',pos)
  const spray=new Points(sprayGeometry,new PointsMaterial({
    size:.087,transparent:true,depthWrite:false,opacity:.38,blending:AdditiveBlending,color:0xc7f6ff,
  }))
  spray.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      'diffuseColor.a *= 1. - smoothstep(.12,.5,length(gl_PointCoord-.5));')
  }
  spray.renderOrder=3
  spray.frustumCulled=false
  b.group.add(spray)
  b.update=(time,distanceSq)=>{
    clock.value=time
    // The curtain remains visible at a distance, but individual droplets do not.
    spray.visible=distanceSq<52*52
    if(!spray.visible)return
    for(let i=0;i<pos.count;i++){
      const f=(time*(1.46+.51*Math.sin(i))+i*.713)%1
      const x=(i%2?1:-1)*(1.65+1.34*Math.sin(i*412.2))
      pos.setXYZ(i,x+f*Math.cos(i),surface+.06+f*(1-f)*(2.3+1.84*Math.sin(i*5.8)),1.4+f*1.4+.41*Math.cos(i*55))
    }
    pos.needsUpdate=true
  }
}
