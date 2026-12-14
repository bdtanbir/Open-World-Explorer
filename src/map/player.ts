import {project} from './coordinates'

type Track=(x:number,z:number,heading:number)=>void

// The island has one player and one map. Subscribe only while the chart is open.
export let trackPlayer:Track|undefined

export function bindPlayer(marker:SVGSVGElement,extent:number,onPosition:(x:number,y:number,viewChanged:boolean)=>void){
  let left=0,top=0,size=0
  let lastX=NaN,lastZ=NaN,lastHeading=NaN
  let point:ReturnType<typeof project>|undefined
  function place(viewChanged=false){
    if(!point || !size)return
    const x=left+point.u*size,y=top+point.v*size
    onPosition(x,y,viewChanged)
    // Three rotates about +Y, while positive screen angles turn clockwise.
    marker.style.transform='translate('+x+'px,'+y+'px) rotate('+(-lastHeading)+'rad)'
  }
  trackPlayer=(x,z,heading)=>{
    if(lastX===x && lastZ===z && lastHeading===heading)return
    if(lastX!==x || lastZ!==z)point=project(x,z,extent)
    lastX=x;lastZ=z;lastHeading=heading
    place()
  }
  return {
    view(x:number,y:number,width:number){
      left=x;top=y;size=width
      place(true)
    },
    dispose(){
      trackPlayer=undefined
      marker.style.removeProperty('transform')
    },
  }
}
