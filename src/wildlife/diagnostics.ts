import { Vector3, type Camera } from 'three'
import type { Population } from './population'
import type { Resident } from './species'
import type { Environment, Point } from './types'

const colors:Record<Resident,string>={
  deer:'#ffb454',rabbit:'#fff3ba',fox:'#ff7048',squirrel:'#ed9dec',
  robin:'#c1f779',gull:'#ffffff',duck:'#56f2ce',trout:'#66bcff',
}

// Opt-in development overlay. Project every member, but label each group
// once. Markers intentionally remain readable through cover and water.
export function createOverlay(canvas:HTMLCanvasElement,population:Population,sample:Environment['sample']) {
  const overlay=document.createElement('canvas')
  overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  canvas.parentElement!.appendChild(overlay)
  const ctx=overlay.getContext('2d')!
  const projection=new Vector3()
  const groups=new Set<string>()
  const labels:{x:number,y:number}[]=[]
  const map=document.createElement('canvas')
  const mode=new URLSearchParams(location.search).get('territories')
  const overview=mode==='map'
  const trails=new Map<string,Point[]>()
  const tip=new Vector3()
  const counts=new Map<Resident,number>()
  if (overview) {
    map.width=map.height=256
    const terrain=map.getContext('2d')!
    for (let i=0;i<256;i++) for (let j=0;j<256;j++) {
      const h=sample(i*2-256,j*2-256)!
      terrain.fillStyle=h.y<=0 ? '#20475b' : h.y>30 ? '#938e7d' : h.y<1.3 ? '#c4ac80' :
        h.woodland>.48 ? '#315c4b' : '#66815b'
      terrain.fillRect(i,j,1,1)
    }
    for (const a of population.residents) counts.set(a.species,(counts.get(a.species)??0)+1)
  }
  function dot(x:number,y:number,color:string,r:number) {
    ctx.beginPath()
    ctx.arc(x,y,r,0,2*Math.PI)
    ctx.fillStyle=color
    ctx.fill()
    ctx.strokeStyle='#10232a'
    ctx.lineWidth=1.5
    ctx.stroke()
  }
  function draw(camera:Camera,player:Point) {
    const w=canvas.clientWidth,h=canvas.clientHeight
    if (overlay.width!==w || overlay.height!==h) {
      overlay.width=w
      overlay.height=h
    }
    ctx.clearRect(0,0,w,h)
    ctx.font='bold 14px system-ui'
    ctx.textBaseline='middle'
    if (overview) {
      const size=Math.min(h-205,w-220), x=(w-size-168)/2,y=(h-size)/2+14
      if (size<240) return
      ctx.fillStyle='#10272a'
      ctx.fillRect(x-8,y-8,size+184,size+16)
      ctx.drawImage(map,x,y,size,size)
      const scale=size/512
      for (const a of population.residents) {
        dot(x+(256+a.position.x)*scale,y+(256+a.position.z)*scale,colors[a.species],4)
      }
      dot(x+(256+player.x)*scale,y+(256+player.z)*scale,'#ff366d',6)
      ctx.fillStyle='white'
      ctx.fillText('TERRITORIES',x+size+18,y+24)
      let row=y+60
      for (const [name,count] of counts) {
        dot(x+size+22,row,colors[name],5)
        ctx.fillStyle='white'
        ctx.fillText(name,x+size+36,row)
        ctx.fillText(String(count),x+size+130,row)
        row+=Math.min(32,(size-100)/8)
      }
      ctx.fillText(population.residents.length+' residents',x+size+18,y+size-22)
      return
    }
    camera.updateMatrixWorld()
    groups.clear()
    labels.length=0
    for (const animal of population.residents) {
      if (!population.isActive(animal)) {
        trails.delete(animal.id)
        continue
      }
      const pose=animal.motion?.pose
      if (mode==='motion' && !pose) continue
      const p=pose??animal.position
      projection.set(p.x,p.y,p.z).project(camera)
      if (Math.abs(projection.z)>1 || Math.abs(projection.x)>1 || Math.abs(projection.y)>1) {
        trails.delete(animal.id)
        continue
      }
      const x=(1+projection.x)*w/2,y=(1-projection.y)*h/2
      const color=colors[animal.species]
      if (mode==='motion' && pose) {
        const range=Math.hypot(p.x-player.x,p.z-player.z)
        if (range>40) {
          trails.delete(animal.id)
          continue
        }
        let trail=trails.get(animal.id)
        if (!trail) trails.set(animal.id,trail=[])
        const last=trail.at(-1)
        if (!last || Math.hypot(last.x-p.x,last.z-p.z)>.12) {
          trail.push({x:p.x,y:p.y,z:p.z})
          if (trail.length>45) trail.shift()
        }
        ctx.beginPath()
        for (const point of trail) {
          tip.copy(point).project(camera)
          if (Math.abs(tip.z)<=1) ctx.lineTo((1+tip.x)*w/2,(1-tip.y)*h/2)

        }
        ctx.lineTo(x,y)
        ctx.lineWidth=3
        ctx.strokeStyle=color
        ctx.stroke()
        tip.set(p.x+Math.sin(pose.heading),p.y+Math.tan(pose.pitch),p.z+Math.cos(pose.heading)).project(camera)
        ctx.save()
        ctx.translate(x,y)
        ctx.rotate(Math.atan2((1-tip.y)*h/2-y,(1+tip.x)*w/2-x))
        ctx.beginPath()
        ctx.moveTo(13,0)
        ctx.lineTo(-9,8)
        ctx.lineTo(-5,0)
        ctx.lineTo(-9,-8)
        ctx.closePath()
        ctx.fillStyle=color
        ctx.strokeStyle='#10272a'
        ctx.lineWidth=2
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      } else dot(x,y,color,5)
      if (groups.has(animal.home.id)) continue
      groups.add(animal.home.id)
      const left=Math.max(6,Math.min(w-142,x-68))
      let top=y-48
      while (labels.some(l=>Math.abs(l.x-left)<140 && Math.abs(l.y-top)<30)) top-=31
      if (top<70) continue
      labels.push({x:left,y:top})
      ctx.strokeStyle=color
      ctx.beginPath()
      ctx.moveTo(x,y-5)
      ctx.lineTo(left+68,top+12)
      ctx.stroke()
      ctx.fillStyle='#10272aee'
      ctx.beginPath()
      ctx.roundRect(left,top,136,26,7)
      ctx.fill()
      ctx.fillStyle=color
      ctx.fillText(animal.species,left+10,top+13)
      ctx.fillStyle='white'
      if (animal.fox && mode!=='motion') ctx.fillText(animal.fox.state,left+47,top+13)
      else if (mode==='motion' && pose) ctx.fillText(pose.speed.toFixed(1)+' m/s',left+70,top+13)
      else ctx.fillText(Math.round(Math.hypot(p.x-player.x,p.z-player.z))+' m',left+85,top+13)
    }
  }
  return {draw,dispose:()=>overlay.remove()}
}
