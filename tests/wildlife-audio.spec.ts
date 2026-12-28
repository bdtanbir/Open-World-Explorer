import {test,expect} from '@playwright/test'
import type {useMix} from '../src/audio/mix'

test('wildlife shares gesture unlock, stereo output and master gain with island audio',async({page})=>{
  // Meter the actual master output without changing the user's device volume.
  await page.addInitScript(()=>{
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(this:AudioNode,...args:Parameters<typeof connect>){
      if((args[0] as unknown) instanceof AudioDestinationNode){
        const split=this.context.createChannelSplitter(2)
        this.connect(split)
        for(const [i,side] of ['left','right'].entries()){
          const meter=this.context.createAnalyser()
          split.connect(meter,i)
          const samples=new Float32Array(meter.fftSize)
          setInterval(()=>{
            meter.getFloatTimeDomainData(samples)
            document.body.dataset[side]=String(Math.max(...samples))
          },50)
        }
      }
      return connect.apply(this,args)
    } as typeof connect
  })
  await page.goto('/?site=forest&hour=10&still')
  const canvas=page.locator('canvas[data-wildlife]')
  await canvas.waitFor({timeout:30000})
  const mix=await page.evaluateHandle(async()=>{
    // Use the same Vite module as the running game.
    const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/src/audio/mix.ts'))!.name
    return (await import(url)).useMix as typeof useMix
  })
  expect(await mix.evaluate(store=>!!store.getState().wildlife)).toBe(false)
  await page.getByRole('button',{name:'Sound settings',exact:true}).click()
  await expect.poll(()=>mix.evaluate(store=>store.getState().enabled)).toBe(true)
  await page.getByRole('slider',{name:'Ambience'}).press('Home')
  const output=()=>page.evaluate(()=>['left','right'].map(side=>Number(document.body.dataset[side])>.001))
  await expect.poll(output).toEqual([false,false])
  const probe=await mix.evaluateHandle(store=>{
    const audio=store.getState().wildlife!
    const {position}=JSON.parse(document.querySelector<HTMLCanvasElement>('canvas[data-wildlife]')!.dataset.wildlife!)
    const animal={id:'rabbit:0' as const,position:{...position}}
    const activity={awake:true,isAwake(){return this.awake}}
    // Test signal only. No species recordings or behaviour triggers in this stage.
    const buffer=new AudioBuffer({length:441000,sampleRate:44100})
    const wave=buffer.getChannelData(0)
    for(let i=0;i<wave.length;i++)wave[i]=.02*(Math.random()*2-1)
    const short=new AudioBuffer({length:22050,sampleRate:44100})
    short.copyToChannel(wave.subarray(0,short.length),0)
    return {
      move(dx:number){animal.position.x=position.x+dx},
      awake(value:boolean){activity.awake=value},
      play(brief=false){return audio.play(animal,activity,brief?short:buffer,12)},
      dispose(){audio.dispose()}
    }
  })
  await probe.evaluate(p=>p.move(-15))
  expect(await probe.evaluate(p=>p.play())).toBe(false)
  await probe.evaluate(p=>p.move(-4))
  await expect.poll(()=>probe.evaluate(p=>p.play())).toBe(true)
  expect(await probe.evaluate(p=>p.play())).toBe(false)
  await expect.poll(output).toEqual([true,false])
  await probe.evaluate(p=>p.move(4))
  await expect.poll(output).toEqual([false,true])
  const master=page.getByRole('slider',{name:'Master'})
  await master.press('Home')
  await expect.poll(output).toEqual([false,false])
  await master.press('End')
  await expect.poll(output).toEqual([false,true])
  await probe.evaluate(p=>p.awake(false))
  await expect.poll(output).toEqual([false,false])
  expect(await probe.evaluate(p=>p.play())).toBe(false)
  await probe.evaluate(p=>p.awake(true))
  expect(await probe.evaluate(p=>p.play())).toBe(true)
  await expect.poll(output).toEqual([false,true])
  await probe.evaluate(p=>p.move(15))
  await expect.poll(output).toEqual([false,false])
  await probe.evaluate(p=>p.move(4))
  await expect.poll(()=>probe.evaluate(p=>p.play(true))).toBe(true)
  await expect.poll(output).toEqual([false,true])
  await expect.poll(output).toEqual([false,false])
  expect(await probe.evaluate(p=>p.play())).toBe(true)
  await expect.poll(output).toEqual([false,true])
  await page.keyboard.press('Escape')
  await page.mouse.move(200,300)
  await page.mouse.down()
  await page.mouse.move(724,300,{steps:12})
  await page.mouse.up()
  await expect.poll(output).toEqual([true,false])
  await probe.evaluate(p=>p.dispose())
  await expect.poll(output).toEqual([false,false])
  expect(await probe.evaluate(p=>p.play())).toBe(false)
})
