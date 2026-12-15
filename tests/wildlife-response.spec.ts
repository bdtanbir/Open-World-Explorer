import { test,expect } from '@playwright/test'
import { createHabitat } from '../src/wildlife/habitat'
import { Population,type Individual } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'
import type { GroundWorld } from '../src/wildlife/movement'

function encounter(hour=14,offsets=[0],height:(x:number,z:number)=>number=()=>4){
  const player=createPlayerSnapshot()
  player.position={x:40,y:4.9,z:126}
  const habitat=createHabitat(height,[])
  let checks=0
  const world:GroundWorld={height,structure:()=>false,visible:()=>{checks++;return true},
    sample(x,z){
      const h=habitat(x,z)
      return h && {...h,woodland:.4}
    }}
  const manager=new WildlifeSimulation(player,world.sample)
  const animals=offsets.map((offset,i):Individual=>({
    species:'deer',id:`deer:${i}`,position:{x:40+offset,y:4,z:130},
    home:{x:40+offset,z:130,radius:17,id:'herd',region:0,species:'deer'},
  }))
  const population=new Population(manager,animals,world,()=>hour)
  population.refresh(player.position,()=>false)
  function advance(seconds:number){
    for(let i=0;i<seconds*20;i++){
      manager.advance(.05)
      manager.updateVisuals()
    }
  }
  return {animals,world,player,advance,checks:()=>checks}
}

test('distance, light, occlusion and footsteps affect perception',()=>{
  for(const [hour,visible,speed,range,expected] of [
    [14,true,0,12,'alert'],[22,true,0,12,'calm'],[14,false,0,7,'calm'],
    [22,false,6,7,'alert'],[14,true,6,28,'calm'],
  ] as const){
    const {animals:[a],player,world,advance}=encounter(hour)
    const yaw=a.motion!.yaw
    a.motion!.holding=true
    player.position.x=40+Math.sin(yaw)*range
    player.position.z=130+Math.cos(yaw)*range
    player.speed=speed
    world.visible=()=>visible
    advance(.6)
    expect(a.response!.state).toBe(expected)
  }
})

test('a direct alarm reaches a hidden neighbor without relaying indefinitely',()=>{
  const {animals,world,advance,player}=encounter(14,[0,8,16])
  world.visible=p=>p.x<41
  advance(.65)
  expect(animals.map(a=>a.response!.state)).toEqual(['alert','alert','calm'])
  player.position.z=80
  advance(15)
  expect(animals.every(a=>a.response!.state==='calm')).toBe(true)
})

test('fear builds in stages, accelerates through trot, then yields to normal routines',()=>{
  const {animals:[a],advance,player}=encounter()
  const history:string[]=[]
  let speed=0,peak=0,change=0
  for(let i=0;i<360;i++){
    if(i===60) player.position.z=80
    advance(.05)
    const state=a.response!.state
    if(history.at(-1)!==state) history.push(state)
    const next=a.motion!.pose.speed
    peak=Math.max(peak,next)
    change=Math.max(change,Math.abs(next-speed))
    speed=next
    if(i===58) expect(a.position.z).toBeGreaterThan(133)
  }
  expect(history).toEqual(['calm','alert','retreat','flee','retreat','alert','recover','calm'])
  expect(peak).toBeGreaterThan(4)
  expect(change).toBeLessThan(.28)
  expect(a.response!.fear).toBe(0)
  expect(a.motion!.pose.distance).toBeGreaterThan(10)
})

test('escape steering avoids blocked ground, steep drops and submerged paths',()=>{
  for(const barrier of ['rock','cliff','water']){
    const {animals:[a],advance,world}=encounter(14,[0],(_x,z)=>barrier==='rock'?4:
      z>135 ? (barrier==='water'?-1:12) : 4)
    const sample=world.sample
    world.sample=(x,z)=>{
      const h=sample(x,z)
      if(h && barrier==='rock') h.rock=Math.max(0,Math.hypot(x-40,z-135)-1)
      return h
    }
    let gap=Infinity
    for(let i=0;i<120;i++){
      advance(.05)
      const {x,y,z}=a.position
      gap=Math.min(gap,world.sample(x,z)!.rock)
      if(y!==4)throw Error('crossed '+barrier)
    }
    expect(gap).toBeGreaterThan(.55)
    expect(a.motion!.pose.distance).toBeGreaterThan(4)
  }
})

test('multiple deer stagger sight checks and skip distant observers',()=>{
  const {advance,checks,player}=encounter(14,[-6,-4,-2,0,2,4,6,8])
  advance(3)
  const near=checks()
  expect(near).toBeGreaterThan(0)
  expect(near).toBeLessThanOrEqual(8*21)
  player.position.z=65
  advance(4)
  expect(checks()).toBe(near)
})

test('a walking then sprinting player interrupts grazing and both deer settle after withdrawal',async({page})=>{
  await page.setViewportSize({width:1100,height:640})
  await page.goto('/?site=camp&hour=14&still')
  const canvas=page.locator('canvas[data-deer]')
  const read=async()=>JSON.parse(await canvas.getAttribute('data-deer')??'[]') as
    {id:string,state:string,speed:number,fear:number}[]
  const buck=async()=> (await read()).find(a=>a.id==='deer:4')
  await expect.poll(async()=> (await buck())?.state,{timeout:25000}).toBe('graze')
  await page.mouse.move(500,315)
  await page.mouse.down()
  await page.mouse.move(981,292,{steps:12})
  await page.mouse.up()
  await page.keyboard.down('w')
  await expect.poll(async()=> (await buck())?.state,{intervals:[100]}).toBe('alert')
  const z=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}').z
  await expect.poll(z,{intervals:[100],timeout:7000}).toBeGreaterThan(117)
  await page.keyboard.down('Shift')
  await expect.poll(async()=> (await buck())?.state,{intervals:[100]}).toBe('retreat')
  await expect.poll(async()=> (await buck())?.speed,{intervals:[100]}).toBeGreaterThan(3.4)
  expect((await read()).find(a=>a.id==='deer:5')!.fear).toBeGreaterThan(.3)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await expect.poll(z,{intervals:[100],timeout:8000}).toBeLessThan(115)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await expect.poll(async()=> (await buck())?.state,{timeout:15000}).toBe('recover')
  await expect.poll(async()=> (await read()).filter(a=>['deer:4','deer:5'].includes(a.id))
    .every(a=>a.fear<.02 && a.state==='wander'),{timeout:8000}).toBe(true)
})
