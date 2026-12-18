import { CapsuleGeometry,CylinderGeometry,Group,MeshBasicMaterial,Mesh,MeshStandardMaterial,TorusGeometry,type Object3D } from 'three'
import { AquaticMotion,AquaticWorld,type AquaticProfile } from './aquaticMotion'
import { WildlifeSimulation } from './simulation'
import type { Animal,Environment } from './types'

type Fixture=Omit<Animal,'id'|'species'> & {id:`probe:${string}`,species:'probe'}
type Args=ConstructorParameters<typeof AquaticWorld>

// Development instruments share live water and collisions but never enter
// the resident registry. Each waypoint is [x,z,depth below the surface].
export function createAquaticStudio(canvas:HTMLCanvasElement,scene:Object3D,
  water:Args[0],wakes:Args[2],solids:Args[1],player:Environment['player'],
  sample:Environment['sample'],structure:Args[3]){
  const world=new AquaticWorld(water,solids,wakes,(x,y,z,r)=>
    !!structure?.(x,y,z,r)||((player.position.x-x)**2+(player.position.z-z)**2<(r+.36)**2 &&
      Math.abs(player.position.y-y)<1+r))
  const manager=new WildlifeSimulation<Fixture>(player,sample)
  const shell=new CapsuleGeometry(.115,.2,6,14)
  const band=new TorusGeometry(.118,.015,6,20)
  // A translucent depth gauge draws after the reflective water, still
  // depth-tested against opaque scenery. Only the development rig uses it.
  const gauge=new Group()
  const line=new CylinderGeometry(.012,.012,1,8)
  const marker=new TorusGeometry(.18,.014,6,32)
  const tint=new MeshBasicMaterial({color:0x40ffff,transparent:true,opacity:.84,depthWrite:false})
  const stem=new Mesh(line,tint),ring=new Mesh(marker,tint),ghost=new Mesh(shell,tint)
  ring.rotation.x=ghost.rotation.x=Math.PI/2
  stem.renderOrder=ring.renderOrder=ghost.renderOrder=5
  gauge.add(stem,ring,ghost)
  scene.add(gauge)
  const trim=new MeshStandardMaterial({color:0xffffff})
  const hud=document.createElement('div')
  hud.style.cssText='position:absolute;left:18px;top:124px;padding:12px 16px;border-radius:10px;background:#072329e6;color:white;font:13px/1.75 monospace;white-space:pre;pointer-events:none'
  canvas.parentElement!.append(hud)
  const profile={radius:.12,draft:.035,speed:1.58,turnRate:3.6,acceleration:2.2,verticalSpeed:.65}
  function instrument(name:string,color:number,params:AquaticProfile,route:number[][]){
    const id=`probe:${name}` as const
    const [x,z,depth]=route[0]
    const motion=new AquaticMotion(id,world,params,x,z,depth,Math.PI)
    const rig=new Group()
    const paint=new MeshStandardMaterial({color,emissive:color,emissiveIntensity:.45})
    const hull=new Mesh(shell,paint)
    hull.rotation.x=Math.PI/2
    const stripe=new Mesh(band,trim)
    stripe.position.z=.068
    rig.add(hull,stripe)
    scene.add(rig)
    let index=0,wait=.65
    manager.register({id,species:'probe',position:motion.position,motion,
      update(dt,_env,tier){
        motion.setTier(tier)
        if(tier==='dormant'||!motion.arrived)return
        wait-=dt
        if(wait>0)return
        index=(index+1)%route.length
        const [x,z,d]=route[index]
        if(!motion.seek(x,z,d))throw Error('Invalid aquatic waypoint')
        wait=.5
      },
      render(_,tier){
        motion.setTier(tier)
        rig.visible=tier!=='dormant'&&tier!=='far'
        rig.position.copy(motion.pose.position)
        rig.rotation.set(motion.pose.pitch,motion.pose.yaw,0,'YXZ')
        if(name==='cyan'){
          gauge.visible=rig.visible
          const p=motion.pose.position
          gauge.position.copy(p)
          const length=water(p.x,p.z)!.surface-p.y
          ring.position.y=stem.scale.y=length
          stem.position.y=length/2
          ghost.rotation.set(Math.PI/2+motion.pose.pitch,motion.pose.yaw,0,'YXZ')
        }
      },
      dispose(){motion.dispose();rig.removeFromParent();paint.dispose()}
    })
    return ()=>{
      const {x,y,z}=motion.position,w=water(x,z)!
      return {state:motion.state,index,x,y,z,depth:Math.max(0,w.surface-y),clearance:y-w.bed-params.radius}
    }
  }
  const amber=instrument('amber',0xff7b16,{...profile,bank:{speed:1.06,maxGrade:.55}},
    [[8,49.5,0],[8,41,0],[11,40,0],[8,44,0],[8,49.5,0]])
  const cyan=instrument('cyan',0x00ffff,{...profile,draft:.135},
    [[13,42,.16],[13,38,.46],[9,37,.32],[11,39,.155]])
  let elapsed=0
  return {
    update(dt:number){
      manager.advance(dt)
      manager.updateVisuals()
      elapsed+=dt
      if(elapsed<.1)return
      elapsed=0
      const a=amber(),b=cyan()
      canvas.dataset.aquatic=JSON.stringify({a,b,rings:wakes.count.value})
      hud.textContent='AQUATIC  /  LAKE     '+wakes.count.value+' ripples\nAmber   '+a.state.padEnd(10)+'  '+a.depth.toFixed(2)+' m\nCyan    '+b.state.padEnd(10)+'  '+b.depth.toFixed(2)+' m'
    },
    dispose(){
      manager.dispose()
      gauge.removeFromParent()
      line.dispose()
      marker.dispose()
      tint.dispose()
      shell.dispose()
      band.dispose()
      trim.dispose()
      hud.remove()
      delete canvas.dataset.aquatic
    }
  }
}
