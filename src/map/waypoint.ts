import {project,unproject} from './coordinates'
import {useMapSource,type MapSource} from './source'

type Point={x:number,z:number}
export type Destination={point?:Point,save:(point?:Point)=>void}

export function validPoint({x,z}:Point,source:MapSource){
  const height=useMapSource.getState().height
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x)<source.extent &&
    Math.abs(z)<source.extent && height && height(x,z)>0 &&
    !source.solids.some(s=>(s.x-x)**2+(s.z-z)**2<s.radius**2)
}

export function guidance(from:Point,to:Point){
  const dx=to.x-from.x,dz=to.z-from.z
  const distance=Math.hypot(dx,dz)
  const angle=Math.atan2(dx,-dz)
  const degrees=(Math.round(angle*180/Math.PI)+360)%360
  const direction=['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]
  const text=distance<.5?'Arrived':Math.round(distance)+' m · '+direction+' '+degrees+'°'
  return {angle,distance,text}
}

export function bearing(from:Point,to:Point){
  return guidance(from,to).text
}

export function bindWaypoint(panel:HTMLDialogElement,sheet:HTMLCanvasElement,source:MapSource,
  destination:Destination,signal:AbortSignal,reserve:(x:number,y:number)=>void){
  const flag=panel.querySelector<SVGSVGElement>('.chart-flag')!
  const route=panel.querySelector<HTMLElement>('.chart-route')!
  const target=panel.querySelector<HTMLElement>('.chart-target')!
  const label=target.querySelector('strong')!
  const hint=panel.querySelector<HTMLElement>('.chart-instruction')!
  const warning=panel.querySelector<HTMLElement>('.chart-warning')!
  let timer=0,left=0,top=0,size=0
  const player={x:NaN,z:NaN}
  let px=0,py=0,x=Infinity,y=Infinity

  function position(){
    const point=destination.point
    if(point && size){
      const {u,v}=project(point.x,point.z,source.extent)
      x=left+u*size;y=top+v*size
      flag.style.transform='translate('+x+'px,'+y+'px)'
    }else x=y=Infinity
    reserve(x,y)
  }

  function render(updateBearing:boolean){
    const point=destination.point
    if(!point || !Number.isFinite(player.x) || !size)return
    const length=Math.hypot(x-px,y-py)
    if(route.hidden!==(length<32))route.hidden=length<32
    route.style.width=Math.max(0,length-32)+'px'
    route.style.transform='translate('+px+'px,'+py+'px) rotate('+Math.atan2(y-py,x-px)+'rad) translateX(22px)'
    if(!updateBearing)return
    const text=bearing(player,point)
    if(label.textContent!==text)label.textContent=text
  }

  function select(point?:Point){
    if(point!==destination.point)destination.save(point)
    destination.point=point
    clearTimeout(timer)
    warning.textContent=''
    target.hidden=!point
    hint.hidden=!!point
    flag.style.display=point?'block':'none'
    route.hidden=true
    position()
    panel.dispatchEvent(new Event('markers-change'))
    render(true)
  }

  select(destination.point)
  target.querySelector('button')!.addEventListener('click',()=>{
    select()
    panel.focus({preventScroll:true})
  },{signal})
  signal.addEventListener('abort',()=>clearTimeout(timer))
  return {
    place(clientX:number,clientY:number){
      const rect=sheet.getBoundingClientRect()
      const u=(clientX-rect.left)/rect.width,v=(clientY-rect.top)/rect.height
      const point=unproject(u,v,source.extent)
      if(validPoint(point,source)){
        select(point)
        return
      }
      clearTimeout(timer)
      warning.textContent='Choose open land on the island'
      timer=window.setTimeout(()=>{warning.textContent=''},2000)
    },
    view(x:number,y:number,width:number){
      left=x;top=y;size=width
      position()
    },
    player(x:number,y:number,worldX:number,worldZ:number){
      const moved=player.x!==worldX || player.z!==worldZ
      px=x;py=y
      player.x=worldX;player.z=worldZ
      render(moved)
    },
  }
}
