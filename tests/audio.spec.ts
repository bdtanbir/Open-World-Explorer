import {expect,test} from '@playwright/test'
import {Vector3} from 'three'
import {landscapeMix} from '../src/audio/soundscape'

test('terrain layers follow shore, forest, altitude, daylight and the cave entrance',()=>{
  const at=(x:number,y:number,z:number,minute=840)=>landscapeMix(new Vector3(x,y,z),minute,0)
  const grove=at(60,11,80)
  expect(grove['birds-forest']).toBeGreaterThan(.2)
  expect(at(60,11,80,0)['crickets-night']).toBeGreaterThan(grove['crickets-night'])
  expect(at(0,2,180)['ocean-waves']).toBeGreaterThan(.15)
  expect(at(0,2,134)['river-babbling']).toBeGreaterThan(.2)
  expect(at(108,2,49).waterfall).toBeGreaterThan(.4)
  expect(at(-30,64,-65)['wind-howling']).toBeGreaterThan(.2)
  const trail=Array.from({length:91},(_,i)=>at(-73,26,3-i/10)['cave-echo'])
  expect(trail[0]).toBe(0)
  expect(trail.at(-1)).toBeGreaterThan(.8)
  for(let i=1;i<trail.length;i++)expect(trail[i]-trail[i-1]).toBeLessThan(.03)
})

test('gesture unlock, independent mix levels, gait, journal cues and single loop voices',async({page})=>{
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    const loops:number[]=[]
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer){
        const seconds=this.buffer.duration
        if(this.loop){
          loops.push(seconds)
          document.body.dataset.loops=JSON.stringify(loops)
        }else if(seconds===.36)document.body.dataset.pages=(document.body.dataset.pages??'')+'p'
      }
      start.apply(this,args)
    }
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(this:AudioNode,...args:Parameters<typeof connect>){
      const dest:unknown=args[0]
      if(dest instanceof AudioDestinationNode){
        const meter=this.context.createAnalyser()
        const samples=new Float32Array(meter.fftSize)
        this.connect(meter)
        setInterval(()=>{
          meter.getFloatTimeDomainData(samples)
          document.body.dataset.audible=String(samples.some(n=>Math.abs(n)>.0001))
        },60)
      }
      return connect.apply(this,args)
    } as typeof connect
  })
  await page.goto('/?site=forest')
  const canvas=page.locator('canvas'),body=page.locator('body')
  await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:25000})
  const settings=page.getByRole('button',{name:'Sound settings'})
  await expect(settings).toContainText('Enable sound')
  expect(await body.getAttribute('data-loops')).toBeNull()
  await settings.click()
  const master=page.getByRole('slider',{name:'Master'})
  const ambience=page.getByRole('slider',{name:'Ambience'})
  await expect(body).toHaveAttribute('data-audible','true')
  await ambience.press('Home')
  await expect(body).toHaveAttribute('data-audible','false')
  await ambience.press('End')
  await expect(body).toHaveAttribute('data-audible','true')
  await master.press('Home')
  await expect(body).toHaveAttribute('data-audible','false')
  await master.press('End')
  await expect(body).toHaveAttribute('data-audible','true')
  await page.keyboard.press('Escape')
  await expect(master).toBeHidden()
  await page.keyboard.press('Space')
  await expect(canvas).toHaveAttribute('data-actor',/"cue":"takeoff"/)
  await expect(canvas).toHaveAttribute('data-actor',/"cue":"impact"/)
  await page.keyboard.down('w')
  await expect(canvas).toHaveAttribute('data-actor',/"cue":"step"/)
  await page.keyboard.up('w')
  await page.keyboard.press('j')
  await page.getByRole('button',{name:/Notes/}).click()
  await page.getByRole('button',{name:/Notes/}).click()
  await expect(body).toHaveAttribute('data-pages','pp')
  const loops:number[]=JSON.parse((await body.getAttribute('data-loops'))!)
  expect(loops.length).toBeGreaterThan(1)
  expect(new Set(loops).size).toBe(loops.length)
})
