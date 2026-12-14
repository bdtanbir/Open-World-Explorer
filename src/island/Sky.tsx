import { useEffect, useMemo } from 'react'
import { BackSide, DataTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three'
import { randomStream } from './terrain'
import { cycleShader, type Atmosphere } from './atmosphere'

function noiseMap() {
  const random = randomStream()
  const tex = new DataTexture(Uint8Array.from({length:256*256},()=>random()*256),256,256,RedFormat)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.magFilter = tex.minFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

const sky = `
  varying vec3 direction;
  uniform vec3 sunDir, moonDir, horizon, zenith, cloudLight;
  ${cycleShader}
  uniform sampler2D noiseTex;

  float noise(vec2 p) {
    vec2 f = fract(p);
    return texture2D(noiseTex,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
  }
  float field(vec2 p) {
    mat2 rotate = mat2(1.64,1.23,-1.23,1.64);
    float f = 0.;
    float amp = .52;
    for (int i=0;i<5;i++) {
      f += amp*noise(p);
      p = rotate*p + vec2(4.7,12.3);
      amp *= .49;
    }
    return f;
  }
  float stars(vec3 d,float density) {
    // Stereographic coordinates keep the stars stable as the camera orbits.
    vec2 uv = d.xz/(1.+d.y)*density;
    vec2 id = floor(uv);
    float seed = noise(id);
    vec2 center = vec2(noise(id+17.),noise(id-39.))*.72+.14;
    float r = length(fract(uv)-center);
    float shine = .84+.16*sin(drift*1.6+seed*233.);
    return smoothstep(.91,1.,seed)*(1.-smoothstep(.015,.155,r))*shine;
  }
  void main() {
    vec3 d = normalize(direction);
    float y = max(d.y,0.);
    float sd = max(dot(d,sunDir),0.);
    float md = max(dot(d,moonDir),0.);
    float above = smoothstep(-.016,.015,d.y);
    float sunUp = smoothstep(-.08,.04,sunDir.y);
    vec3 color = mix(horizon,zenith,1.-exp(-y*4.25));
    color += gold*vec3(.54,.095,.012)*exp(-y*8.)*above;
    vec3 sunlight = mix(vec3(1.,.46,.11),vec3(1.,.94,.78),daylight);
    color += sunlight * sunUp * (.27*pow(sd,7.)+.72*pow(sd,95.)+1.6*pow(sd,700.));
    float disk = 1.-smoothstep(.023,.025,length(d-sunDir));
    color += disk * above * vec3(3.,2.1,1.35);
    if (night>.001 && y>.005) {
      color += (stars(d,115.)+.49*stars(d,189.))*night*smoothstep(.01,.15,y)*vec3(.85,.93,1.);
      vec3 m = d-moonDir;
      float radius = length(m)/.034;
      float glow = .042*pow(md,22.)+.18*pow(md,340.);
      color += glow*night*vec3(.54,.73,1.);
      if (radius<1.04) {
        vec3 east = normalize(cross(moonDir,vec3(0.,1.,0.)));
        vec2 uv = vec2(dot(m,east),dot(m,cross(east,moonDir)))/.034;
        float maria = field(uv*3.1+23.);
        vec3 moon = vec3(.89,.935,1.)*(1.25-.56*maria-.12*radius*radius);
        color = mix(color,moon,night*(1.-smoothstep(.95,1.03,radius)));
      }
    }
    if (d.y>.014) {
      // Two advecting layers, with a second density sample toward the light
      // to distinguish lit edges from the thicker cloud interior.
      vec2 plane = d.xz/(d.y+.085);
      vec2 uv = plane*1.25 + vec2(.025,.008)*drift;
      float body = field(uv);
      float density = smoothstep(.46,.68,body)*smoothstep(.014,.12,d.y);
      float veil = smoothstep(.52,.82,field(plane*vec2(.84,2.5)+drift*.009));
      vec2 offset = mix(sunDir.xz,moonDir.xz,night)*.24;
      float edge = clamp(.58+2.8*(body-field(uv+offset)),0.,1.);
      vec3 dark = mix(zenith,cloudLight,.28);
      vec3 cloud = mix(dark,cloudLight,edge);
      cloud += sunlight*sunUp*(.28+gold)*pow(sd,5.)*edge;
      color = mix(color,cloudLight,.23*veil*smoothstep(.04,.27,d.y));
      color = mix(color,cloud,density*(.93-.38*night)*(1.-.85*pow(md,230.)));
    }
    // Subtle dithering avoids visible bands in deep twilight gradients.
    float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (grain-.5)/255.;
  }
`

export function Sky({atmosphere}: {atmosphere: Atmosphere}) {
  const noise = useMemo(noiseMap,[])
  useEffect(()=>()=>noise.dispose(),[noise])
  const uniforms = useMemo(()=>({...atmosphere.uniforms, noiseTex:{value:noise}}),[atmosphere,noise])
  return (
    <mesh frustumCulled={false} renderOrder={10}>
      <sphereGeometry args={[800,32,16]} />
      <shaderMaterial side={BackSide} depthWrite={false} uniforms={uniforms}
        vertexShader={`
          varying vec3 direction;
          void main() {
            direction = position;
            gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position,1.)).xyww;
          }`}
        fragmentShader={sky} />
    </mesh>
  )
}
