import type {FlightPose} from '../wildlife/flightTypes'
import type {Individual} from '../wildlife/population'
import {wildlifeRandom,type WildlifeSimulation} from '../wildlife/simulation'
import type {WildlifeAudio} from './wildlife'

const profile={
  robin:{range:32,gain:.42,wingRange:10,duration:.072,brightness:.65},
  gull:{range:42,gain:.58,wingRange:19,duration:.18,brightness:.24},
  duck:{range:25,gain:.54,wingRange:16,duration:.13,brightness:.35}
}
type Kind=keyof typeof profile
type History={calling:boolean,phase:number,gliding:boolean,variant:number,nextCall:number}

// Start a short feather rush on the descending part of the visual stroke.
// FlightMotion keeps phase in unwrapped cycles. Never replay skipped beats.
export function downstroke(previous:number,p:FlightPose){
  return p.state!=='grounded' && p.state!=='perched' && p.state!=='prepare' &&
    p.state!=='glide' && p.spread>.2 && p.effort>0 &&
    Math.floor(p.phase-.12)>Math.floor(previous-.12)
}

function feathers(kind:Kind,variant:number,glide=false){
  const {brightness,duration}=profile[kind]
  const rate=24000
  const buffer=new AudioBuffer({sampleRate:rate,length:Math.round(rate*(glide?.42:duration))})
  const wave=buffer.getChannelData(0)
  const random=wildlifeRandom(217+variant*311)
  let low=0,high=0
  for(let i=0;i<wave.length;i++){
    const t=i/wave.length,n=random()*2-1
    const sweep=Math.sin(Math.PI*t)
    low+=.035*(n-low)
    high+=(glide?.09:brightness*(1-.6*t))*(n-high)
    wave[i]=(high-low)*sweep*sweep*(glide?1:.6+.4*Math.cos(8*t+variant*.4))
  }
  return buffer
}

export class BirdSounds {
  private birds:Individual[]
  private history=new Map<Individual,History>()
  private nextCall=new Map<Kind,number>()
  private calls=new Map<Kind,AudioBuffer>()
  private wings=new Map<Kind,AudioBuffer[]>()
  private abort=new AbortController()

  constructor(private audio:WildlifeAudio,private manager:WildlifeSimulation,residents:readonly Individual[]){
    this.birds=residents.filter(a=>a.robin || a.gull || a.duck)
    for(const kind of Object.keys(profile) as Kind[])void this.load(kind)
  }

  private async load(kind:Kind){
    const {signal}=this.abort
    try{
      const clip=await this.audio.load('/audio/wildlife/'+kind+'.wav',signal)
      if(!signal.aborted)this.calls.set(kind,clip)
    }catch(error){
      if(!signal.aborted)console.warn('Unavailable bird call',kind,error)
    }
  }

  update(){
    const now=this.manager.seconds
    for(const a of this.birds){
      const bird=a.robin??a.gull??a.duck
      if(!bird || !this.manager.isAwake(a.id)){
        this.history.delete(a)
        continue
      }
      const kind=bird.species,p=bird.pose
      const calling=bird.species==='robin'?bird.state==='sing':
        bird.species==='gull'?bird.state==='alert':bird.threatened && (!bird.aloft || bird.state==='prepare')
      const gliding=p.state==='glide'
      const prev=this.history.get(a)
      if(!prev){
        this.history.set(a,{calling,phase:p.phase,gliding,variant:0,nextCall:0})
        continue
      }
      const {range,gain,wingRange}=profile[kind]
      if(calling && !prev.calling && now>=prev.nextCall && now>=(this.nextCall.get(kind)??0)){
        const call=this.calls.get(kind)
        if(call && this.audio.play(a,this.manager,call,range,gain)){
          this.nextCall.set(kind,now+Math.max(.8,call.duration))
          prev.nextCall=now+5
        }
      }
      const coast=gliding && !prev.gliding && p.speed>3 && p.spread>.8
      if(coast || downstroke(prev.phase,p)){
        let bank=this.wings.get(kind)
        if(!bank){
          bank=[feathers(kind,0),feathers(kind,1),feathers(kind,2,true)]
          this.wings.set(kind,bank)
        }
        const level=coast?.19:p.effort*p.spread*(kind==='robin'?.13:.32)
        if(this.audio.play(a,this.manager,bank[coast?2:prev.variant],wingRange,level) && !coast){
          prev.variant=1-prev.variant
        }
      }
      prev.calling=calling
      prev.phase=p.phase
      prev.gliding=gliding
    }
  }

  dispose(){
    this.abort.abort()
    this.calls.clear()
    this.wings.clear()
    this.history.clear()
    this.nextCall.clear()
  }
}
