import { withScattering } from './scattering'
import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import { MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'

const sets = {
  grass: 'leafy_grass', sand: 'coast_sand_01', soil: 'brown_mud_03', rock: 'rock_face_03',
}
const maps = Object.entries(sets).flatMap(([key, name]) =>
  ['diff', 'nor_gl', 'rough'].map(layer => ({
    uniform: key + '_' + layer, url: '/terrain/' + name + '_' + layer + '.jpg', color: layer === 'diff',
  })),
)

const varyings = `
  varying vec3 groundPosition;
  varying vec3 groundNormal;
  varying vec4 groundMask;
`

// Surface gradients in world space allow us to blend the normal maps before
// projecting them onto the actual slope. Y is up and the ground UV axes are X,-Z.
const surface = `
  struct Surface { vec3 albedo; vec3 gradient; float rough; };
  Surface layer(sampler2D base, sampler2D bump, sampler2D finish, vec2 uv) {
    vec2 xy = texture2D(bump, uv).rg * 2.0 - 1.0;
    return Surface(texture2D(base, uv).rgb, vec3(xy.x, 0., -xy.y), texture2D(finish, uv).r);
  }
  Surface blendSurface(Surface a, Surface b, float t) {
    return Surface(mix(a.albedo,b.albedo,t),mix(a.gradient,b.gradient,t),mix(a.rough,b.rough,t));
  }
  Surface granite(vec3 p, vec3 n) {
    vec3 w = pow(abs(n), vec3(4.));
    w /= w.x + w.y + w.z;
    Surface top = layer(rock_diff, rock_nor_gl, rock_rough, vec2(p.x,-p.z));
    Surface side = layer(rock_diff, rock_nor_gl, rock_rough, p.zy);
    Surface front = layer(rock_diff, rock_nor_gl, rock_rough, p.xy);
    vec3 grad = top.gradient*w.y + vec3(0.,-side.gradient.z,side.gradient.x)*w.x
      + vec3(front.gradient.x,-front.gradient.z,0.)*w.z;
    vec3 stone = top.albedo*w.y + side.albedo*w.x + front.albedo*w.z;
    return Surface(mix(stone,vec3(dot(stone,vec3(.24,.64,.12))),.72)*vec3(.92,1.,1.06),
      grad, dot(vec3(side.rough,top.rough,front.rough),w));
  }
`

const biomes = `
  vec3 p = groundPosition;
  vec3 up = normalize(groundNormal);
  vec2 uv = vec2(p.x,-p.z);
  float patchiness = groundMask.x;
  float forest = groundMask.y;
  float path = groundMask.z;
  float canopy = groundMask.w;
  Surface grass = layer(grass_diff, grass_nor_gl, grass_rough, uv/3.4);
  Surface sand = layer(sand_diff, sand_nor_gl, sand_rough, uv/4.8);
  Surface soil = layer(soil_diff, soil_nor_gl, soil_rough, uv/3.8);
  Surface rock = granite(p/7.5,up);
  // A second, oblique scale breaks up repetition and erodes the borders.
  float grain = texture2D(soil_diff, mat2(.8,.6,-.6,.8)*uv/14.).r;
  float variation = clamp((grain-.09)*3.5 + (grass.albedo.g-.24)*.55,-.45,.45);
  float altitude = p.y + patchiness*.55 + variation;
  float slope = 1.-up.y;
  float cliff = smoothstep(.085,.28,slope + variation*.10 + patchiness*.035);
  float alpine = smoothstep(23.,42.,altitude + patchiness*6. + variation*7.);
  float shore = 1.-smoothstep(.52,1.85,altitude);
  float woodland = clamp(forest*.68 + canopy*.75,0.,1.);
  float dirt = smoothstep(.25,.92, max(path,woodland*.83) + variation*.72 + slope*.55);
  grass.albedo *= mix(vec3(.59,1.28,.42),vec3(.24,.66,.29),woodland);
  grass.albedo *= 1. + patchiness*.28;
  grass.gradient *= .66;
  soil.albedo *= vec3(1.85,1.62,1.32);
  sand.albedo *= vec3(2.16,2.24,2.44);
  float wet = 1.-smoothstep(.02,.54,p.y+variation*.18);
  sand.albedo *= 1.-.44*wet;
  sand.rough = mix(sand.rough,.34,wet);
  Surface ground = blendSurface(grass,soil,dirt);
  ground = blendSurface(ground,sand,shore*(1.-.58*path));
  ground = blendSurface(ground,rock,max(cliff,alpine));
  float snow = smoothstep(48.,61.,p.y + patchiness*6. + variation*12. - slope*29.);
  ground.albedo = mix(ground.albedo,vec3(.74,.82,.89)*(.67+rock.albedo.r),snow);
  ground.gradient *= 1.-snow*.62;
`

function material(textures: Texture[], boulder: boolean) {
  const selected = maps.filter(m => !boulder || m.uniform.startsWith('rock_'))
  const result = new MeshStandardMaterial({ vertexColors: !boulder })
  result.customProgramCacheKey = () => boulder ? 'island-stone' : 'island-terrain'
  result.onBeforeCompile = shader => {
    maps.forEach(({uniform},i) => { shader.uniforms[uniform] = { value: textures[i] } })
    shader.vertexShader = varyings + (boulder ? '' : 'attribute vec4 biome;\n') +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${boulder ? `
          groundPosition = (instanceMatrix * vec4(position,1.)).xyz;
          groundNormal = mat3(instanceMatrix) * normal;
          groundMask = vec4(0.);
        ` : `
          groundPosition = position;
          groundNormal = normal;
          groundMask = biome;
        `}
      `)
    shader.fragmentShader = varyings +
      selected.map(m => 'uniform sampler2D '+m.uniform+';').join('\n') + surface +
      shader.fragmentShader.replace('#include <map_fragment>', `
        ${boulder ? 'Surface ground = granite(groundPosition/3.5,normalize(groundNormal));' : biomes}
        diffuseColor.rgb *= ground.albedo;
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ground.rough,.28,1.);')
        .replace('#include <normal_fragment_maps>', `
          vec3 perturb = mat3(viewMatrix)*ground.gradient;
          normal = normalize(normal + (perturb-normal*dot(normal,perturb))*.85);
        `)
    shader.fragmentShader = withScattering(shader.fragmentShader)
  }
  return result
}

export function useGroundMaterials() {
  const textures = useLoader(TextureLoader, maps.map(m => m.url))
  return useMemo(() => {
    textures.forEach((texture,i) => {
      if (maps[i].color) texture.colorSpace = SRGBColorSpace
      texture.wrapS = texture.wrapT = RepeatWrapping
      texture.anisotropy = 2
    })
    return { ground: material(textures,false), boulder: material(textures,true), rock:textures.slice(-3) }
  },[textures])
}
