import { Color, MathUtils, Vector3, Vector4 } from 'three'

export const cycleSeconds = 720

export function advanceHour(hour: number, seconds: number, duration = cycleSeconds) {
  return (hour + seconds * 24 / duration) % 24
}

// Mutable uniforms are shared by the sky, haze and existing water material.
// The orbit is tilted so the sun never passes directly overhead.
export function createAtmosphere() {
  const uniforms = {
    sunDir: {value: new Vector3()},
    moonDir: {value: new Vector3()},
    horizon: {value: new Color()},
    zenith: {value: new Color()},
    cloudLight: {value: new Color()},
    // A vector stays shared when Fiber copies uniform wrappers into a material.
    cycle: {value: new Vector4(0,0,0,0)},
  }
  const direct = new Color(), ambient = new Color(), bounce = new Color()
  const colors = {
    horizon: [0x253857,0xf39978,0xc8e5f3],
    zenith: [0x040923,0x41447b,0x1661ac],
    cloud: [0x42547b,0xffaa79,0xfffcf1],
    ambient: [0xa7bdf0,0xd8b1bd,0xe1efff],
    ground: [0x7085b3,0xc58869,0xefc099],
  }
  const warm = new Color(0xff843c), white = new Color(0xfff2dc), moon = new Color(0x94b9ff)
  const temp = new Color()
  function update(hour: number, dt: number) {
    const angle = (hour-6)*Math.PI/12
    const sun = uniforms.sunDir.value.set(-.55*Math.sin(angle),.835165*Math.sin(angle),-Math.cos(angle)).normalize()
    // A shallower lunar arc keeps the moon in reach of the existing orbit camera.
    uniforms.moonDir.value.set(.88*Math.sin(angle),-.475*Math.sin(angle),Math.cos(angle)).normalize()
    const h = sun.y
    const smooth = MathUtils.smoothstep
    const day = smooth(h,-.12,.42)
    const night = 1-smooth(h,-.22,-.025)
    const gold = smooth(h,-.21,.015)*(1-smooth(h,.045,.43))
    uniforms.cycle.value.set(day,gold,night,uniforms.cycle.value.w+dt)
    function paint(target: Color, palette: number[]) {
      target.setHex(palette[0]).lerp(temp.setHex(palette[2]),day).lerp(temp.setHex(palette[1]),gold)
    }
    paint(uniforms.horizon.value, colors.horizon)
    paint(uniforms.zenith.value, colors.zenith)
    paint(uniforms.cloudLight.value, colors.cloud)
    paint(ambient,colors.ambient)
    paint(bounce,colors.ground)
    direct.copy(h>=0 ? warm : moon)
    if (h>=0) direct.lerp(white,smooth(h,.01,.53))
    // Change shadow caster only where both contributions are zero.
    return {
      direct, ambient, bounce,
      intensity: h>=0 ? 2.85*smooth(h,0,.12)*(0.75+.25*day) : .55*smooth(-h,0,.27),
      fill: .81 + .76*day + .24*gold,
      density: .0049 + .0023*gold + .0011*night,
    }
  }
  return { uniforms, update }
}
export type Atmosphere = ReturnType<typeof createAtmosphere>

export const cycleShader = `
  uniform vec4 cycle;
  #define daylight cycle.x
  #define gold cycle.y
  #define night cycle.z
  #define drift cycle.w
`
