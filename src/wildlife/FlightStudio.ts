import { Vector3,type Camera,type Object3D } from 'three'
import type { Solid } from '../island/scenery'
import type { Population } from './population'
import type { Animal,Environment,Tier } from './types'
import { WildlifeSimulation } from './simulation'
import { FlightMotion } from './flightMotion'
import { FlightWorld } from './flightWorld'
import { PerchSystem,gate } from './perching'
import { agile,broad,instrument } from './flightFixtures'
import { diagnostics } from './flightDiagnostics'

type Fixture=Omit<Animal,'id'|'species'> & {id:`fixture:${string}`,species:'fixture'}

export function createFlightStudio(canvas:HTMLCanvasElement,scene:Object3D,height:FlightWorld['height'],
    solids:readonly Solid[],player:Environment['player'],sample:Environment['sample'],
    population:Population,structure:ConstructorParameters<typeof FlightWorld>[2]){
  const mode=new URLSearchParams(location.search).get('flight')
  const traffic=mode==='traffic'
  const coast=mode==='coast'||traffic
  const profile=coast?broad:agile
  const climbers=population.residents.filter(a=>a.squirrel)
  const world=new FlightWorld(height,solids,structure,(x,y,z,r)=>
    ((x-player.position.x)**2+(z-player.position.z)**2<(r+.35)**2 && Math.abs(y-player.position.y)<r+1)
    || climbers.some(({position:p})=>
    (p.x-x)**2+(p.y-y)**2+(p.z-z)**2<(r+.18)**2))
  const perches=new PerchSystem(world,solids)
  const options=perches.candidates({x:4,z:125},3,agile)
  const branch=options.find(s=>s.key==='2/1/0.79')??options[0]
  const start=coast?new Vector3(5,0,180):gate(branch,profile).addScaledVector(branch.exit,7)
  const ground=world.ground(start.x,start.z,coast?0:Math.atan2(-branch.exit.x,-branch.exit.z),profile)
  if(!ground)throw Error('Flight studio launch site unavailable')
  const motion=new FlightMotion('test',profile,perches,ground)
  const manager=new WildlifeSimulation<Fixture>(player,sample)
  const rig=instrument(profile)
  const hud=diagnostics(canvas,motion,coast?[ground]:[ground,branch],
    traffic?'Shared airspace · 26 rigs':coast?'Broad wing · Coast':mode==='abort'?'Missed approach · Oak':'Agile wing · Oak')
  scene.add(rig.root,hud.group)
  const path=[new Vector3(5,6,201),new Vector3(-8,4,205),new Vector3(-9,3,193),new Vector3(5,3,190)]
  let tier:Tier='near'
  let wait=1.3,waypoint=0,requested=false,aborted=false
  manager.register({id:'fixture:0',species:'fixture',position:motion.position,motion,render(_,next){
    motion.setTier(next)
    tier=next
  },update(dt,_env,nextTier){
    if(nextTier==='dormant')return
    if(motion.settled){
      wait-=dt
      if(wait<=0 && motion.launch()){
        requested=false
        waypoint=0
        wait=2.2
      }
      return
    }
    if(mode==='abort' && !aborted && motion.state==='approach' && motion.position.distanceTo(motion.goal)<2.5){
      motion.abort()
      aborted=true
      return
    }
    if(!['climb','powered','glide'].includes(motion.state))return
    if(coast){
      if(waypoint<path.length){
        if(motion.position.distanceTo(path[waypoint])<3.6)waypoint++
        if(waypoint<path.length){
          motion.flyTo(path[waypoint],waypoint===1||waypoint===2?'glide':'powered')
          return
        }
      }
      if(!requested)requested=motion.land(ground)
    }else if(!requested){
      requested=motion.land(motion.position.distanceTo(ground.point)<3?branch:ground)
    }else if(aborted && !motion.destination)motion.land(ground)
  },dispose:()=>motion.dispose()})
  // A bounded, opt-in workload. Use separate start positions on actual
  // terrain and the same world/claims as the lead instrument.
  const others:{motion:FlightMotion,rig:ReturnType<typeof instrument>,tier:Tier}[]=[]
  if(traffic){
    for(let i=0;i<300 && others.length<25;i++){
      const x=(i%24-12)*2.25,z=178-Math.floor(i/24)*2.6
      if(Math.abs(x-start.x)<2.5 || Math.abs(x)<1.5)continue
      const n=others.length+1,p=n<8?broad:agile
      const site=world.ground(x,z,0,p)
      if(!site||!perches.valid(site,p))continue
      const id=`fixture:${n}` as const
      const extra=new FlightMotion(id,p,perches,site)
      const entry={motion:extra,rig:instrument(p),tier:'near' as Tier}
      others.push(entry)
      scene.add(entry.rig.root)
      const waypoint=new Vector3(x,10+n%5,219)
      let elapsed=0
      manager.register({id,species:'fixture',position:extra.position,motion:extra,
        update(dt,_,next){
          if(next==='dormant')return
          elapsed+=dt
          if(extra.settled && elapsed>1+n*.13)extra.launch()
          if(extra.position.z>215)waypoint.z=158
          if(extra.position.z<162 && elapsed>12)waypoint.z=219
          extra.flyTo(waypoint)
        },
        render(_,next){extra.setTier(next);entry.tier=next},
        dispose(){extra.dispose();entry.rig.dispose()}
      })
    }
  }
  const lens=new Vector3()
  return {update(dt:number,camera:Camera){
    manager.advance(dt)
    manager.updateVisuals()
    const p=motion.pose

    if(traffic)lens.set(4,5,-9)
    else if(coast)lens.set(2.1,1.05,-1.95)
    else lens.set(-.46,.31,.92)
    lens.add(p.position)
    lens.y=Math.max(lens.y,world.surface(lens.x,lens.z)+.27)
    rig.visual.update(p,dt,tier,lens.distanceTo(p.position),!!motion.origin?.branch)
    camera.position.copy(lens)
    camera.lookAt(p.position)
    camera.updateMatrixWorld()
    for(const other of others){
      const q=other.motion.pose
      other.rig.visual.update(q,dt,other.tier,lens.distanceTo(q.position),false)
    }
    hud.update(dt,1+others.length)
  },dispose(){
    manager.dispose()
    hud.dispose()
    rig.dispose()
    perches.dispose()
  }}
}
