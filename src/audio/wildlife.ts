import type {Animal,Point} from '../wildlife/types'
import type {WildlifeSimulation} from '../wildlife/simulation'

// The island keeps Web Audio's listener at the origin. Rotate world offsets
// into camera space without moving that listener or the existing water layers.
export function positionSound(pan:PannerNode,x:number,z:number,yaw:number,time:number,smoothing:number){
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const right=x*cos-z*sin,back=x*sin+z*cos
  if(smoothing){
    pan.positionX.setTargetAtTime(right,time,smoothing)
    pan.positionZ.setTargetAtTime(back,time,smoothing)
  }else{
    pan.positionX.value=right
    pan.positionZ.value=back
  }
}

type Emitter=Pick<Animal,'id'|'position'>
type Activity=Pick<WildlifeSimulation,'isAwake'>
type Voice={source:AudioBufferSourceNode,pan:PannerNode,gain:GainNode,activity:Activity,range:number}

// One-shot foreground sounds only. Habitat recordings remain in Soundscape.
export class WildlifeAudio {
  private voices=new Map<Emitter,Voice>()
  private listener?:Point
  private yaw=0
  private disposed=false

  constructor(private ctx:AudioContext,private output:GainNode){}

  async load(url:string,signal:AbortSignal){
    const response=await fetch(url,{signal})
    if(!response.ok)throw Error(response.statusText)
    return this.ctx.decodeAudioData(await response.arrayBuffer())
  }

  private audible(animal:Emitter,activity:Activity,range:number){
    const p=this.listener,q=animal.position
    return p && activity.isAwake(animal.id) && Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<range
  }

  play(animal:Emitter,activity:Activity,buffer:AudioBuffer,range:number,level=1){
    const ctx=this.ctx
    if(this.disposed || ctx.state!=='running' || document.hidden || this.voices.has(animal) ||
       !Number.isFinite(range) || range<=1 || !(level>0 && level<=1) ||
       !this.audible(animal,activity,range))return false
    const source=ctx.createBufferSource(),pan=ctx.createPanner(),gain=ctx.createGain()
    source.buffer=buffer
    pan.distanceModel='linear'
    pan.maxDistance=range
    gain.gain.value=level
    const voice={source,pan,gain,activity,range}
    this.place(animal,voice,0)
    source.connect(pan).connect(gain).connect(this.output)
    this.voices.set(animal,voice)
    source.onended=()=>this.release(animal,voice,false)
    source.start()
    return true
  }

  private place(animal:Emitter,voice:Voice,smoothing:number){
    const p=this.listener!,q=animal.position
    const time=this.ctx.currentTime
    positionSound(voice.pan,q.x-p.x,q.z-p.z,this.yaw,time,smoothing)
    if(smoothing)voice.pan.positionY.setTargetAtTime(q.y-p.y,time,smoothing)
    else voice.pan.positionY.value=q.y-p.y
  }

  update(listener:Point,yaw:number){
    this.listener=listener
    this.yaw=yaw
    for(const [animal,voice] of this.voices){
      if(this.audible(animal,voice.activity,voice.range))this.place(animal,voice,.03)
      else this.release(animal,voice,true)
    }
  }

  private release(animal:Emitter,{source,pan,gain}:Voice,stop:boolean){
    this.voices.delete(animal)
    source.onended=null
    if(stop)source.stop()
    source.disconnect()
    pan.disconnect()
    gain.disconnect()
  }

  dispose(){
    this.disposed=true
    for(const [animal,voice] of this.voices)this.release(animal,voice,true)
    this.listener=undefined
  }
}
