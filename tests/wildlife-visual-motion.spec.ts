import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {Group} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {FoxAsset,foxGroup} from '../src/wildlife/foxRendering'
import {RabbitAsset,rabbitGroup} from '../src/wildlife/rabbitRendering'
import {SquirrelAsset,squirrelGroup} from '../src/wildlife/squirrelRendering'
import {DeerAsset,disposeRig} from '../src/wildlife/rendering'
import {Population,type Individual} from '../src/wildlife/population'
import {WildlifeSimulation} from '../src/wildlife/simulation'
import {createHabitat} from '../src/wildlife/habitat'
import {createPlayerSnapshot} from '../src/wildlife/types'

async function rig(name:string){
  const bytes=readFileSync('public/assets/wildlife/'+name+'.glb')
  return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')).scene
}

for(const species of ['rabbit','fox','squirrel'] as const){
  test(species+' follows the interpolated pose between distant joint updates and on re-entry',async()=>{
    const player=createPlayerSnapshot()
    const height=()=>4,sample=createHabitat(height,[])
    const animal:Individual={id:`${species}:0`,species,position:{x:42,y:4,z:0},
      home:{id:species,species,x:42,z:0,radius:10,region:0}}
    const sim=new WildlifeSimulation(player,sample)
    const pop=new Population(sim,[animal],{height,sample,structure:()=>false},()=>10,[])
    pop.refresh(player.position,()=>false)
    const scene=new Group(),source=await rig(species)
    const group=species==='rabbit'?rabbitGroup(new RabbitAsset(source),pop,scene,height):
      species==='fox'?foxGroup(new FoxAsset(source),pop,scene,height):
      squirrelGroup(new SquirrelAsset(source),pop,scene)
    const root=scene.children[0].children[0],pose=animal.motion!.pose
    const frame=()=>group.update(1/60,player.position)
    frame()
    expect.soft(root.position.x).toBe(pose.x)
    group.update(.1,player.position)
    pose.x+=.05
    pose.heading+=.1
    if(animal.squirrel)animal.squirrel.rotation.setFromAxisAngle(root.up,pose.heading)
    if(animal.rabbit)animal.motion!.hop!.phase=.5
    frame()
    expect.soft(root.position.x).toBe(pose.x)
    if(animal.rabbit)expect.soft(root.position.y).toBeGreaterThan(pose.y)
    if(animal.squirrel)expect.soft(root.quaternion.equals(animal.squirrel.rotation)).toBe(true)
    else expect.soft(root.rotation.y).toBeCloseTo(pose.heading)
    player.position.x=-50
    frame()
    expect(root.visible).toBe(false)
    pose.x+=1
    player.position.x=0
    frame()
    expect(root.position.x).toBe(pose.x)
    group.dispose()
    pop.dispose()
    sim.dispose()
  })
}

for(const [name,distance] of [['rabbit',10],['roe',22]] as const){
  test(name+' detail stays stable across small distance reversals',async()=>{
    const source=await rig(name)
    const asset=name==='rabbit'?new RabbitAsset(source):new DeerAsset(source)
    const model=asset.create(0)
    const near=model.root.getObjectByName('NearFur')!
    const far=model.root.getObjectByName('FarFur')!
    for(const [delta,high] of [[-.1,true],[.1,true],[2,false],[-.1,false],[-2,true]] as const){
      model.detail(distance+delta)
      expect(near.visible).toBe(high)
      expect(far.visible).toBe(!high)
    }
    disposeRig(model.root)
    asset.dispose()
  })
}
