import { sin,cos,abs,PI,tau,vec,col,clamp,bell,loft,sweep,cord,stud,patch,pair,random,profile } from './mesh.mjs'

const skin='#e49a73',lip='#b95547',brown='#371f1b'
const sections=[
  [144,.85,1.4,6.1],[144.55,3.6,3.9,5.2],[146,6.35,6.7,3.75],
  [148.5,8.9,9.2,2.06],[152,10.65,11.36,.35],[155,11.72,12.27,-.43],
  [158.5,12.04,12.66,-.83],[161,12.04,13.02,-.8],
  [164,11.93,13.27,-.97],[167.5,11.21,12.34,-1.5],
  [171,9.2,10.07,-1.6],[173,5.7,6.3,-1.6],[174,.88,1.1,-1.5],
]
// Blend orbital sockets, zygomatic arches, nose, philtrum and jaw into one surface.
function sculpt(x,y){
  const a=abs(x)
  const g=(cx,cy,w,h)=>bell(a-cx,w)*bell(y-cy,h)
  return .74*g(6.4,155,4.15,3.24)-.96*g(5.06,158.63,3.85,2.03)
    +.71*g(4.25,161.7,4.3,1.14)+.28*g(0,161,1.9,2)
    +1.42*g(0,156.9,1.28,3.38)+2.03*g(0,153.97,1.52,1.31)
    +.9*g(1.42,153.48,.89,.66)-.27*g(.91,153,.54,.38)
    +.19*g(.48,152,.31,.84)+.48*g(0,150.5,3.95,1.78)
    -.34*g(3.15,150.25,.48,.46)-.3*g(0,149,2.2,.48)+.73*g(0,147,3.14,1.62)
}
export function front(x,y) {
  let lo=0,hi=1
  for(let i=0;i<15;i++) {
    const t=(lo+hi)/2
    if(profile(sections,t)[0]<y)lo=t
    else hi=t
  }
  const [,w,d,z]=profile(sections,(lo+hi)/2)
  const k=Math.sqrt(Math.max(0,1-(x/w)**2))
  return z+d*k+sculpt(x,y)*clamp(k*2)
}
loft('skin','head',(p,a)=>{
  const x=abs(p.x),y=p.y
  const g=(cx,cy,w,h)=>bell(x-cx,w)*bell(y-cy,h)*clamp(cos(a)*2)
  return col('#eda47a').lerp(col('#cd614b'),.46*g(6.8,155,3.55,2.1)+.45*g(0,154,2.4,1.46))
    .lerp(col('#883e36'),.56*g(5,159.65,4,1.71)+.46*g(0,153,2.1,.49)+.24*g(0,149,2.7,.62))
    .multiplyScalar(.78+.22*clamp(cos(a))-.3*g(0,165,14,2.9))
},sections,{frontBias:.57,n:90,m:72,shape(p,a){p.z+=sculpt(p.x,p.y)*clamp(cos(a)*2)}})
loft('skin','neck',skin,[[131,8,7,-1],[137,6,6,-1],[143,5.6,5.9,-.9],[149,6.3,7,0]],{shape:(_,a,v)=>.61+.2*sin(PI*v)+.1*cos(3*a)})

function eye(t,v){
  const x=1.84+6.46*t
  const arch=Math.pow(Math.max(.0001,sin(t*PI)),.84)
  const y=158.22+.52*t+arch*(-1.49+3.14*v)
  const z=front(x,y)+.16+arch*(.29+.97*sin(PI*v))
  return [x,y,z]
}
pair(()=>{
  patch('eyes','sclera',24,10,(u,v)=>[vec(...eye(u,v)),col('#fff5e4',.68+.31*sin(PI*u)-.32*v**5)])
  // Irises are clipped to the almond-shaped opening at the upper lid.
  patch('eyes','iris',26,14,(u,v)=>{
    const x=5.02+(u-.5)*3.36
    const t=(x-1.84)/6.46
    const low=eye(t,0)[1], high=eye(t,1)[1]
    const r=Math.sqrt(Math.max(.0001,1-((x-5.02)/1.681)**2))
    const y=Math.max(low,158.76-r*1.87)+v*(Math.min(high,158.76+r*1.87)-Math.max(low,158.76-r*1.87))
    const pos=vec(...eye(t,(y-low)/(high-low)))
    pos.z+=.048
    const radius=Math.hypot(x-5.02,y-158.76)/1.79
    const light=clamp((.98-radius)*8)*clamp((radius-.52)*13)*clamp((160.3-y)*.4)
    const angle=Math.atan2(y-158.61,x-5.02)
    return [pos,col('#180e10').lerp(col('#c87527'),light*(.77+.22*sin(angle*36)))]
  })
  for(const upper of [false,true]){
    const lid=[],rim=[]
    for(let i=0;i<=14;i++){
      const t=i/14
      const [x,y,z]=eye(t,+upper)
      const r=.03+sin(t*PI)**.57
      lid.push([x,y+(upper?.14:-.14)*r,z-.035,.27*r+.035,.24*r+.04])
      rim.push([x,y,z+.11,(upper?.135:.059)*r+.026])
    }
    sweep('skin',upper?'upper lid':'lower lid',upper?'#bb7054':skin,lid)
    sweep('hair',upper?'upper lash':'lower lash',upper?'#301b1c':'#744133',rim,{n:5})
  }
  const brow=[]
  for(let i=0;i<=10;i++){
    const t=i/10,x=1.22+t*8.26
    const y=161.48+.9*sin(t*2.23)-.82*t**6
    brow.push([x,y,front(x,y)+.18,.04+.39*(1-t)*clamp(t*10)+.3*sin(PI*t)**.5,.16+.13*sin(PI*t)])
  }
  sweep('hair','eyebrow',brown,brow,{power:.72,n:8})
  const nare=[]
  for(let i=0;i<=5;i++){
    const x=.64+i*.185,y=153.08+.18*sin(i*PI/5)
    nare.push([x,y,front(x,y)+.08,.04+.095*sin(i*PI/5)])
  }
  sweep('skin','nostril','#73372d',nare,{n:5})
  // Helix, concha, tragus and pierced lobe.
  loft('skin','ear','#c87553',[[153,.35,.32,.16,11.41],[153.8,1.36,.92,.13,11.75],
    [156.4,1.94,1.08,-.29,12.3],[159.4,1.71,.81,-.8,12.48],[160.1,.5,.34,-1,12.68]])
  cord('skin','ear rim',skin,[[11.55,154.1,1.16],[12.96,155.1,.95],[14.02,157.78,.26],[13.7,159.24,.18],[12.66,159.76,.2],[11.44,158.6,.7]],.39,{n:8,m:19})
  cord('skin','inner ear','#dd8c69',[[11.97,155.42,1.03],[12.78,157,.92],[12.41,158.35,.64]],.2)
  const hoop=[]
  for(let i=0;i<=14;i++){
    const a=5.74*i/14
    hoop.push([12.24+.48*sin(a),152.41+1.47*cos(a),.8+1.32*sin(a)])
  }
  cord('metal','earring','#eac07c',hoop,.154,{n:6,m:20,normal:[1,0,0]})
})
for (const s of [-1,1]) {
  for(const [dx,dy,r] of [[-.52,.67,.294],[.59,-.62,.105]]){
    const x=5.02*s+dx,y=158.61+dy,t=(abs(x)-1.84)/6.46
    const v=(y-eye(t,0)[1])/(eye(t,1)[1]-eye(t,0)[1])
    stud('shine','eye catchlight','#ffffff',x,y,eye(t,v)[2]+.11,r,r,r*.57)
  }
}
for (let i=0;i<88;i++){
  const x=(random()-.5)*17.3, y=154.25+random()*2.22+sin(x*11)*.37
  if(abs(x)<1.4)continue
  const radius=.027+random()**2*.069
  patch('skin','freckle',6,1,(u,v)=>{
    const r=radius*(.04+.96*v),xx=x+cos(u*tau)*r,yy=y+sin(u*tau)*r
    return [vec(xx,yy,front(xx,yy)+.039),col('#984b30').lerp(col('#e39569'),.44*v)]
  },true,true)
}
function mouth(x){return 150.24+.41*(x/3.1)**2+.035*cos(x*3.1)}
for(const upper of [true,false]){
  patch('skin','lips',30,6,(u,v)=>{
    const x=(u-.5)*6.45,k=.035+.965*sin(PI*u)**.7
    const t=upper?v:1-v
    const y=mouth(x)+t*k*(upper?.45+.16*bell(abs(x)-.8,.59):-.61)
    return [vec(x,y,front(x,y)+.048+k*(.17*(1-t)+.25*sin(PI*t))),col(upper?lip:'#df8066').lerp(col(skin),t**3)]
  })
}
sweep('skin','lip line','#692d28',Array.from({length:15},(_,i)=>{
  const x=(i-7)*.46,y=mouth(x)
  return [x,y,front(x,y)+.085+.18*sin(i*PI/14)**.7,.038+.038*sin(i*PI/14)]
}),{n:6})
