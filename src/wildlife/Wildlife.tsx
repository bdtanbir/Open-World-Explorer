import {RiverSounds} from '../audio/river'
import {BirdSounds} from '../audio/birds'
import {GroundSounds} from '../audio/ground'
import {useMix} from '../audio/mix'
import { Dragonflies } from './dragonflies'
import { dragonflyGroup } from './dragonflyRendering'
import { Butterflies } from './butterflies'
import { butterflyGroup } from './butterflyRendering'
import { troutGroup } from './troutRendering'
import {AquaticWorld} from './aquaticMotion'
import type {WaterWakes} from '../island/waterWakes'
import type {createWaterSampler} from '../island/waterSurface'
import { RobinAsset,robinGroup } from './robinRendering'
import { GullAsset,gullGroup } from './gullRendering'
import { DuckAsset,duckGroup } from './duckRendering'
import { SquirrelAsset,squirrelGroup } from './squirrelRendering'
import { FoxAsset,foxGroup } from './foxRendering'
import { RabbitAsset,rabbitGroup } from './rabbitRendering'
import { useRuntime } from '../runtime'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DeerAsset, deerHerd } from './rendering'
import { useRapier } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { useFrame, useThree, type RootState } from '@react-three/fiber'
import { type Group, Frustum, Matrix4, Sphere } from 'three'
import type { Solid } from '../island/scenery'
import { createHabitat } from './habitat'
import { distribute, Population } from './population'
import { WildlifeSimulation } from './simulation'
import type { PlayerSnapshot, Point } from './types'

interface Props {
  plants:Group
  wind:{value:number}
  water:ReturnType<typeof createWaterSampler>
  wakes:WaterWakes
  height: (x:number,z:number)=>number
  solids: readonly Solid[]
  player: PlayerSnapshot
}

export function Wildlife({plants,wind,water,wakes,height,solids,player}:Props) {
  const {rapier,world}=useRapier()
  const scene=useThree(state=>state.scene)
  const canvas = useThree(state=>state.gl.domElement)
  const frame = useRef<((state:RootState,dt:number)=>void) | null>(null)
  useFrame((state,dt)=>frame.current?.(state,dt))
  useEffect(()=>{
    const sample=createHabitat(height,solids)
    const manager=new WildlifeSimulation(player,sample)
    // Only query fixed geometry near landmarks. Exclude the terrain mesh at
    // the origin, which is sampled directly, and never create animal colliders.
    const probe=new rapier.Ball(1)
    const rotation={x:0,y:0,z:0,w:1}
    const ray=new rapier.Ray({x:0,y:0,z:0},{x:0,y:0,z:0})
    const structure=(x:number,y:number,z:number,radius:number)=> {
      probe.radius=radius
      return !!world.intersectionWithShape({x,y:y+radius,z},rotation,probe,
        rapier.QueryFilterFlags.ONLY_FIXED,undefined,undefined,undefined,collider=>{
          const center=collider.parent()?.translation()
          return !!center && (center.x!==0 || center.z!==0)
        })
    }
    const aquaticWorld=new AquaticWorld(water,solids,wakes,(x,y,z,r)=>structure(x,y-r,z,r))
    const population=new Population(manager,distribute(sample,manager.seed),{
      height,sample,
      visible(from,to,eye){
        Object.assign(ray.origin,{x:from.x,y:from.y+eye,z:from.z})
        Object.assign(ray.dir,{x:to.x-from.x,y:to.y+.5-ray.origin.y,z:to.z-from.z})
        return !world.castRay(ray,1,true,rapier.QueryFilterFlags.ONLY_FIXED)
      },
      structure
    },()=>useRuntime.getState().minute/60,solids,aquaticWorld)
    const butterflies=population.air && new Butterflies(plants,population.air,player,sample,
      ()=>useRuntime.getState().minute/60,()=>wind.value)
    const dragonflies=population.air && new Dragonflies(plants,solids,population.air,player,sample,
      ()=>useRuntime.getState().minute/60,()=>wind.value)
    const darters=dragonflyGroup(scene)
    const watchDragonfly=import.meta.env.DEV && new URLSearchParams(location.search).has('dragonfly')
    const insects=butterflyGroup(scene)
    const observe=import.meta.env.DEV && new URLSearchParams(location.search).has('butterfly')
    const trout=troutGroup(population,scene)
    let follow=import.meta.env.DEV && new URLSearchParams(location.search).has('trout')
      ? population.residents.find(a=>a.id==='trout:8')?.trout : undefined
    let tracking=true
    const changeFish=(event:KeyboardEvent)=>{
      if(event.key==='0')tracking=!tracking
      if(follow&&event.key==='9')follow=population.residents.find(a=>a.id==='trout:9')?.trout
    }
    if(follow||observe||watchDragonfly)window.addEventListener('keydown',changeFish)
    const frustum=new Frustum(), matrix=new Matrix4(), bounds=new Sphere()
    bounds.radius=2
    const visible=(p:Point)=>{
      bounds.center.set(p.x,p.y,p.z)
      return frustum.intersectsSphere(bounds)
    }
    let elapsed=.25
    let overlay:ReturnType<typeof import('./diagnostics').createOverlay> | undefined
    let disposed=false
    let aquatic:ReturnType<typeof import('./AquaticStudio').createAquaticStudio>|undefined
    if(import.meta.env.DEV && new URLSearchParams(location.search).has('aquatic')){
      import('./AquaticStudio').then(({createAquaticStudio})=>{
        if(disposed)return
        const sphere=new rapier.Ball(1)
        aquatic=createAquaticStudio(canvas,scene,water,wakes,solids,player,sample,(x,y,z,r)=>{
          sphere.radius=r
          return !!world.intersectionWithShape({x,y,z},rotation,sphere,rapier.QueryFilterFlags.ONLY_FIXED,
            undefined,undefined,undefined,collider=>{
              const origin=collider.parent()?.translation()
              return !!origin && (origin.x!==0||origin.y!==0||origin.z!==0)
            })
        })
      })
    }
    let studio:ReturnType<typeof import('./FlightStudio').createFlightStudio> | undefined
    if(import.meta.env.DEV && new URLSearchParams(location.search).has('flight')){
      import('./FlightStudio').then(({createFlightStudio})=>{
        if(disposed)return
        const sphere=new rapier.Ball(1)
        studio=createFlightStudio(canvas,scene,height,solids,player,sample,population,(x,y,z,r)=>{
          sphere.radius=r
          return !!world.intersectionWithShape({x,y,z},rotation,sphere,rapier.QueryFilterFlags.ONLY_FIXED,
            undefined,undefined,undefined,collider=>{
              const origin=collider.parent()?.translation()
              return !!origin && (origin.x!==0 || origin.y!==0 || origin.z!==0)
            })
        })
      })
    }
    let robins:ReturnType<typeof robinGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/robin.glb',gltf=>{
      const asset=new RobinAsset(gltf.scene)
      if(disposed)asset.dispose()
      else robins=robinGroup(asset,population,scene)
    })
    let gulls:ReturnType<typeof gullGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/gull.glb',gltf=>{
      const asset=new GullAsset(gltf.scene)
      if(disposed)asset.dispose()
      else gulls=gullGroup(asset,population,scene)
    })
    let ducks:ReturnType<typeof duckGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/duck.glb',gltf=>{
      const asset=new DuckAsset(gltf.scene)
      if(disposed)asset.dispose()
      else ducks=duckGroup(asset,population,scene)
    })
    let squirrels:ReturnType<typeof squirrelGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/squirrel.glb',gltf=>{
      const asset=new SquirrelAsset(gltf.scene)
      if(disposed)asset.dispose()
      else squirrels=squirrelGroup(asset,population,scene)
    })
    let foxes:ReturnType<typeof foxGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/fox.glb',gltf=>{
      const asset=new FoxAsset(gltf.scene)
      if(disposed)asset.dispose()
      else foxes=foxGroup(asset,population,scene,height)
    })
    let rabbits:ReturnType<typeof rabbitGroup> | undefined
    new GLTFLoader().load('/assets/wildlife/rabbit.glb',gltf=>{
      const asset=new RabbitAsset(gltf.scene)
      if(disposed) asset.dispose()
      else rabbits=rabbitGroup(asset,population,scene,height)
    })
    let herd:ReturnType<typeof deerHerd> | undefined
    new GLTFLoader().load('/assets/wildlife/roe.glb',gltf=>{
      const asset=new DeerAsset(gltf.scene)
      if(disposed) asset.dispose()
      else herd=deerHerd(asset,population,scene,height)
    })
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('territories')) {
      import('./diagnostics').then(({createOverlay})=>{
        if (!disposed) overlay=createOverlay(canvas,population,sample)
      })
    }
    let riverSounds:RiverSounds|undefined
    let birdSounds:BirdSounds|undefined
    let groundSounds:GroundSounds|undefined
    frame.current=({camera},dt)=>{
      elapsed+=dt
      if (elapsed>=.25) {
        elapsed=0
        camera.updateMatrixWorld()
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
        population.refresh(player.position,visible)
        if (import.meta.env.DEV) {
          if(robins) canvas.dataset.robins=JSON.stringify(robins.diagnostics())
          if(gulls) canvas.dataset.gulls=JSON.stringify(gulls.diagnostics())
          if(ducks) canvas.dataset.ducks=JSON.stringify(ducks.diagnostics())
          if(squirrels) canvas.dataset.squirrels=JSON.stringify(squirrels.diagnostics())
          if(foxes) canvas.dataset.foxes=JSON.stringify(foxes.diagnostics())
          if(rabbits) canvas.dataset.rabbits=JSON.stringify(rabbits.diagnostics())
          if(herd) canvas.dataset.deer=JSON.stringify(herd.diagnostics())
          canvas.dataset.wildlife=JSON.stringify({...manager.diagnostics(),total:population.residents.length})
        }
      }
      manager.advance(dt)
      manager.updateVisuals()
      const audio=useMix.getState().wildlife
      if(groundSounds?.audio!==audio){
        groundSounds?.dispose()
        birdSounds?.dispose()
        riverSounds=audio?new RiverSounds(audio,population.residents):undefined
        birdSounds=audio?new BirdSounds(audio,manager,population.residents):undefined
        groundSounds=audio?new GroundSounds(audio,manager,population.residents):undefined
      }
      groundSounds?.update()
      riverSounds?.update(manager)
      birdSounds?.update()
      if(follow){
        const {center,activity,splashes,pitch}=follow
        const {x,y,z}=center,w=water(x,z)!
        const lift=Math.max(0,y+.06)
        if(tracking){
          camera.position.set(x+.63,.48+lift,z+.12)
          camera.lookAt(x,Math.max(-.18,y*.8),z)
        }
        canvas.dataset.trout=JSON.stringify({id:follow.id,x,y,z,activity,splashes,pitch,...w})
      }
      if(butterflies){
        butterflies.update(dt)
        if(observe){
          const b=[...butterflies.active.values()].find(b=>b.patch.seed===152)
          if(b){
            const {pose,activity,wing,probe}=b
            if(tracking){
              camera.position.set(pose.x+.145,pose.y+.16,pose.z+.13)
              camera.lookAt(pose)
            }
            canvas.dataset.butterfly=JSON.stringify({pose,activity,wing,probe,tracking,count:butterflies.active.size})
          }
        }
        insects.update(butterflies.active.values(),camera.position)
      }
      if(dragonflies){
        dragonflies.update(dt,riverSounds)
        if(watchDragonfly){
          const b=[...dragonflies.active.values()].find(b=>b.home.seed===1)
          if(b){
            const {pose,activity,fore,hind}=b
            if(tracking){
              camera.position.set(pose.x-.16,pose.y+.18,pose.z+.13)
              camera.lookAt(pose)
            }
            canvas.dataset.dragonfly=JSON.stringify({pose,activity,fore,hind,tracking,count:dragonflies.active.size})
          }
        }
        darters.update(dragonflies.active.values(),camera.position)
      }
      trout.update(camera.position)
      robins?.update(dt,camera.position)
      gulls?.update(dt,camera.position)
      ducks?.update(dt,camera.position)
      squirrels?.update(dt,player.position,groundSounds)
      foxes?.update(dt,player.position,groundSounds)
      rabbits?.update(dt,player.position)
      herd?.update(dt,player.position,groundSounds)
      aquatic?.update(dt)
      studio?.update(dt,camera)
      overlay?.draw(camera,player.position)
    }
    return ()=>{
      disposed=true
      frame.current=null
      aquatic?.dispose()
      studio?.dispose()
      overlay?.dispose()
      robins?.dispose()
      gulls?.dispose()
      window.removeEventListener('keydown',changeFish)
      delete canvas.dataset.trout
      delete canvas.dataset.butterfly
      delete canvas.dataset.dragonfly
      darters.dispose()
      dragonflies?.dispose()
      insects.dispose()
      butterflies?.dispose()
      trout.dispose()
      ducks?.dispose()
      squirrels?.dispose()
      foxes?.dispose()
      rabbits?.dispose()
      herd?.dispose()
      groundSounds?.dispose()
      birdSounds?.dispose()
      population.dispose()
      manager.dispose()
      if (import.meta.env.DEV) {
        delete canvas.dataset.robins
        delete canvas.dataset.gulls
        delete canvas.dataset.ducks
        delete canvas.dataset.squirrels
        delete canvas.dataset.foxes
        delete canvas.dataset.rabbits
        delete canvas.dataset.deer
        delete canvas.dataset.wildlife
      }
    }
  },[plants,wind,water,wakes,height,solids,player,canvas,rapier,world,scene])
  return null
}
