// A bound commits to one validated direction. Turn on planted paws and
// retain both phase samples so render frames never advance the simulation.
export class RabbitHop {
  phase=0
  private previous=0
  private progress=0
  private duration=0
  private length=0
  yaw=0
  get busy(){return this.duration>0}

  plan(yaw:number,length:number,speed:number){
    this.yaw=yaw
    this.length=length
    this.duration=Math.max(.22,length/speed)
  }

  advance(dt:number,aligned:boolean){
    if(this.progress===1)this.progress=0
    this.previous=this.progress
    if(!this.busy || !aligned){
      this.progress=0
      return 0
    }
    this.progress=Math.min(1,this.progress+dt/this.duration)
    if(this.progress===1)this.duration=0
    const fraction=(v:number)=>Math.min(1,Math.max(0,(v-.12)/.78))
    return this.length*(fraction(this.progress)-fraction(this.previous))
  }

  stop(){
    this.progress=this.duration=0
  }

  interpolate(alpha:number){
    this.phase=this.previous+(this.progress-this.previous)*alpha
  }
}
