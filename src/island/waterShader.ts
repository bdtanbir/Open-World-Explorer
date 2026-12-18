import {wakeLimit} from './waterWakes'
import { cycleShader } from './atmosphere'

const shared = `
  ${cycleShader}
  varying vec4 water;
  varying vec2 flow;
  varying vec3 point;
  varying vec4 reflected;
  varying vec2 swell;
`

export const vertexShader = `
  ${shared}
  attribute vec4 profile;
  attribute vec2 current;
  uniform mat4 textureMatrix;
  void main() {
    water = profile;
    flow = current;
    vec2 p = vec2(position.x,-position.y);
    float sea = profile.y;
    float deep = smoothstep(0.,2.8,profile.w);
    float amp = mix(.012,.061+.104*deep,sea);
    amp *= 1.-smoothstep(207.,253.,max(abs(p.x),abs(p.y)));
    float a = dot(p,vec2(.25,.41))+drift*1.63;
    float b = dot(p,vec2(-.53,.21))+drift*1.27;
    float c = dot(p,vec2(.34,-.71))-drift*2.06;
    float level = amp*(.65*sin(a)+.4*sin(b)+.22*sin(c));
    swell = amp*(vec2(.1625,.2665)*cos(a)+vec2(-.212,.084)*cos(b)+vec2(.075,-.156)*cos(c));
    point = vec3(p.x,level,p.y);
    reflected = textureMatrix*vec4(position,1.);
    gl_Position = projectionMatrix*viewMatrix*vec4(point,1.);
  }
`

export const fragmentShader = `
  ${shared}
  uniform sampler2D tDiffuse, ripples;
  uniform vec3 sunDir, moonDir, horizon, zenith;
  uniform vec4 walker;
  uniform int ringCount;
  uniform vec4 rings[${wakeLimit}];

  // Two staggered flow phases avoid texture stretching at river bends.
  vec3 flowing(vec2 p, float phase) {
    return texture2D(ripples,(p-flow*phase*2.8)/5.).rgb;
  }
  void main() {
    float depth = max(0.,water.x+point.y);
    float sea = water.y, lake = water.z;
    vec2 p = point.xz;
    vec3 eye = normalize(cameraPosition-point);
    float dist = length(cameraPosition-point);
    float phase = fract(drift*.31);
    vec3 eddy = mix(flowing(p,phase),flowing(p,fract(phase+.5)),abs(phase*2.-1.));
    vec3 chop = texture2D(ripples,p*vec2(.082,.16)+drift*vec2(.013,.044)).rgb;
    vec3 fine = texture2D(ripples,mat2(.32,-.24,.24,.32)*p+drift*vec2(-.049,.012)).rgb;
    float rough = mix(.11,.029,lake)+sea*.075;
    vec2 slope = swell+rough*((eddy.rg-.5)+1.3*(chop.rg-.5)+.58*(fine.rg-.5));
    vec2 offset = p-walker.xz;
    float radius = length(offset);
    float wake = walker.w*exp(-radius*1.65)*sin(radius*18.-drift*9.);
    slope += .22*wake*offset/max(.01,radius);
    float disturbance = 0.;
    if (ringCount > 0 && dist < 42.) {
      for (int i=0; i<${wakeLimit}; ++i) {
        if (i>=ringCount) break;
        vec4 ring = rings[i];
        vec2 delta = p-ring.xy;
        if (dot(delta,delta)>3.) continue;
        float r = length(delta);
        float band = r-.09-ring.z*.84;
        float pulse = ring.w*(1.-smoothstep(.05,1.6,ring.z))
          *exp(-band*band*44.)*cos(25.*band)*(1.-smoothstep(30.,42.,dist));
        slope += .18*pulse*delta/max(.01,r);
        disturbance += max(0.,pulse);
      }
    }
    vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
    float facing = clamp(dot(eye,normal),0.,1.);
    float fresnel = .045+.92*pow(1.-facing,4.);
    vec2 uv = reflected.xy/reflected.w;
    vec2 distortion = slope*vec2(.16,.35)*smoothstep(0.,.25,depth);
    vec3 mirror = texture2D(tDiffuse,clamp(uv+distortion,.002,.998)).rgb;

    float optical = (depth+water.w)*(.93+.24*eddy.b);
    float path = optical/max(.28,eye.y);
    float lightLevel = .045+.955*daylight+.21*gold;
    vec3 shallow = mix(vec3(.009,.247,.145),vec3(.012,.56,.48),sea);
    vec3 deep = mix(vec3(.003,.064,.078),vec3(.003,.067,.23),sea);
    vec3 body = mix(shallow,deep,smoothstep(.5,6.,optical));
    body *= lightLevel*mix(vec3(.39,.65,1.),vec3(1.),1.-night);
    body *= .89+.24*chop.b;
    // Moving bands of light remain visible through the clear shallows.
    float web = abs(eddy.b - chop.b + .13*(fine.b-.5));
    float caustic = (1.-smoothstep(.006,.052,web))*(.45+.72*fine.b);
    float shallows = (1.-smoothstep(.45,1.7,optical))*(1.-smoothstep(9.,33.,dist));
    body += vec3(.11,.21,.14)*caustic*shallows*daylight;
    float reflection = clamp(fresnel+.22*lake+.085*(1.-sea),0.,.94);
    vec3 color = mix(body,mirror,reflection);

    vec3 source = sunDir.y>0. ? sunDir : moonDir;
    vec3 light = mix(vec3(1.,.47,.16),vec3(1.,.98,.87),daylight);
    light = mix(light,vec3(.5,.68,1.),night);
    float alignment = max(0.,dot(reflect(-eye,normal),source));
    float glint = (pow(alignment,380.)*1.35+pow(alignment,45.)*.12)
      *smoothstep(0.,.1,source.y)*(1.-.75*night);
    color += glint*light;

    float wash = depth+.11*(chop.b-.5)+.085*(fine.b-.5);
    float fringe = 1.-smoothstep(.012,.088,abs(wash));
    float breaker = sin((depth+water.w*.52)*18.+drift*2.4+eddy.b*4.)*.5+.5;
    float froth = texture2D(ripples,p*.93+drift*vec2(.065,.08)).b;
    float foam = (fringe*.74 + breaker*breaker*(1.-smoothstep(.04,.74,depth+water.w*.52))*.72)
      *smoothstep(.33,.71,froth*.56+fine.b*.28+chop.b*.16)*(.13+.87*sea);
    foam += .32*length(flow)*smoothstep(.57,.83,eddy.b)*smoothstep(.5,.78,fine.b)
      + .22*abs(wake);
    foam = min(1.,foam+.28*disturbance);
    color = mix(color,vec3(.89,.99,1.)*lightLevel,foam);
    float haze = smoothstep(92.,330.,dist);
    color = mix(color,horizon,haze);
    float opacity = 1.-exp(-path*1.42);
    opacity = max(opacity,max(fresnel*.94,foam));
    opacity *= smoothstep(0.,.072,depth);
    gl_FragColor = vec4(color,mix(opacity,1.,haze));
    #include <colorspace_fragment>
  }
`
