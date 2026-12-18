import {Vector4} from 'three'

// Packed (x,z,age,strength) events. A moving series of expanding rings
// produces a trailing wake without another render target or particle meshes.
export const wakeLimit=12
export class WaterWakes {
  readonly rings=Array.from({length:wakeLimit},()=>new Vector4())
  readonly count={value:0}
  private owners:string[]=[]

  emit(owner:string,x:number,z:number,strength:number){
    if(!(strength>0) || !Number.isFinite(x+z+strength))return
    let i=this.count.value
    if(i===wakeLimit){
      i=0
      for(let j=1;j<wakeLimit;j++)if(this.rings[j].z>this.rings[i].z)i=j
    }else this.count.value++
    this.owners[i]=owner
    this.rings[i].set(x,z,0,Math.min(1,strength))
  }
  advance(dt:number){
    for(let i=this.count.value-1;i>=0;i--){
      if((this.rings[i].z+=dt)>=1.6)this.remove(i)
    }
  }
  release(owner:string){
    for(let i=this.count.value-1;i>=0;i--)if(this.owners[i]===owner)this.remove(i)
  }
  private remove(i:number){
    const last=--this.count.value
    this.rings[i].copy(this.rings[last])
    this.owners[i]=this.owners[last]
    this.owners.pop()
  }
}
