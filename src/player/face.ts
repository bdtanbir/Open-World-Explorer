import { MathUtils, type Object3D, type SkinnedMesh } from 'three'

const {damp,clamp,smoothstep}=MathUtils

export class Expression {
  private clock=0
  private nextBlink=1.8
  private nextLook=1.1
  private aim=0
  private look=0
  blink=0
  smile=0
  constructor(private joints:Record<string,Object3D>,private meshes:SkinnedMesh[]){}

  update(dt:number, speed:number, turn:number, air:number, swim:number) {
    const t=this.clock+=dt
    const focus=smoothstep(speed,1,5)
    if(t>this.nextLook){
      this.nextLook=t+1.3+Math.random()*2.2
      this.aim=Math.random()*2-1
    }
    this.look=damp(this.look,this.aim,5,dt)
    const gaze=clamp(this.look*(1-focus*.82)+turn,-1,1)
    const elapsed=t-this.nextBlink
    this.blink=smoothstep(elapsed,0,.075)*(1-smoothstep(elapsed,.095,.21))
    if(elapsed>.22)this.nextBlink=t+2.1+Math.random()*3.3
    for(const mesh of this.meshes)if(mesh.morphTargetInfluences)mesh.morphTargetInfluences[0]=this.blink
    this.smile=(1-focus)*(1-air)*(.45+.5*Math.sin(1.14*t))
    const head=this.joints.Head
    this.joints.Neck.rotation.y=.1*gaze
    head.rotation.set(.039*Math.sin(t*1.64)-.105*focus-.18*air-.68*swim,.24*gaze,.042*this.look)
    for(const s of [1,-1]){
      const side=s===1?'L':'R'
      const eye=this.joints['Gaze'+side]
      const offset=(1-this.blink)*clamp(gaze+.45*(this.aim-this.look),-1,1)
      eye.position.x=.05*s+.0058*offset
      eye.position.z=.11-.00085*s*offset
      eye.rotation.x=.035*Math.sin(t*1.57)*(1-this.blink)
      this.joints['Brow'+side].position.y=.16+.003*air-.0024*focus+.003*Math.max(0,s*gaze)
      this.joints['Smile'+side].position.set(s*(.03+.003*this.smile),.046+.005*this.smile-.003*focus,.11)
    }
  }
}
