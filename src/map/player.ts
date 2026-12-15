import {project} from './coordinates'

type Track=(x:number,z:number,heading:number)=>void

// The island has one player and one map. Position the arrow only while the chart is open.
let updateArrow:Track|undefined
let observe:Track|undefined

export function observePlayer(callback:Track){
  observe=callback
  return ()=>{observe=undefined}
}

export const trackPlayer:Track=(x,z,heading)=>{
  observe?.(x,z,heading)
  updateArrow?.(x,z,heading)
}

export function bindPlayer(marker:SVGSVGElement,extent:number,onPosition:(x:number,y:number,viewChanged:boolean,worldX:number,worldZ:number)=>void){
  let left=0,top=0,size=0
  let lastX=NaN,lastZ=NaN,lastHeading=NaN
  let point:ReturnType<typeof project>|undefined
  function place(viewChanged:boolean,moved=false){
    if(!point || !size)return
    const x=left+point.u*size,y=top+point.v*size
    if(viewChanged || moved)onPosition(x,y,viewChanged,lastX,lastZ)
    // Three rotates about +Y, while positive screen angles turn clockwise.
    marker.style.transform='translate('+x+'px,'+y+'px) rotate('+(-lastHeading)+'rad)'
  }
  updateArrow=(x,z,heading)=>{
    if(lastX===x && lastZ===z && lastHeading===heading)return
    const moved=lastX!==x || lastZ!==z
    if(moved)point=project(x,z,extent)
    lastX=x;lastZ=z;lastHeading=heading
    place(false,moved)
  }
  return {
    view(x:number,y:number,width:number){
      left=x;top=y;size=width
      place(true)
    },
    dispose(){
      updateArrow=undefined
      marker.style.removeProperty('transform')
    },
  }
}
