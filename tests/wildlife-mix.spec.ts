import {test,expect} from '@playwright/test'
import type {WildlifeAudio} from '../src/audio/wildlife'

test('overlapping nearby voices retain headroom and distant events allocate no sources',async({page})=>{
  await page.goto('/?site=gulls&hour=15&still')
  await page.locator('canvas[data-wildlife]').waitFor({timeout:30000})
  const result=await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/src/audio/wildlife.ts'))!.name
    const Mixer:typeof WildlifeAudio=(await import(url)).WildlifeAudio
    const ctx=new AudioContext()
    await ctx.resume()
    const out=ctx.createGain(),meter=ctx.createAnalyser()
    const split=ctx.createChannelSplitter(2)
    out.connect(split)
    split.connect(meter,1)
    let checks=0
    const mixer=new Mixer(ctx,out),activity={isAwake(){checks++;return true}}
    mixer.update({x:0,y:0,z:0},0)
    const clip=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    clip.getChannelData(0).fill(.8)
    let sources=0
    const create=ctx.createBufferSource.bind(ctx)
    ctx.createBufferSource=()=>{sources++;return create()}
    let id=0
    const start=(x:number)=>mixer.play({id:`gull:${id++}`,position:{x,y:0,z:0}},activity,clip,19,.58)
    for(let i=0;i<100;i++)start(20)
    const distant={sources,checks}
    const samples=new Float32Array(meter.fftSize)
    const peak=async()=>{
      await new Promise(resolve=>setTimeout(resolve,120))
      meter.getFloatTimeDomainData(samples)
      return Math.max(...samples)
    }
    start(1)
    const single=await peak()
    for(let i=0;i<3;i++)start(1)
    const group=await peak()
    mixer.dispose()
    await ctx.close()
    return {single,group,distant}
  })
  expect(result.distant).toEqual({sources:0,checks:0})
  expect(result.single).toBeCloseTo(.8*.58,2)
  expect(result.group).toBeGreaterThan(result.single)
  expect(result.group).toBeLessThanOrEqual(1)
})
