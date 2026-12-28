import type {Dragonfly} from '../wildlife/dragonflyBehavior'
import type {Individual} from '../wildlife/population'
import {wildlifeRandom,type WildlifeSimulation} from '../wildlife/simulation'
import type {WildlifeAudio} from './wildlife'

// Short foreground transients only. The river and insect beds belong to Soundscape.
function transient(water:boolean){
  const rate=24000
  const buffer=new AudioBuffer({sampleRate:rate,length:rate*(water?.38:.18)})
  const wave=buffer.getChannelData(0),random=wildlifeRandom(931)
  let low=0,high=0
  for(let i=0;i<wave.length;i++){
    const t=i/rate,u=i/wave.length,n=random()*2-1
    low+=.05*(n-low)
    high+=(water?.58:.26)*(n-high)
    const envelope=water?Math.min(1,t*140)*(1-u)**3:
      Math.sin(Math.PI*u)**2*(.55+.45*Math.sin(2*Math.PI*36*t))
    wave[i]=(high-low)*envelope
  }
  if(water)for(let j=0;j<18;j++){
    const start=Math.floor(random()*rate*.23),hz=500+random()*1600
    for(let i=0;i<rate*.04;i++){
      const t=i/rate
      wave[start+i]+=.06*Math.sin(2*Math.PI*hz*t*(1+6*t))*Math.sin(Math.PI*t/.04)**3
    }
  }
  return buffer
}

export class RiverSounds {
  private splash=transient(true)
  private flutter=transient(false)
  private swimmers=new Map<Individual,number>()
  private flights=new WeakMap<Dragonfly,string>()

  constructor(private audio:WildlifeAudio,residents:readonly Individual[]){
    for(const a of residents){
      const water=a.trout??a.duck
      if(water)this.swimmers.set(a,water.splashes)
    }
  }

  update(manager:WildlifeSimulation){
    for(const [a,count] of this.swimmers){
      const water=a.trout??a.duck
      if(!water || water.splashes===count)continue
      this.swimmers.set(a,water.splashes)
      if(water.splashes>count)this.audio.play(a,manager,this.splash,a.duck?16:12,a.duck?.46:.32)
    }
  }

  flight(b:Dragonfly,manager:WildlifeSimulation<Dragonfly>){
    const previous=this.flights.get(b)
    if(previous===b.activity)return
    this.flights.set(b,b.activity)
    if(previous && (b.activity==='hunt'||b.activity==='escape'||b.activity==='patrol'))
      this.audio.play(b,manager,this.flutter,4,.22)
  }
}
