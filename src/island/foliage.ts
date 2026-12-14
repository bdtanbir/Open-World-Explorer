import { withScattering } from './scattering'
import {
  CanvasTexture, DoubleSide, MeshDepthMaterial, MeshLambertMaterial,
  RGBADepthPacking, SRGBColorSpace, type Material,
} from 'three'
import { randomStream } from './terrain'

// Four atlas cells: bark, deciduous spray, pine bough and fern. Drawing them
// once keeps the leaf silhouettes identical in the color and depth passes.
function atlas() {
  const canvas = document.createElement('canvas')
  const size = 512
  canvas.width = size * 4
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const random = randomStream()
  function line(x: number, y: number, u: number, v: number, width: number, tint: string) {
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.lineWidth = width
    ctx.strokeStyle = tint
    ctx.stroke()
  }
  ctx.fillStyle = '#ac9880'
  ctx.fillRect(0,0,size,size)
  for (let i=0; i<6500; i++) {
    const x = random()*size, y = random()*620-100
    line(x,y,x+random()*10-5,y+random()*105,1+random()*6,
      random()<.52 ? 'rgba(54,34,21,.22)' : 'rgba(254,239,212,.19)')
  }
  function leaf(x: number, y: number, angle: number, length: number, width: number) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.quadraticCurveTo(length*.4,width,length,0)
    ctx.quadraticCurveTo(length*.43,-width,0,0)
    const light = 61 + random()*33
    ctx.fillStyle = 'hsl(72,26%,'+light+'%)'
    ctx.fill()
    line(0,0,length*.8,0,1,'rgba(255,255,207,.4)')
    ctx.restore()
  }
  for (let cell=1; cell<=3; cell++) {
    ctx.translate(size,0)
    ctx.save()
    ctx.beginPath()
    ctx.rect(3,3,506,506)
    ctx.clip()
    const fern = cell===3, pine = cell===2
    const count = fern ? 21 : pine ? 15 : 9
    line(256,512,256,24,fern ? 5 : 9,'#99825b')
    for (let j=0; j<count; j++) {
      for (const side of [-1,1]) {
        const t = j/count
        const y = 476-420*t-random()*14
        const dx = side*(fern ? 160 : 194)*(1-t*t*.87)*(.8+random()*.28)
        const dy = -(fern ? 55 : 95)*(1-.45*t)
        if (fern) {
          leaf(256,y,Math.atan2(dy,dx),Math.hypot(dx,dy),16*(1-.55*t))
          continue
        }
        line(256,y,256+dx,y+dy,4,'#ab9869')
        const buds = pine ? 32 : 11
        for (let k=0; k<=buds; k++) {
          const f = k/buds
          const angle = Math.atan2(dy,dx)+(k%2 ? 1 : -1)*(.35+random()*.95)
          leaf(256+dx*f,y+dy*f,angle,(pine ? 46 : 62)*(.54+random()*.6),pine ? 7 : 22)
        }
      }
    }
    ctx.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function animate(material: Material, clock: {value: number}) {
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = clock
    if (material instanceof MeshLambertMaterial) {
      // Let light through the thin leaves. Fade cutouts close to the camera
      // along its center line, without cutting holes in solid trunks.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_begin>', `
          #include <normal_fragment_begin>
          #ifdef USE_MAP
            if (vMapUv.x > .25) normal *= faceDirection;
          #else
            normal *= faceDirection;
          #endif
        `)
        .replace('#include <alphatest_fragment>', `
          #include <alphatest_fragment>
          #ifdef USE_MAP
            if (vMapUv.x > .25) {
              diffuseColor.rgb /= max(.55,diffuseColor.a);
              float radius = .56 + .055*vViewPosition.z;
              float screen = length(vViewPosition.xy);
              float mask = smoothstep(radius*.65,radius,screen) + smoothstep(5.,8.,vViewPosition.z);
              if (mask < fract(dot(gl_FragCoord.xy,vec2(.754877,.56984)))) discard;
            }
          #endif
        `)
      shader.fragmentShader = withScattering(shader.fragmentShader)
    }
    shader.vertexShader = 'uniform float windTime; attribute float bend;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 world = (instanceMatrix * vec4(position,1.)).xyz;
        float gust = sin(dot(world.xz,vec2(.37,.23)) + windTime*1.68);
        float ripple = sin(world.z*2.7+world.x*1.8+windTime*3.25);
        vec3 offset = vec3(gust+.25*ripple, .13*ripple, .42*gust)*bend;
        transformed += transpose(mat3(instanceMatrix))*offset/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);
      `)
  }
}

export function vegetationMaterials() {
  const wind = {value: 0}
  const map = atlas()
  const leaves = new MeshLambertMaterial({
    vertexColors: true, side: DoubleSide, map, alphaTest: .31,
  })
  const depth = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking, side: DoubleSide, map, alphaTest: .31,
  })
  const grass = new MeshLambertMaterial({side: DoubleSide, vertexColors: true})
  for (const material of [leaves,depth,grass]) animate(material,wind)
  return { leaves, depth, grass, wind }
}
