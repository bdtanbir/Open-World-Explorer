import {bindWaypoint,type Destination} from './waypoint'
import type {MapSource} from './source'
import {bindMarkers} from './markers'
import {bindPlayer} from './player'

export function viewport(panel:HTMLDialogElement,canvas:HTMLCanvasElement,source:MapSource,destination:Destination,focus?:string){
  const {extent}=source
  const controller=new AbortController()
  const {signal}=controller
  const markers=bindMarkers(panel)
  const waypoint=bindWaypoint(panel,canvas,source,destination,signal,markers.waypoint)
  const player=bindPlayer(panel.querySelector<SVGSVGElement>('.chart-player')!,extent,(x,y,changed,wx,wz)=>{
    markers.player(x,y,changed)
    waypoint.player(x,y,wx,wz)
  })
  const scale=panel.querySelector<HTMLElement>('.chart-scale')!
  const zoomLabel=panel.querySelector<HTMLElement>('.chart-level')!
  let tap:number|undefined
  const pointers=new Map<number,{x:number,y:number}>()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let width=0,height=0,base=0,frame=0
  let x=0,y=0,zoom=1,lastSize=0
  let tx=0,ty=0,target=1
  function draw(){
    frame=0
    const t=reduced.matches||pointers.size?1:.28
    x+=(tx-x)*t;y+=(ty-y)*t;zoom+=(target-zoom)*t
    if(Math.abs(tx-x)+Math.abs(ty-y)+Math.abs(target-zoom)*base>.1)
      frame=requestAnimationFrame(draw)
    else {x=tx;y=ty;zoom=target}
    const size=base*zoom
    const left=x-size/2,top=y-size/2
    canvas.style.transform='translate3d('+left+'px,'+top+'px,0) scale('+size/canvas.width+')'
    waypoint.view(left,top,size)
    player.view(left,top,size)
    markers.view(left,top,size,width,height)
    if(size===lastSize)return
    lastSize=size
    const ppm=size/(extent*2)
    const available=Math.min(146,width*.32)
    const metres=[100,50,20,10,5].find(m=>ppm*m<available)??2
    scale.style.width=metres*ppm+'px'
    const distance=metres+' m',percent=Math.round(zoom*100)+'%'
    if(scale.textContent!==distance)scale.textContent=distance
    if(zoomLabel.textContent!==percent)zoomLabel.textContent=percent
  }
  function update(){
    const limit=base*(target-1)/2
    tx=Math.max(-limit,Math.min(limit,tx))
    ty=Math.max(-limit,Math.min(limit,ty))
    if(!frame && (x!==tx || y!==ty || zoom!==target || !lastSize))frame=requestAnimationFrame(draw)
  }
  function magnify(factor:number,px=0,py=0){
    const next=Math.max(1,Math.min(5,target*factor))
    tx=px+(tx-px)*next/target
    ty=py+(ty-py)*next/target
    target=next
    update()
  }
  function reset(){
    target=1;tx=ty=0
    update()
  }
  function resize(){
    if(width===panel.clientWidth && height===panel.clientHeight)return
    width=panel.clientWidth;height=panel.clientHeight
    lastSize=0
    const prev=base
    base=Math.min(width,height)*.99
    if(prev){tx*=base/prev;ty*=base/prev}
    update()
  }
  const observer=new ResizeObserver(resize)
  panel.addEventListener('markers-change',markers.layout,{signal})
  observer.observe(panel)
  resize()
  if(focus){
    const pin=panel.querySelector<HTMLElement>('.chart-anchor:has([aria-pressed=true])')
    if(pin){
      target=3
      tx=(.5-Number(pin.dataset.u))*base*target
      ty=(.5-Number(pin.dataset.v))*base*target
      update()
      pin.querySelector('button')!.focus({preventScroll:true})
    }
  }
  panel.addEventListener('wheel',e=>{
    if((e.target as Element).closest(".chart-card"))return
    e.preventDefault()
    magnify(Math.exp(-e.deltaY*(e.deltaMode===0?.0016:.035)),e.clientX-width/2,e.clientY-height/2)
  },{signal,passive:false})
  panel.addEventListener('pointerdown',e=>{
    if(e.button!==0 || pointers.size>=2)return
    const target=e.target as Element
    const marker=e.pointerType==='touch' && target.closest('.chart-anchor button')
    if(!marker && target.closest('button,.chart-key,.chart-destination,.chart-controls'))return
    tap=pointers.size?undefined:e.pointerId
    // Keep native marker taps. Transfer both contacts to the map for a pinch.
    if(pointers.size)for(const id of pointers.keys())panel.setPointerCapture(id)
    if(!marker || pointers.size)panel.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    panel.classList.add('dragging')
  },{signal})
  panel.addEventListener('pointermove',e=>{
    const point=pointers.get(e.pointerId)
    if(!point)return
    const dx=e.clientX-point.x,dy=e.clientY-point.y
    if(tap===e.pointerId){
      if(Math.hypot(dx,dy)<6)return
      tap=undefined
      panel.setPointerCapture(e.pointerId)
    }
    if(pointers.size===2){
      const other=Array.from(pointers.values()).find(p=>p!==point)!
      const before=Math.hypot(point.x-other.x,point.y-other.y)
      const after=Math.hypot(e.clientX-other.x,e.clientY-other.y)
      if(before>1)magnify(after/before,(point.x+other.x-width)/2,(point.y+other.y-height)/2)
    }
    tx+=dx/pointers.size;ty+=dy/pointers.size
    point.x=e.clientX;point.y=e.clientY
    update()
  },{signal})
  panel.addEventListener('pointerup',e=>{
    const start=pointers.get(e.pointerId)
    if(start && e.target===panel && tap===e.pointerId && Math.hypot(start.x-e.clientX,start.y-e.clientY)<6)
      waypoint.place(e.clientX,e.clientY)
    tap=undefined
  },{signal})
  panel.addEventListener('lostpointercapture',e=>{
    if(panel.hasPointerCapture(e.pointerId))return
    pointers.delete(e.pointerId)
    if(!pointers.size)panel.classList.remove('dragging')
  },{signal})
  panel.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    switch(e.key){
      case '+':case '=':magnify(1.35);break
      case '-':magnify(1/1.35);break
      case 'Home':case '0':reset();break
      case 'ArrowLeft':tx+=70;break
      case 'ArrowRight':tx-=70;break
      case 'ArrowUp':ty+=70;break
      case 'ArrowDown':ty-=70;break
      default:return
    }
    e.preventDefault()
    update()
  },{signal})
  panel.querySelector('[data-in]')!.addEventListener('click',()=>magnify(1.35),{signal})
  panel.querySelector('[data-out]')!.addEventListener('click',()=>magnify(1/1.35),{signal})
  panel.querySelector('[data-fit]')!.addEventListener('click',reset,{signal})
  return ()=>{
    player.dispose()
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    panel.classList.remove('dragging')
  }
}
