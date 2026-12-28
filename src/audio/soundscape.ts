import {MathUtils,type Vector3} from 'three'
import {coast,waterways,woodland} from '../island/terrain'
import {sites} from '../landmarks/sites'
import {WildlifeAudio,positionSound} from './wildlife'
import {useMix} from './mix'

const falls=sites.find(s=>s.id==='falls')!
const cave=sites.find(s=>s.id==='grotto')!
const {smoothstep}=MathUtils
const {sin,hypot}=Math

export function landscapeMix({x,y,z}:Vector3,minute:number,t:number){
  const inside=1-smoothstep(hypot((x-cave.x)*1.6,z-cave.z+1),2,8)
  const open=1-inside
  const ridge=smoothstep(y,18,48)
  const surf=(1-smoothstep(coast(x,z),2,47))*open
  const cascade=(1-smoothstep(hypot(x-falls.x,z-falls.z),5,44))*open
  const stream=(1-smoothstep(waterways(x,z),1,26))*(1-surf)*(1-cascade)*open
  const trees=(.13+.87*woodland(x,z))*open*(1-ridge)*(1-surf)
  const day=smoothstep(minute,300,425)*(1-smoothstep(minute,1020,1190))
  const gust=.84+.1*sin(.23*t)+.06*sin(.71*t)
  return {
    'wind-trees':(.12+.12*trees)*gust*open*(1-.8*ridge),
    'wind-howling':.32*ridge*open*gust,
    'birds-forest':.62*trees*day,
    'crickets-night':trees*(.31-.23*day)*(.85+.15*sin(.31*t)),
    'ocean-waves':.47*surf,
    'river-babbling':.42*stream,
    waterfall:.49*cascade,
    'cave-echo':.88*inside,
  }
}

type Track=keyof ReturnType<typeof landscapeMix>
interface Layer {
  gain:GainNode
  source?:AudioBufferSourceNode
  pan?:PannerNode
  last:number
  level:number
}

// One voice per recording, including while its fetch is pending. Release distant
// recordings after the fade so exploring the whole island doesn't retain all PCM.
export class Soundscape {
  private layers=new Map<Track,Layer>()
  readonly effects:GainNode
  readonly gait:GainNode
  readonly wildlife:WildlifeAudio
  private reflections:GainNode
  private bus:GainNode
  private next=0
  private abort=new AbortController()
  private unsubscribe
  constructor(private ctx:AudioContext,master:GainNode){
    this.effects=ctx.createGain()
    this.effects.connect(master)
    this.wildlife=new WildlifeAudio(ctx,this.effects)
    this.gait=ctx.createGain()
    this.gait.gain.value=.39
    const gear=ctx.createBiquadFilter()
    gear.type='lowpass'
    gear.frequency.value=4400
    this.gait.connect(gear).connect(this.effects)

    // A short, diffuse stereo tail for foreground sounds inside the chamber.
    // The cave field recording already includes the room's natural reflections.
    this.reflections=ctx.createGain()
    this.reflections.gain.value=0
    const room=ctx.createConvolver()
    const impulse=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.95),ctx.sampleRate)
    for(let channel=0;channel<2;channel++){
      const data=impulse.getChannelData(channel)
      let low=0
      for(let i=Math.floor(.035*ctx.sampleRate);i<data.length;i++){
        low+=.32*(Math.random()*2-1-low)
        data[i]=low*Math.exp(-6*i/ctx.sampleRate)
      }
    }
    room.buffer=impulse
    this.effects.connect(this.reflections).connect(room).connect(master)
    this.bus=ctx.createGain()
    this.bus.connect(master)
    this.bus.gain.value=useMix.getState().ambience/100
    this.unsubscribe=useMix.subscribe(({ambience})=>this.bus.gain.setTargetAtTime(ambience/100,ctx.currentTime,.025))
  }

  private async load(key:Track,layer:Layer){
    try{
      const response=await fetch('/audio/'+key+'.mp3',{signal:this.abort.signal})
      if(!response.ok)throw Error(response.statusText)
      const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer())
      if(this.layers.get(key)!==layer)return
      const source=this.ctx.createBufferSource()
      layer.source=source
      source.buffer=buffer
      source.loop=true
      source.connect(layer.pan??layer.gain)
      source.start(0,Math.random()*buffer.duration)
      layer.gain.gain.setTargetAtTime(layer.level,this.ctx.currentTime,.42)
    }catch(error){
      if(!this.abort.signal.aborted)console.warn('Unavailable ambience',key,error)
    }
  }

  update(pos:Vector3,yaw:number,minute:number){
    const ctx=this.ctx,t=ctx.currentTime
    if(t<this.next || ctx.state!=='running')return
    this.next=t+.09
    this.wildlife.update(pos,yaw)
    const mix=landscapeMix(pos,minute,t)
    this.reflections.gain.setTargetAtTime(mix['cave-echo']*.48,t,.2)
    for(const key of Object.keys(mix) as Track[]){
      const level=mix[key]
      let layer=this.layers.get(key)
      if(!layer){
        if(level<.003)continue
        const gain=ctx.createGain()
        gain.gain.value=0
        gain.connect(this.bus)
        layer={gain,last:t,level}
        this.layers.set(key,layer)
        if(key==='waterfall'||key==='river-babbling'){
          layer.pan=ctx.createPanner()
          layer.pan.panningModel='HRTF'
          layer.pan.rolloffFactor=0 // Distance is already reflected in the zone mix.
          layer.pan.connect(gain)
        }
        void this.load(key,layer)
      }
      if(level>.001)layer.last=t
      if(t-layer.last>5){
        this.release(layer)
        this.layers.delete(key)
        continue
      }
      if(layer.pan){
        const {x,z}=pos
        // The negative bank-distance gradient points to the nearest channel.
        const dx=key==='waterfall'?falls.x-x:waterways(x-1,z)-waterways(x+1,z)
        const dz=key==='waterfall'?falls.z-z:waterways(x,z-1)-waterways(x,z+1)
        positionSound(layer.pan,dx,dz,yaw,t,.16)
        layer.pan.positionY.value=key==='waterfall'?3:-1.6
      }
      layer.level=level
      if(layer.source)layer.gain.gain.setTargetAtTime(level,t,.42)
    }
  }
  private release(layer:Layer){
    layer.source?.stop()
    layer.source?.disconnect()
    layer.pan?.disconnect()
    layer.gain.disconnect()
  }
  dispose(){
    this.wildlife.dispose()
    this.abort.abort()
    this.unsubscribe()
    for(const layer of this.layers.values())this.release(layer)
    this.layers.clear()
    this.bus.disconnect()
    this.gait.disconnect()
    this.effects.disconnect()
    this.reflections.disconnect()
  }
}
