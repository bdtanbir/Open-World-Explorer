// Authoring coordinates are centimetres, +Y up, +Z toward the viewer.
import { Vector3, Color, CatmullRomCurve3 } from 'three'
export const { sin,cos,abs,pow,sqrt,exp,PI,max,min } = Math
export const tau = 2*PI
export const vec = (x,y,z)=>new Vector3(x,y,z)
export const col = (c,shade=1)=>new Color(c).multiplyScalar(shade)
export const clamp = x=>max(0,min(1,x))
export const bell = (v,r)=>exp(-((v/r)**2))
export const signed = (n,p)=>Math.sign(n)*abs(n)**p
let seed=781
export function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }

export const parts = new Map()
let mirror=false
export function pair(fn) {
  fn()
  mirror=true
  fn()
  mirror=false
}

// Each patch has its own UV island. Smooth the seam of closed rings, but
// leave deliberate boundaries (eyelid margins, soles, stitching) sharp.
export function patch(mat,name,n,m,sample,closed=false,flip=false,cap=false) {
  if(!parts.has(mat)) parts.set(mat,{p:[],c:[],uv:[],f:[],seams:[],regions:[]})
  const batch=parts.get(mat)
  batch.regions.push({start:batch.p.length/3,name,side:mirror?-1:1})
  const {p,c,uv,f,seams}=batch
  const base=p.length/3
  function face(a,b,d) {
    if (flip!==mirror) f.push(a,d,b)
    else f.push(a,b,d)
  }
  for(let j=0;j<=m;j++) {
    for(let i=0;i<=n;i++){
      const [v,tint,u=i/n,w=j/m]=sample(i/n,j/m)
      p.push((mirror?-1:1)*v.x*.01,v.y*.01,v.z*.01)
      const color=col(tint)
      c.push(color.r,color.g,color.b)
      uv.push(u,w)
      const k=base+j*(n+1)+i
      if(i && j) {
        face(k-n-2,k-n-1,k)
        face(k-n-2,k,k-1)
      }
    }
    if(closed) seams.push([base+j*(n+1),base+j*(n+1)+n])
  }
  if(cap){
    for(const end of [0,1]){
      const a=base+end*m*(n+1)
      // Duplicate the cap border to isolate the hard normal.
      const start=p.length/3
      for(let i=0;i<n;i++){
        const k=a+i
        p.push(...p.slice(3*k,3*k+3))
        c.push(...c.slice(3*k,3*k+3))
        uv.push(.5+.49*sin(tau*i/n),.5+.49*cos(tau*i/n))
      }
      for(let i=1;i<n-1;i++){
        if(!end) face(start,start+i+1,start+i)
        else face(start,start+i,start+i+1)
      }
    }
  }
}

export function profile(rows,t){
  const x=clamp(t)*(rows.length-1),i=min(rows.length-2,Math.floor(x)),f=x-i
  return rows[i].map((b,k)=>{
    const a=rows[max(0,i-1)][k],c=rows[i+1][k],d=rows[min(i+2,rows.length-1)][k]
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
  })
}

// Cross sections [height, half width, half depth, forward offset, lateral offset].
export function loft(mat,name,color,rows,opt={}){
  const data=rows.map(([y,w,d,z=0,x=0])=>[y,w,d,z,x])
  const {n=24,m=(rows.length-1)*2,power=1,shape,repeat=1}=opt
  patch(mat,name,n,m,(u,v)=>{
    const [y,w,d,z,x]=profile(data,v)
    const angle=u*tau-PI
    // Concentrate rings around the facial midline for the nose and lips.
    const a=angle-(opt.frontBias??0)*sin(angle)
    const pt=vec(x+w*signed(sin(a),power),y,z+d*signed(cos(a),power))
    const shade=shape?.(pt,a,v) ?? 1
    return [pt,typeof color==='function'?color(pt,a,v,shade):col(color,shade),u*repeat,v]
  },true,false,true)
}

// Sweep an elliptical section along a hand-drawn centreline. [x,y,z,width,depth]
export function sweep(mat,name,color,rows,opt={}){
  const {n=7,m=(rows.length-1)*2,normal=[0,0,1],shape,power=1}=opt
  const curve=new CatmullRomCurve3(rows.map(r=>vec(...r)))
  const reference=vec(...normal).normalize()
  const radii=rows.map(r=>[r[3],r[4]??r[3]])
  let center,side,out,w,d,previous
  patch(mat,name,n,m,(u,v)=>{
    if(u===0){
      center=curve.getPoint(v)
      const tangent=curve.getTangent(v)
      side=tangent.clone().cross(previous??reference)
      if(side.lengthSq()<1e-6) side=tangent.clone().cross(vec(0,1,0))
      side.normalize()
      out=side.clone().cross(tangent).normalize()
      previous=out
      ;[w,d]=profile(radii,v)
    }
    const a=tau*u-PI
    const pt=center.clone().addScaledVector(side,w*signed(sin(a),power)).addScaledVector(out,d*signed(cos(a),power))
    const shade=shape?.(pt,a,v)??1
    return [pt,typeof color==='function'?color(pt,a,v,shade):col(color,shade)]
  },true,false,true)
}
export function cord(mat,name,color,points,r=.1,opt={}){
  sweep(mat,name,color,points.map(p=>[...p,r]),{n:5,...opt})
}
export function stud(mat,name,tint,x,y,z,w,h=w,d=w){
  loft(mat,name,tint,[[y-h,w*.25,d*.25,z,x],[y-h*.7,w*.78,d*.78,z,x],[y,w,d,z,x],[y+h*.7,w*.78,d*.78,z,x],[y+h,w*.25,d*.25,z,x]],{n:8,m:4})
}
