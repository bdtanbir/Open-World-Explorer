import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import { randomStream } from './terrain'

const up = new Vector3(0,1,0)
const radial = (angle: number) => new Vector3(Math.cos(angle),0,Math.sin(angle))
const turn = 2.399963

// Indexed branches and curved sprays share an atlas and one instanced draw.
class Plant {
  positions: number[] = []
  normals: number[] = []
  colors: number[] = []
  uvs: number[] = []
  bends: number[] = []
  indices: number[] = []

  vertex(p: Vector3, n: Vector3, tint: Color, tile: number, u: number, v: number, bend: number) {
    this.positions.push(p.x,p.y,p.z)
    this.normals.push(n.x,n.y,n.z)
    this.colors.push(tint.r,tint.g,tint.b)
    this.uvs.push((tile+.01+u*.98)/4,.01+v*.98)
    this.bends.push(bend)
  }

  limb(a: Vector3, b: Vector3, base: number, tip: number, sides: number, tint: Color) {
    const axis = b.clone().sub(a).normalize()
    const x = new Vector3().crossVectors(axis,new Vector3(1,0,.1)).normalize()
    const z = new Vector3().crossVectors(axis,x)
    for (let i=0; i<=sides; i++) {
      const angle = 2*Math.PI*i/sides
      const normal = x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(z,Math.sin(angle))
      const k = this.bends.length
      this.vertex(a.clone().addScaledVector(normal,base),normal,tint,0,i/sides,0,0)
      this.vertex(b.clone().addScaledVector(normal,tip),normal,tint,0,i/sides,1,0)
      if (i) this.indices.push(k-2,k,k+1,k-2,k+1,k-1)
    }
  }

  spray(start: Vector3, angle: number, reach: number, rise: number, width: number,
        arch: number, tile: number, tint: Color, steps: number, flex: number) {
    const forward = radial(angle)
    const side = radial(angle+Math.PI*.5)
    for (let j=0; j<=steps; j++) {
      const t = j/steps
      const p = start.clone().addScaledVector(forward,t*reach)
      p.y += rise*t+4*arch*t*(1-t)
      const k = this.bends.length
      for (const sign of [-1,1]) {
        const n = forward.clone().multiplyScalar(.45).addScaledVector(side,sign*.34)
          .addScaledVector(up,.8).normalize()
        this.vertex(p.clone().addScaledVector(side,sign*width*.5),n,
          tint.clone().multiplyScalar(.59+.53*t),tile,sign===1 ? 1 : 0,t,flex*t)
      }
      if (j) this.indices.push(k-2,k-1,k,k,k-1,k+1)
    }
  }

  finish() {
    const geo = new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    geo.setAttribute('normal',new Float32BufferAttribute(this.normals,3))
    geo.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    geo.setAttribute('uv',new Float32BufferAttribute(this.uvs,2))
    geo.setAttribute('bend',new Float32BufferAttribute(this.bends,1))
    geo.setIndex(this.indices)
    return geo
  }
}

export type Species = 'oak' | 'birch' | 'pine' | 'fir'

// A few load-bearing lower limbs in tree-local space, shared by every instance.
export type Limb = {start:Vector3,end:Vector3,base:number,tip:number,trunk:Vector3}

export function tree(species: Species, distant: boolean, limbs?:Limb[]) {
  const plant = new Plant()
  const random = randomStream()
  const conifer = species==='pine' || species==='fir'
  const slim = species==='birch' || species==='fir'
  const bark = new Color(species==='birch' ? '#fff9ed' : '#ad9481')
  const height = conifer ? (slim ? 12.2 : 9.6) : slim ? 9.3 : 7.6
  const trunk = (t: number) => new Vector3(.23*t*t,t*height,.16*t*t)
  plant.limb(new Vector3(0,-.55,0),trunk(.43),.29,.18,distant ? 5 : 10,bark)
  plant.limb(trunk(.43),trunk(1),.18,.023,distant ? 4 : 7,bark)
  if (!distant) {
    for (let j=0; j<6; j++) {
      const root = radial(turn*j).multiplyScalar(.65+random()*.3)
      root.y = -.2
      plant.limb(trunk(.075),root,.145,.055,5,bark)
    }
  }
  const count = conifer ? 62 : 18
  for (let i=0; i<count; i++) {
    const a = turn*i + Math.sin(i*4.27)*.39
    const t = i/count
    const start = trunk((conifer ? .22 : .32)+t*(conifer ? .77 : .6))
    const span = conifer ? (2.55-2.22*t) : (slim ? 1.65 : 2.6)*Math.sqrt(1-t*t)
    const length = span*(.76+.35*random())*(species==='fir' ? .83 : 1)
    const lift = conifer ? .24+t*.36 : (slim ? 2.25 : 1.36)*(.65+.52*random())
    const end = start.clone().addScaledVector(radial(a),length)
    end.y += lift
    const tint = new Color(conifer ? '#396544' : slim ? '#81a143' : '#658934')
      .lerp(new Color(conifer ? '#87a65b' : '#bad457'),t*.52+random()*.14)
    if (distant && i%2) continue
    if (conifer) {
      const width = (.66+length*.62)*(distant ? 1.38 : 1)
      plant.spray(start,a,length*1.22,lift-.95*(1-t),width,.46,2,tint,2,.09)
      if (!distant) {
        if(i<6)limbs?.push({start,end,base:.042,tip:.012,trunk:trunk(.43)})
        plant.limb(start,end,.042,.012,3,bark)
      }
      plant.spray(start,a+.22,length*.88,lift+.65,width*.81,.19,2,tint,distant ? 1 : 2,.09)
    } else {
      if (distant) {
        plant.limb(start,end,.093,.026,3,bark)
      } else {
        const elbow = start.clone().lerp(end,.48).addScaledVector(radial(a+1.57),.24*Math.cos(i))
        elbow.y += .26*Math.sin(i*2.4)
        if(i<4)limbs?.push({start,end:elbow,base:.108,tip:.064,trunk:trunk(.43)})
        plant.limb(start,elbow,.108,.064,5,bark)
        plant.limb(elbow,end,.067,.024,4,bark)
      }
      const sprays = distant ? 5 : 9
      for (let j=0; j<sprays; j++) {
        const direction = a+turn*j+Math.sin(i*3.1+j)*.38
        const origin = end.clone().lerp(start,.08+(j%4)*.11)
        const reach = (slim ? 1.06 : 1.49)*(distant ? 1.36 : 1)
        const rise = (j%5-1)*.45 + .14 + Math.sin(j*34+i)*.24
        if (!distant && j%3===0) {
          const fork = origin.clone().addScaledVector(radial(direction),reach*.7)
          fork.y += rise*.7+.24
          plant.limb(origin,fork,.034,.007,3,bark)
        }
        plant.spray(origin,direction,reach,rise,reach*1.05,.29,1,tint,distant ? 1 : 2,.115)
      }
    }
  }
  return plant.finish()
}

export function understory(fern: boolean) {
  const plant = new Plant()
  for (let i=0; i<(fern ? 10 : 22); i++) {
    const t = i/(fern ? 10 : 22)
    const reach = (fern ? .72 : 1.05)*(1-.68*t)
    plant.spray(new Vector3(0,-.06,0),turn*i,reach,(fern ? .12 : .45)+t*(fern ? .66 : .92),
      fern ? .36 : .84,fern ? .24 : .16,fern ? 3 : 1,
      new Color(fern ? '#83b442' : '#649236').multiplyScalar(.72+.63*t),3,.058)
  }
  return plant.finish()
}

export function grass() {
  const plant = new Plant()
  const random = randomStream()
  for (let i=0; i<14; i++) {
    const a = i*turn
    const base = radial(a).multiplyScalar(random()*.39)
    base.y = -.08
    const side = radial(a+1.57)
    const h = .2+random()*.3
    const tip = base.clone().addScaledVector(radial(a),.05+random()*.21)
    tip.y = h
    const k = plant.bends.length
    for (const sign of [-1,1]) {
      plant.vertex(base.clone().addScaledVector(side,.017*sign),up,new Color('#858765'),0,0,0,0)
    }
    plant.vertex(tip,up,new Color('#fffcc4'),0,0,1,h*.22)
    plant.indices.push(k,k+1,k+2)
  }
  return plant.finish()
}

// Preserve the old head's top contact and .29 m stem offset at unit scale.
export function wildflower(){
  const plant=new Plant(),top=.045*.850650808
  plant.limb(new Vector3(0,-.3,0),new Vector3(0,.028,0),.0024,.0016,4,new Color('#548a38'))
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,forward=radial(a),side=radial(a+Math.PI/2)
    const k=plant.bends.length
    for(const [reach,width,y] of [[.006,.004,.029],[.029,.009,.023],[.042,.007,.03],[.045,.002,.032]]){
      for(const sign of [-1,1]){
        const p=forward.clone().multiplyScalar(reach).addScaledVector(side,width*sign)
        p.y=y+.002*Math.sin(a*3)
        plant.vertex(p,up,new Color(reach<.01?'#f49a36':'#fffdf0'),0,0,0,0)
      }
    }
    for(let j=k;j<k+6;j+=2)plant.indices.push(j,j+1,j+2,j+2,j+1,j+3)
    const n=plant.bends.length
    plant.vertex(new Vector3(0,top,0),up,new Color('#ffb52c'),0,0,0,0)
    for(const t of [a+Math.PI/5,a]){
      const p=radial(t).multiplyScalar(.015)
      p.y=.029
      plant.vertex(p,up,new Color('#bd6414'),0,0,0,0)
    }
    plant.indices.push(n,n+1,n+2)
  }
  return plant.finish()
}
