import { test,expect } from '@playwright/test'
import { scenery } from '../src/island/scenery'
import { generateTerrain,footSurface } from '../src/island/terrain'
import { createHabitat } from '../src/wildlife/habitat'
import { distribute,Population } from '../src/wildlife/population'
import { WildlifeSimulation } from '../src/wildlife/simulation'
import { createPlayerSnapshot } from '../src/wildlife/types'

const {height}=generateTerrain()
const sample=createHabitat(height,scenery(height).solids)

for(const hour of [14,22]){
  test('island feeding, shoreline and bedding at hour '+hour,()=>{
    const player=createPlayerSnapshot(), manager=new WildlifeSimulation(player,sample)
    const animals=distribute(sample,11107).filter(a=>a.species==='deer').slice(4)
    const population=new Population(manager,animals,{height,sample,structure:()=>false,visible:()=>false},()=>hour)
    // Keep the silent, hidden observer clear of direct contact.
    Object.assign(player.position,animals[0].position)
    player.position.y+=6
    population.refresh(player.position,()=>false)
    const history=animals.map(()=>['wander'])
    const needs=animals.map(a=>({...a.routine!.needs}))
    const arrivals=new Map<string,number>()
    for(let i=0;i<1800;i++){
      manager.advance(.05)
      manager.updateVisuals()
      animals.forEach((a,j)=>{
        const {state,needs:n}=a.routine!
        const {x,y,z}=a.position
        const pose=a.motion!.pose
        if(a.motion!.holding && pose.speed>.001) throw Error('moving during '+state)
        if(history[j].at(-1)===state) return
        const last=history[j].at(-1)
        if(last==='graze') expect(n.hunger).toBeLessThan(needs[j].hunger)
        if(last==='drink') expect(n.thirst).toBeLessThan(needs[j].thirst)
        if(last==='sleep'||last==='rest') expect(n.fatigue).toBeLessThan(needs[j].fatigue)
        needs[j]={...n}
        history[j].push(state)
        const h=sample(x,z)!
        if(state==='graze') expect(footSurface(x,z,y,h.slope)).toBe('grass')
        if(state==='drink'){
          expect(last).toBe('align')
          expect(y).toBeGreaterThan(0)
          expect(h.shore).toBeGreaterThan(14)
          expect(height(x+.74*Math.sin(pose.heading),z+.74*Math.cos(pose.heading))).toBeLessThanOrEqual(0)
          arrivals.set(a.id,pose.distance)
        }
        if(state==='sleep') expect(last).toBe('rest')
      })
    }
    expect(history[0].slice(0,4)).toEqual(hour===14?['wander','graze','rise','wander']:['wander','rest','sleep','rise'])
    expect(history[0]).toContain('rest')
    expect(history[0]).not.toContain('drink')
    if(hour===14) expect(history.flat()).not.toContain('sleep')
    expect(arrivals.size).toBeGreaterThan(0)
    for(const [id,d] of arrivals) expect(animals.find(a=>a.id===id)!.motion!.pose.distance).toBeGreaterThan(d+2)
    population.dispose()
    manager.dispose()
  })
}

test('moderate hunger prompts grazing at dawn and dusk, while a fed deer keeps exploring',()=>{
  function firstStop(hour:number,hunger:number){
    const player=createPlayerSnapshot(), manager=new WildlifeSimulation(player,sample)
    const animals=distribute(sample,11107).filter(a=>a.species==='deer').slice(4,6)
    const population=new Population(manager,animals,{height,sample,structure:()=>false,visible:()=>false},()=>hour)
    // Keep the silent, hidden observer clear of direct contact.
    Object.assign(player.position,animals[0].position)
    player.position.y+=6
    population.refresh(player.position,()=>false)
    const routine=animals[0].routine!
    Object.assign(routine.needs,{hunger,thirst:.1,fatigue:.1})
    for(let i=0;i<190;i++) manager.advance(.05)
    population.dispose()
    manager.dispose()
    return routine.state
  }
  expect(firstStop(6,.32)).toBe('graze')
  expect(firstStop(18,.32)).toBe('graze')
  expect(firstStop(14,.32)).toBe('wander')
  expect(firstStop(6,.05)).toBe('wander')
})
