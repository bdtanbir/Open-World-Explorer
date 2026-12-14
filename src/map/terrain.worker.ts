import {resolution} from './fog'
import type {MapSource} from './source'
import {project} from './coordinates'

const size=1536
const {min,max,abs,sqrt,floor}=Math
const clamp=(n:number)=>min(1,max(0,n))
const blend=(a:number,b:number,t:number)=>a+(b-a)*t

// A two-pass distance field follows the actual shoreline, including inland water.
function coastDistance(height:Float32Array){
  const d=height.map(y=>y>=0?0:size)
  for(const step of [1,-1]){
    for(let i=step===1?size+1:d.length-size-2;i>size && i<d.length-size-1;i+=step){
      if(i%size!==0 && i%size!==size-1 && d[i])d[i]=min(d[i],d[i-step]+1,d[i-step*size]+1,
        d[i-step*size-1]+1.414,d[i-step*size+1]+1.414)
    }
  }
  return d
}

function illustrate({positions,biome,extent,solids}:MapSource){
  const canvas=new OffscreenCanvas(size,size)
  const ctx=canvas.getContext('2d')!
  const image=ctx.createImageData(size,size)
  const pixels=image.data
  const heights=new Float32Array(size*size)
  const stride=sqrt(positions.length/3)
  const scale=size/(extent*2)
  const step=(stride-1)/size
  let seed=37
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const grain=Float32Array.from({length:256*256},()=>random()-.5)
  function wash(x:number,y:number){
    const i=floor(x),j=floor(y),a=x-i,b=y-j
    const left=i&255,right=(i+1)&255,top=(j&255)*256,bottom=((j+1)&255)*256
    return blend(blend(grain[top+left],grain[top+right],a),blend(grain[bottom+left],grain[bottom+right],a),b)
  }

  // Match the diagonal of each pair of Rapier/render triangles, sampling pixel centers.
  for(let row=0;row<size;row++){
    const v=(row+.5)*step,z=floor(v),dz=v-z
    for(let col=0;col<size;col++){
      const u=(col+.5)*step,x=floor(u),dx=u-x
      const k=z*stride+x,i=row*size+col
      const lower=dx+dz>1
      const a=lower?k+stride+1:k,b=k+1,c=k+stride
      const w=lower?1-dz:dx,h=lower?1-dx:dz
      heights[i]=positions[a*3+1]*(1-w-h)+positions[b*3+1]*w+positions[c*3+1]*h
      // Temporarily pack the surface masks into the output buffer.
      for(let j=1;j<=3;j++)pixels[i*4+j]=255*(biome[4*a+j]*(1-w-h)+biome[4*b+j]*w+biome[4*c+j]*h)
    }
  }
  const distance=coastDistance(heights)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,p=i*4,e=heights[i]
    const fleck=random()-.5,fine=wash(x/4,y/4),cloud=wash(x/21,y/21)
    const texture=fleck*23+fine*13+cloud*17
    let r:number,g:number,b:number,light=0,alpha=1
    if(e<0){
      const d=distance[i]/scale
      const ripple=d+cloud*.65+fine*.27
      const foam=max(0,1-abs(ripple-.55)*1.1, .68-abs(ripple-2.1)*1.1,
        .42-abs(ripple-4.7),.32-abs(ripple-9.3),.24-abs(ripple-16.5)*.8)
      const sea=Math.exp(-d/14),shoal=Math.exp(-d/3)
      r=24+52*sea+81*shoal
      g=64+97*sea+33*shoal
      b=76+91*sea+8*shoal
      light=foam*124+texture*.55+wash(x/17,y/1.8)*sea*26
      alpha=clamp(min(x,y,size-1-x,size-1-y)/75)
    }else{
      const dx=(heights[i+3]-heights[i-3])*scale/6
      const dz=(heights[i+size*3]-heights[i-size*3])*scale/6
      const slope=sqrt(dx*dx+dz*dz)
      const forest=clamp(pixels[p+1]/270+pixels[p+3]/365+cloud*.28)
      const path=pixels[p+2]/255
      const sand=clamp(1.75-e+cloud*.65+fine*.26)
      const stone=clamp(max((e-23)/16,(slope-.38)*2)+cloud*.55+fine*.22)
      const snow=clamp((e-46)/14+cloud*.85+fine*.35)
      r=blend(blend(blend(181-110*forest,167,stone),246,snow),238,sand)
      g=blend(blend(blend(182-69*forest,147,stone),239,snow),215,sand)
      b=blend(blend(blend(108-39*forest,123,stone),214,snow),159,sand)
      const shade=(dx+dz*.82-.35*slope)/sqrt(.35+slope*slope)
      const contour=abs(e/5-Math.round(e/5))
      light=texture+shade*64-24*clamp(1-contour/(.018+.05*slope))
      light-=clamp(1-e*16)*100
      if(path>.14){
        const t=.84*clamp((path-.14)*1.8)
        r=blend(r,245,t);g=blend(g,211,t);b=blend(b,146,t)
        light-=22*clamp(1-abs(path-.28)*7)
      }
    }
    pixels[p]=r+light;pixels[p+1]=g+light;pixels[p+2]=b+light;pixels[p+3]=255*alpha
  }
  ctx.putImageData(image,0,0)

  // Ink and wash symbols at real scenery positions, painted back to front.
  for(const solid of solids.sort((a,b)=>a.z-b.z)){
    const {u,v}=project(solid.x,solid.z,extent)
    const x=u*size,y=v*size
    const s=solid.tree?solid.radius*scale*5:solid.radius*scale
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(s,s)
    ctx.fillStyle='#39352165'
    ctx.beginPath();ctx.ellipse(.42,.3,1.1,.56,.3,0,7);ctx.fill()
    const pine=solid.kind==='pine'||solid.kind==='fir'
    const tint=random()*24
    ctx.strokeStyle=solid.tree?'#263e2bdd':'#514637a8'
    ctx.lineWidth=.16
    ctx.fillStyle=solid.tree?'#355636':'#9e896a'
    ctx.beginPath()
    if(pine){
      ctx.moveTo(0,-2.55)
      for(const side of [1,-1]){
        if(side<0)ctx.moveTo(0,-2.55)
        ctx.lineTo(side*.64,-1.25);ctx.lineTo(side*.35,-1.33)
        ctx.lineTo(side*.91,-.49);ctx.lineTo(side*.53,-.57)
        ctx.lineTo(side*1.05,.17);ctx.lineTo(0,.29)
      }
    }else{
      for(let j=0;j<15;j++){
        const angle=j*2*Math.PI/15,r=.83+random()*.39
        ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r-.45)
      }
    }
    ctx.closePath();ctx.fill();ctx.stroke();ctx.clip()
    ctx.fillStyle=solid.tree?'rgb('+ (99+tint)+' '+(131+tint)+' 64)':'#e1cd9e'
    if(solid.tree){
      ctx.beginPath();ctx.ellipse(-.41,pine?-1.52:-.97,.8,1.16,.45,0,7);ctx.fill()
      ctx.fillStyle='#d4cd7966'
      ctx.beginPath();ctx.ellipse(-.47,pine?-1.7:-.97,.24,.56,.48,0,7);ctx.fill()
    }else{
      ctx.beginPath();ctx.moveTo(-1.2,-1.6);ctx.lineTo(.75,-1.5)
      ctx.lineTo(.12,-.53);ctx.lineTo(-1.1,.14);ctx.fill()
      ctx.fillStyle='#55463580'
      ctx.beginPath();ctx.moveTo(.12,-.53);ctx.lineTo(1.3,-.85);ctx.lineTo(.55,.83);ctx.fill()
    }
    ctx.restore()
  }
  // A second wash uses the chart grain but contains no terrain information.
  const mist=new ImageData(resolution,resolution)
  for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
    const p=(y*resolution+x)*4
    const warp=wash(x/47,y/37)*24
    const cloud=wash((x+warp)/64,y/48)*62+wash(x/18,(y+warp)/14)*33+
      wash(x/6,y/5)*19+(random()-.5)*12
    const fade=clamp(min(x,y,resolution-1-x,resolution-1-y)/54)
    mist.data[p]=24+(25+cloud)*fade
    mist.data[p+1]=64+(16+cloud)*fade
    mist.data[p+2]=76+(15+cloud*.88)*fade
  }
  return {bitmap:canvas.transferToImageBitmap(),mist}
}

self.onmessage=({data}:MessageEvent<MapSource>)=>{
  const {bitmap,mist}=illustrate(data)
  self.postMessage({bitmap,mist},{transfer:[bitmap,mist.data.buffer]})
}
