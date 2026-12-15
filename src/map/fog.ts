import {project} from './coordinates'

export const resolution=768
const radius=30 // metres, including the feathered margin

// One byte per chart sample, independent of the artwork and camera.
// Keep the strongest observation so lingering never widens the trail.
export class Exploration {
  readonly coverage=new Uint8Array(resolution**2)
  private lastX=Infinity
  private lastZ=Infinity
  private scale:number
  private reach:number
  private brush:Uint8Array
  private paint?: (x:number,y:number,width:number,height:number)=>void

  constructor(private extent:number){
    this.scale=resolution/(2*extent)
    this.reach=Math.ceil(radius*this.scale)
    const side=2*this.reach+1
    this.brush=Uint8Array.from({length:side**2},(_,i)=>{
      const d=Math.hypot(i%side-this.reach,Math.floor(i/side)-this.reach)
      return Math.max(0,Math.min(255,255*(radius-d/this.scale)/12))
    })
  }

  reset(){
    this.coverage.fill(0)
    this.lastX=this.lastZ=Infinity
    this.paint?.(0,0,resolution,resolution)
  }

  visit(x:number,z:number){
    if((x-this.lastX)**2+(z-this.lastZ)**2<.5**2)return
    this.lastX=x;this.lastZ=z
    const {u,v}=project(x,z,this.extent)
    const left=Math.floor(u*resolution)-this.reach,top=Math.floor(v*resolution)-this.reach
    const side=this.reach*2+1
    let first=resolution,last=-1,minX=resolution,maxX=-1
    for(let j=Math.max(0,top);j<Math.min(resolution,top+side);j++){
      for(let i=Math.max(0,left);i<Math.min(resolution,left+side);i++){
        const k=j*resolution+i,value=this.brush[(j-top)*side+i-left]
        if(value>this.coverage[k]){
          this.coverage[k]=value
          first=Math.min(first,j);last=j
          minX=Math.min(minX,i);maxX=Math.max(maxX,i)
        }
      }
    }
    if(last<0)return
    this.paint?.(minX,first,maxX-minX+1,last-first+1)
    return {first,last}
  }

  private terrain?:ImageBitmap

  dispose(){
    this.terrain?.close()
    this.paint=undefined
  }

  attach(sheet:HTMLCanvasElement,terrain:ImageBitmap,mist:ImageData){
    this.terrain=terrain
    sheet.width=terrain.width
    sheet.height=terrain.height
    const chart=sheet.getContext('2d')!
    const scale=sheet.width/resolution
    const layer=document.createElement('canvas')
    layer.width=layer.height=resolution
    const ctx=layer.getContext('2d')!
    this.paint=(x,y,width,height)=>{
      for(let j=y;j<y+height;j++){
        for(let i=x;i<x+width;i++){
          const k=j*resolution+i,p=k*4
          // Vary only the transition with the fixed cloud texture.
          const t=this.coverage[k]/255
          const edge=t+t*(1-t)*Math.max(-1,Math.min(1,(80-mist.data[p+1])/24))
          mist.data[p+3]=255*(1-edge*edge*(3-2*edge))
        }
      }
      ctx.putImageData(mist,0,0,x,y,width,height)
      // Clip both cached layers together, including the interpolation fringe.
      chart.save()
      chart.beginPath()
      chart.rect((x-1)*scale,(y-1)*scale,(width+2)*scale,(height+2)*scale)
      chart.clip()
      chart.clearRect(0,0,sheet.width,sheet.height)
      chart.drawImage(terrain,0,0)
      chart.drawImage(layer,0,0,sheet.width,sheet.height)
      chart.restore()
    }
    this.paint(0,0,resolution,resolution)
  }
}
