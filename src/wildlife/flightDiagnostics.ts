import { BufferGeometry,Float32BufferAttribute,Group,Line,LineBasicMaterial,Mesh,
  MeshBasicMaterial,SphereGeometry,Vector3 } from 'three'
import type { FlightMotion } from './flightMotion'
import { gate } from './perching'
import type { Support } from './flightTypes'

export function diagnostics(canvas:HTMLCanvasElement,m:FlightMotion,targets:Support[],title:string){
  const group=new Group()
  const panel=document.createElement('div')
  panel.style.cssText='position:absolute;inset:0;color:white;pointer-events:none;font:600 13px system-ui;letter-spacing:.04em'
  panel.innerHTML=`<div style="position:absolute;left:3%;top:5%;background:#0d242ce8;border-radius:10px;padding:14px 19px">
    <div style="font:700 10px monospace;color:#87efda;letter-spacing:.16em">JUNIPER ISLE  /  FLIGHT STUDIO</div>
    <div style="font-size:20px;margin-top:5px">${title}</div></div>
    <div style="position:absolute;right:3%;top:5%;padding:12px 17px;border-radius:10px;background:#0d242ce8"><span style="color:#ffb656">●</span> <b></b></div>
    <div style="position:absolute;bottom:5%;left:3%;right:3%;display:flex;justify-content:space-between;align-items:center;background:#0d242ce8;border-radius:10px;padding:14px 18px;font:600 clamp(10px,1.1vw,15px) monospace">
    <span></span><span></span><span></span><span></span><span style="color:#87efda">D · Guides</span></div>`
  canvas.parentElement!.appendChild(panel)
  const spans=panel.querySelectorAll('span'),label=panel.querySelector('b')!
  function line(n:number,color:number){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(new Float32Array(n*3),3))
    const l=new Line(g,new LineBasicMaterial({color,transparent:true,opacity:.8}))
    l.frustumCulled=false
    group.add(l)
    return g
  }
  const trail=line(80,0x54ffe3),probe=line(2,0xffbd50)
  const marker=new SphereGeometry(.036,8,6)
  const paint=new MeshBasicMaterial({color:0xffbb44})
  for(const s of targets){
    const pin=new Mesh(marker,paint)
    pin.position.copy(s.point)
    group.add(pin)
    line(2,0xffbd50).setFromPoints([s.point,gate(s,m.profile)])
  }
  const history=Array.from({length:80},()=>m.position.clone())
  const guide=new Vector3()
  let elapsed=0,last=0
  const toggle=(e:KeyboardEvent)=>{if(e.code==='KeyD'&&!e.repeat)group.visible=!group.visible}
  window.addEventListener('keydown',toggle)
  return {group,update(dt:number,count:number){
    elapsed+=dt
    if(elapsed<.05)return
    elapsed=0
    const p=m.pose,position=p.position
    if(history[0].distanceToSquared(position)>.0025)history.unshift(history.pop()!.copy(position))
    trail.setFromPoints(history)
    guide.copy(m.velocity).multiplyScalar(.32).add(position)
    probe.setFromPoints([position,guide])
    const probes=m.perches.world.probes-last
    last=m.perches.world.probes
    const data={state:p.state,speed:p.speed,altitude:position.y-m.perches.world.surface(position.x,position.z),
      phase:p.phase,bank:p.bank,claims:m.perches.size,count,probes,position:position.toArray()}
    canvas.dataset.flight=JSON.stringify(data)
    label.textContent=p.state==='goAround'?'Go around':p.state[0].toUpperCase()+p.state.slice(1)
    spans[1].textContent='SPEED  '+p.speed.toFixed(1)+' m/s'
    spans[2].textContent='AGL  '+data.altitude.toFixed(2)+' m'
    spans[3].textContent='BANK  '+Math.round(p.bank*180/Math.PI)+'°'
    spans[4].textContent=count>1?'RIGS  '+count:'CLAIMS  '+data.claims
  },dispose(){
    window.removeEventListener('keydown',toggle)
    panel.remove()
    delete canvas.dataset.flight
    group.removeFromParent()
    for(const child of group.children)if(child instanceof Line){child.geometry.dispose();child.material.dispose()}
    marker.dispose()
    paint.dispose()
  }}
}
