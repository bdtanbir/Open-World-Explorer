import type {Individual} from '../wildlife/population'
import {walksOnGround,type GroundSpecies} from '../wildlife/species'
import {wildlifeRandom,type WildlifeSimulation} from '../wildlife/simulation'
import type {WildlifeAudio} from './wildlife'

// Range in metres and peak gain. The rabbit alarm starts up to 12 m from a sprinting player.
const calls={
  deer:[30,.72],fox:[32,.68],rabbit:[16,.58],squirrel:[17,.48]
} as const
const contacts={
  // Range, gain, weight of the low impact, decay time, grit brightness.
  deer:[19,.36,.85,.028,.47],fox:[13,.36,.43,.021,.34],
  rabbit:[13,.30,.64,.025,.43],squirrel:[8,.24,.22,.014,.6],
  scratch:[12,.29,.13,.023,.82]
} as const
type Contact=keyof typeof contacts

// Short, unpitched impacts like the procedural player Foley. Keep the noise
// stream independent of behaviour and vary the texture on consecutive steps.
function impact(kind:Contact,variant:number){
  const [,,weight,decay,brightness]=contacts[kind]
  const rate=24000
  const clip=new AudioBuffer({length:Math.ceil(rate*decay*5),sampleRate:rate})
  const wave=clip.getChannelData(0)
  const random=wildlifeRandom(139+variant*377)
  let low=0,mid=0,high=0
  for(let i=0;i<wave.length;i++){
    const t=i/rate,n=random()*2-1
    low+=.045*(n-low)
    mid+=.16*(n-mid)
    high+=brightness*(n-high)
    const crunch=(high-mid)*(.4+.6*random())
    const body=weight*(low*2.4+.29*Math.sin((740+variant*39)*t)*Math.exp(-90*t))
    wave[i]=(body+crunch)*Math.exp(-t/decay)*Math.min(1,t*800,(wave.length-i)/90)
  }
  return clip
}

type History={alarm:boolean,phase:number,pounce:boolean,variant:number,nextCall:number}

export class GroundSounds {
  private history=new Map<Individual,History>()
  private nextAlarm=new Map<GroundSpecies,number>()
  private voices=new Map<GroundSpecies,AudioBuffer>()
  private steps=new Map<Contact,AudioBuffer[]>()
  private abort=new AbortController()
  private residents:(Individual & {species:GroundSpecies})[]

  constructor(readonly audio:WildlifeAudio,private manager:WildlifeSimulation,residents:readonly Individual[]){
    this.residents=residents.filter((a):a is Individual & {species:GroundSpecies}=>walksOnGround(a.species))
    for(const name of Object.keys(calls) as GroundSpecies[])void this.load(name)
  }

  private async load(name:GroundSpecies){
    const {signal}=this.abort
    try{
      const buffer=await this.audio.load('/audio/wildlife/'+name+'.wav',signal)
      if(!signal.aborted)this.voices.set(name,buffer)
    }catch(error){
      if(!signal.aborted)console.warn('Unavailable wildlife call',name,error)
    }
  }

  // Observe state edges only. Unlocking or resuming near a fleeing group
  // must not replay an alarm or a landing from before activation.
  update(){
    const now=this.manager.seconds
    for(const a of this.residents){
      const kind=a.species
      if(!this.manager.isAwake(a.id)){
        this.history.delete(a)
        continue
      }
      const alarm=a.fox ? a.fox.state==='flee' || a.fox.state==='alert' || a.fox.state==='withdraw'
        : a.rabbit ? a.rabbit.state==='flee'
        : a.squirrel ? a.squirrel.threatened
        : a.response?.state==='alert' || a.response?.state==='retreat' || a.response?.state==='flee'
      const phase=a.motion?.hop?.phase??0
      const pounce=a.fox?.state==='pounce'
      const prev=this.history.get(a)
      if(!prev){
        this.history.set(a,{alarm,phase,pounce,variant:0,nextCall:0})
        continue
      }
      if(alarm && !prev.alarm && now>=prev.nextCall && now>=(this.nextAlarm.get(kind)??0)){
        const clip=this.voices.get(kind)
        const [range,level]=calls[kind]
        if(clip && this.audio.play(a,this.manager,clip,range,level)){
          prev.nextCall=now+8
          this.nextAlarm.set(kind,now+Math.max(.7,clip.duration))
        }
      }
      // RabbitHop ends horizontal travel at 90% of the bound. A slow
      // frame may cross the landing and wrap straight into the next hop.
      if(kind==='rabbit' && prev.phase<.9 && (phase>=.9 || phase<prev.phase))this.step(a)
      const landed=prev.pounce && !pounce
      prev.phase=phase
      prev.pounce=pounce
      if(landed)this.step(a)
      prev.alarm=alarm
    }
  }

  step(a:Individual){
    const prev=this.history.get(a)
    if(!prev || prev.pounce || !walksOnGround(a.species))return
    const kind=a.squirrel?.airborne?'scratch':a.species
    let bank=this.steps.get(kind)
    if(!bank){
      bank=[0,1,2].map(i=>impact(kind,i))
      this.steps.set(kind,bank)
    }
    const [range,gain]=contacts[kind]
    const strength=a.fox?.state==='stalk'?.35:Math.min(1,.65+(a.motion?.pose.speed??0)*.12)
    if(this.audio.play(a,this.manager,bank[prev.variant],range,gain*strength)){
      prev.variant=(prev.variant+1)%bank.length
    }
  }

  dispose(){
    this.abort.abort()
    this.history.clear()
    this.nextAlarm.clear()
    this.voices.clear()
    this.steps.clear()
  }
}
