import {test,expect} from '@playwright/test'
import {RiverSounds} from '../src/audio/river'
import type {WildlifeAudio} from '../src/audio/wildlife'
import type {Individual} from '../src/wildlife/population'
import type {Dragonfly} from '../src/wildlife/dragonflyBehavior'
import type {WildlifeSimulation} from '../src/wildlife/simulation'

test('only new impacts and dragonfly flight transitions request sounds, even when playback is denied',()=>{
  const original=globalThis.AudioBuffer
  class BufferStub {
    constructor(private options:AudioBufferOptions){}
    getChannelData(){return new Float32Array(this.options.length)}
  }
  try{
    globalThis.AudioBuffer=BufferStub as unknown as typeof AudioBuffer
    const requests:number[]=[]
    const audio={play(_a,_m,_b,range){requests.push(range);return false}} as WildlifeAudio
    const trout={splashes:4},duck={splashes:0}
    const sounds=new RiverSounds(audio,[{trout},{duck}] as Individual[])
    const manager={} as WildlifeSimulation
    sounds.update(manager)
    expect(requests).toEqual([])
    trout.splashes+=2
    duck.splashes++
    sounds.update(manager)
    sounds.update(manager)
    const insect={} as Dragonfly
    for(const activity of ['perch','patrol','patrol','hover','hunt','escape','approach','roost'] as const){
      insect.activity=activity
      sounds.flight(insect,{} as WildlifeSimulation<Dragonfly>)
    }
    expect(requests).toEqual([12,16,4,4,4])
  }finally{
    if(original)globalThis.AudioBuffer=original
    else Reflect.deleteProperty(globalThis,'AudioBuffer')
  }
})
