import { test, expect } from '@playwright/test'
import { generateTerrain, extent, randomStream } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'
import { createHabitat } from '../src/wildlife/habitat'
import { WildlifeSimulation, wildlifeRandom } from '../src/wildlife/simulation'
import { createPlayerSnapshot, type Animal } from '../src/wildlife/types'

test('isolated seed and read-only island sampling',()=>{
  const sequence = (seed:number) => Array.from({length:10},wildlifeRandom(seed))
  expect(sequence(1)).toEqual(sequence(1))
  expect(sequence(1)).not.toEqual(sequence(2))
  expect(randomStream()()).not.toBe(wildlifeRandom(11107)())
  const terrain = generateTerrain()
  const {solids} = scenery(terrain.height)
  const before = JSON.stringify(solids)
  const positions = terrain.positions.slice()
  const sample = createHabitat(terrain.height,solids)
  for (const x of [-extent,0,extent]) for (const z of [-extent,0,extent]) {
    const edge = sample(x,z)!
    expect(Number.isFinite(edge.y+edge.slope)).toBe(true)
  }
  expect(sample(extent+1,0)).toBeNull()
  expect(sample(NaN,0)).toBeNull()
  expect(sample(60,80)!.woodland).toBeGreaterThan(.3)
  for (const [x,z] of [[10,19],[12,134]]) {
    expect(sample(x,z)!.bank).toBeLessThan(0)
    expect(sample(x,z)!.suitable).toBe(false)
  }
  expect(sample(0,225)!.shore).toBeLessThan(0)
  expect(sample(42,100)!.excluded).toBe(true)
  for (const tree of [true,false]) {
    const {x,z} = solids.find(s=>s.tree===tree)!
    expect(sample(x,z)![tree?'tree':'rock']).toBe(0)
    expect(sample(x,z)).toEqual(sample(x,z))
  }
  expect(JSON.stringify(solids)).toBe(before)
  expect(terrain.positions.every((v,i)=>v===positions[i])).toBe(true)
})

test('fixed steps, tier changes, stale handles and resource ownership',()=>{
  const player = createPlayerSnapshot()
  const manager = new WildlifeSimulation(player,createHabitat(()=>1,[]))
  let released=0, renders=0
  const calls=[0,0,0,0]
  const animals = [20,45,85,100].map((x,i):Animal=>({
    id:`deer:${i}`, species:'deer', position:{x,y:0,z:0},
    update:()=>{calls[i]++},
    render:alpha=>{expect(alpha).toBeGreaterThanOrEqual(0); expect(alpha).toBeLessThan(1); renders++},
    dispose:()=>{released++},
  }))
  const remove = animals.map(a=>manager.register(a))
  expect(()=>manager.register(animals[0])).toThrow()
  for (const dt of [NaN,Infinity,-1,0]) manager.advance(dt)
  expect(manager.diagnostics().ticks).toBe(0)
  for (let i=0;i<120;i++) manager.advance(1/60)
  expect(calls).toEqual([40,20,5,1])
  manager.updateVisuals()
  expect(renders).toBe(4)
  player.position.x=100
  manager.advance(3600)
  expect(manager.diagnostics().ticks).toBe(45)
  expect(calls[3]).toBe(6)
  remove[0]()
  manager.register({...animals[0]})
  remove[0]()
  expect(manager.diagnostics().count).toBe(4)
  manager.dispose()
  manager.dispose()
  manager.advance(1)
  manager.updateVisuals()
  expect(manager.diagnostics()).toMatchObject({count:0,ticks:45,disposed:true})
  expect(released).toBe(5)
  expect(renders).toBe(4)
  expect(()=>manager.register(animals[0])).toThrow()
})

test('island clock tracks walking and jumping with a stable island population',async ({page},testInfo)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize({width:900,height:540})
  await page.goto('/')
  const canvas = page.locator('canvas')
  const read = async (name:string)=>JSON.parse(await canvas.getAttribute('data-'+name) ?? '{}')
  await expect.poll(async()=> (await read('wildlife')).count,{timeout:25000}).toBeGreaterThan(0)
  await expect.poll(async()=> (await read('motion')).grounded).toBe(true)
  const start = await read('wildlife')
  await page.keyboard.down('w')
  await expect.poll(async()=> (await read('wildlife')).position.z).toBeLessThan(start.position.z-.4)
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  await expect.poll(async()=> (await read('motion')).grounded,{intervals:[50]}).toBe(false)
  await expect.poll(async()=> (await read('motion')).grounded).toBe(true)
  const end = await read('wildlife')
  expect(end.total).toBe(start.total)
  expect(end.ticks).toBeGreaterThan(start.ticks)
  console.log({start,end,motion:await read('motion')})
  await page.screenshot({path:testInfo.outputPath('island.png')})
  await page.goto('/?course')
  await expect(canvas).toHaveAttribute('data-motion',/grounded/,{timeout:15000})
  expect(await canvas.getAttribute('data-wildlife')).toBeNull()
  await page.goto('/?range')
  await expect(page.getByRole('button',{name:/Drop ball/})).toBeVisible()
  await expect(canvas).toHaveAttribute('data-engine',/three/i)
  expect(await canvas.getAttribute('data-wildlife')).toBeNull()
  expect(errors).toEqual([])
})

test('repeated lifetimes with 256 evenly distributed synthetic entities',()=>{
  let updates=0, released=0
  const start = performance.now()
  for (let cycle=0;cycle<10;cycle++) {
    const simulation = new WildlifeSimulation(createPlayerSnapshot(),createHabitat(()=>1,[]))
    for (let i=0;i<256;i++) {
      simulation.register({
        id:`rabbit:${i}`, species:'rabbit', position:{x:(i%4)*30,y:0,z:0},
        update:()=>{updates++}, dispose:()=>{released++},
      })
    }
    for (let frame=0;frame<120;frame++) {
      simulation.advance(1/60)
      simulation.updateVisuals()
    }
    simulation.dispose()
  }
  console.log('Synthetic simulation elapsed ms',performance.now()-start)
  expect(updates).toBe(10*64*(40+20+5+1))
  expect(released).toBe(2560)
})
