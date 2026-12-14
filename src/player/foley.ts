export type Surface = 'grass' | 'sand' | 'dirt' | 'stone' | 'water'
export type Cue = 'step' | 'takeoff' | 'impact'

// Original synthesis, with a heel transient, resonant sole, loose grains,
// fabric brush and a much softer secondary buckle rattle in one voice.
function render(ctx: AudioContext, material: Surface, variant: number) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1, Math.ceil(.31*rate), rate)
  const samples = clip.getChannelData(0)
  let seed = 153 + variant*374
  function noise() {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2147483648-1
  }
  const [cut, thump, grit, decay] = {
    grass:[.34,.31,.38,15], stone:[.63,.49,.13,31], sand:[.13,.23,.53,13],
    dirt:[.25,.38,.32,19], water:[.39,.23,.45,11],
  }[material]
  const tau = Math.PI*2
  let low=0, band=0, bright=0, grain=0, cloth=0
  for(let i=0;i<samples.length;i++){
    const t=i/rate, heel=Math.exp(-32*t), toe=Math.exp(-decay*Math.abs(t-.052))
    const n=noise()
    low+=.036*(n-low)
    band+=cut*(n-band)
    bright+=.61*(n-bright)
    cloth+=.17*(n-cloth)
    grain=noise()>.988 ? noise() : grain*.972
    const body=thump*(low*3+.43*Math.sin(tau*t*(73+variant*4+37*heel)))*(heel+.32*toe)
    let texture=grit*(band-low)*(.85+2.4*Math.abs(grain))*toe
    if(material==='stone')texture+=.32*heel*(bright+Math.sin(tau*t*543)*.33)
    if(material==='grass')texture+=.34*(bright-band)*grain*toe
    if(material==='water')texture+=.24*grain*Math.sin(tau*t*(348+1300*t))*toe
    const shift=t-.085
    const gear=shift>0 ? (.087*(cloth-low)+.016*Math.sin(2530*shift)*Math.sin(1730*shift))*Math.exp(-18*shift):0
    samples[i]=Math.tanh(body+texture+gear)*Math.min(1,t*700,Math.max(0,(.31-t)*35))
  }
  return clip
}

// A jump or landing can replace a foot strike on the very next physics tick.
export function acceptCue(cue:Cue, previous:string, seconds:number) {
  if(cue==='step')return seconds>=.145
  return previous!==cue || seconds>=.045
}

export class Foley {
  private context?: AudioContext
  private bank = new Map<Surface,AudioBuffer[]>()
  private previous?: GainNode
  private interactionVoice?: GainNode
  private last = -1
  count=0
  cue=''
  surface: Surface='dirt'

  listen(){
    const unlock=()=>{
      if(!window.AudioContext)return
      const ctx=this.context??=new AudioContext({latencyHint:'interactive'})
      if(ctx.state==='suspended')void ctx.resume()
    }
    window.addEventListener('keydown',unlock)
    window.addEventListener('pointerdown',unlock)
    return ()=>{
      window.removeEventListener('keydown',unlock)
      window.removeEventListener('pointerdown',unlock)
      void this.context?.close()
    }
  }

  // Separate from the gait voice so walking cannot cut off an inspection.
  interact(sound:'leaves'|'stone'|'discovery',paper=false) {
    const ctx=this.context
    if(!ctx || document.hidden)return
    const leaves=sound==='leaves'
    const duration=sound==='discovery'?1.4:leaves?1.15:.44
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate)
    const wave=buffer.getChannelData(0)
    let low=0,mid=0
    for(let i=0;i<wave.length;i++){
      const t=i/ctx.sampleRate
      if(sound==='discovery'){
        const rustle=Math.random()*2-1
        low+=.25*(rustle-low)
        wave[i]=(paper?.14:.068)*low*Math.sin(Math.min(1,t/.22)*Math.PI)*Math.exp(-6*t)
        for(let j=0;j<3;j++){
          const age=t-.105*j
          if(age<0)break
          const phase=Math.PI*2*[659,988,1318][j]*age
          wave[i]+=.12*(Math.sin(phase)+.22*Math.sin(2.01*phase))*Math.min(1,age*160,(duration-t)*30)*Math.exp(-5*age)
        }
        continue
      }
      const n=Math.random()*2-1
      low+=.062*(n-low)
      mid+=.32*(n-mid)
      const ring=(hz:number)=>Math.sin(Math.PI*2*t*hz)
      const texture=leaves
        ? .22*(mid-low)*(.66+.21*ring(3.4)+.1*ring(7.5))*Math.sin(Math.PI*t/duration)
        : .41*low*Math.exp(-31*t)+.09*ring(392)*Math.exp(-17*t)
      wave[i]=(texture+.059*ring(leaves?880:784)*Math.exp(-11*t)+.028*ring(1175)*Math.exp(-7*t))
        *Math.min(1,t*320,(duration-t)*50)
    }
    const source=ctx.createBufferSource()
    source.buffer=buffer
    const gain=ctx.createGain()
    this.interactionVoice?.gain.setTargetAtTime(0,ctx.currentTime,.006)
    this.interactionVoice=gain
    source.connect(gain).connect(ctx.destination)
    source.onended=()=>{source.disconnect();gain.disconnect()}
    source.start()
  }

  play(cue:Cue, surface:Surface, strength:number){
    const ctx=this.context
    if(!ctx || ctx.state!=='running'||document.hidden)return
    const now=ctx.currentTime
    if(!acceptCue(cue,this.cue,now-this.last))return
    let bank=this.bank.get(surface)
    if(!bank){
      bank=[0,1,2,3].map(i=>render(ctx,surface,i))
      this.bank.set(surface,bank)
    }
    const gain=ctx.createGain(), sound=ctx.createBufferSource()
    const impact=cue==='impact', lift=cue==='takeoff'
    sound.buffer=bank[this.count%bank.length]
    sound.playbackRate.value=(impact?.77:lift?1.3:.98)+Math.random()*.09
    gain.gain.value=(impact?.76:lift?.36:.43)*strength
    this.previous?.gain.setTargetAtTime(0,now,.006)
    sound.connect(gain).connect(ctx.destination)
    sound.onended=()=>{sound.disconnect();gain.disconnect()}
    sound.start()
    this.previous=gain
    this.last=now
    this.count++
    this.cue=cue
    this.surface=surface
  }
}
