import { sin,cos,tau,vec,col,sweep,loft,random } from './mesh.mjs'
const chocolate='#49291f'
loft('hair','hairline',chocolate,[[149,6,4,-7],[152,9.7,6.4,-6.5],[158,11.9,8.9,-5.3],[163,12.98,13.8,-1.34],[168,12.72,13.61,-1.13],[173,10,11,-.9],[176,4,5,-1]],{n:36,m:14,shape(p,a,v){
  p.z-=Math.max(0,cos(a))*Math.max(0,.58-v)*11
  p.y+=.58*sin(6*a+3*v);return .84+.12*sin(13*a)
}})

function lock(points,ref,tint=chocolate){
  sweep('hair','locks',tint,points,{normal:ref,n:9,m:points.length===5?20:9,shape(_,a,v){
    return (.76+.35*sin(v*Math.PI))*(.92+.08*cos(4*a))
  }})
}
// Layered nape and temples sweep around the skull.
for(let layer=0;layer<3;layer++){
  for(let j=0;j<14;j++){
    const a=1.08+j*.317+layer*.085
    const point=(theta,r,y,w,d)=>[r*sin(theta),y,r*cos(theta)-1.55,w,d]
    const bottom=148+layer*5+Math.max(0,cos(a)+.62)*(9.1-layer*1.8)+random()*2.2
    const dir=Math.sin(a)*(.24+.21*random())+.12*sin(6*a+layer)
    const top=165.5+layer*4.1
    lock([point(a-dir,10,top,1.35,.91), point(a-dir*.39,13.08,top*.68+bottom*.32,2.92,1.68),
      point(a,13.54+layer*.5,top*.34+bottom*.66,2.26,1.36),
      point(a+dir,12.8+layer*1.12+sin(a*17)*1.18,bottom,.065,.06)],
      [sin(a),.12,cos(a)],col('#543124',.58+random()*.6))
  }
}
for(let j=0;j<15;j++){
  const a=tau*j/15
  if (cos(a)>.4)continue
  const y=174.7+random()*3.45
  lock([[0,171,-1,2,1],[sin(a)*6,175,-1+cos(a)*6,3.8,2.34],
    [sin(a)*10,y-2,cos(a)*10,2.5,1.32],[sin(a+.24)*14,y-5.2+random()*2.2,cos(a+.24)*14,.06,.05]],
    [0,1,0],col('#673921',.7+random()*.52))
}
const bangs=[
  [[-4,173,5],[-1,172,10],[1.1,168,13],[4.9,164,13],[6,162.25,12]],
  [[-4,174,5],[1,174,9],[6,171,11.5],[9,167,11.25],[11,163.2,9.2]],
  [[-4,173,5],[-6,171,10],[-8.6,167.4,11],[-10,164,9.5],[-11.5,160.2,7]],
  [[-2,174,6],[-3,170,11.4],[-3,167.7,13],[-1.5,164,13.4],[-1.3,160.9,12]],
  [[-5,174,5],[-9,172,7],[-12.4,169,7.8],[-14,165,6.4],[-16.7,164,5]],
  [[-2,174,5],[3,175,7.6],[8,173,9.2],[12,171,8.7],[16.3,172.4,6.5]],
  [[5,170,6],[9,169,8],[11.5,166.3,8],[12.2,162,6],[12.2,159.4,4.7]],
  [[-5,171,5],[-5,169,11],[-5.75,167,13.7],[-7.8,164.8,12.5],[-8.5,162.5,10.7]],
  [[-5,173,6],[-2,175,9],[2.9,173,12],[5.5,170,13.3],[8.1,168,13.1]],
  [[-5,172,6],[-1,172,11],[1,169,14],[2.3,166,14.9],[2.4,163.4,13.55]],
  [[-6,172,6],[-10,173,9],[-12,171,9.6],[-14,169.5,9],[-16.6,169.9,7.5]],
]
for(const [i,strand] of bangs.entries()){
  const widths=[1.45,3.5,3.14,1.62,.055]
  const size=i===7||i===9?.65:1
  lock(strand.map((p,j)=>[...p,widths[j]*size,widths[j]*size*.65]),[0,.35,1],col('#6b3924',.78+random()*.5))
}

// Fine flyaways follow the main sweep across the forehead and temples.
for(let i=0;i<12;i++){
  const a=i*.38
  const side=i%2?1:-1
  const x=side*(9+random()*3)
  sweep('hair','wisps',col('#73452f',.58+random()*.5),
    [[-3,172,5,1,.7],[x*.55,174+sin(a)*2,9,.77,.53],[x,169+sin(a*5)*2,10,.53,.33],
    [x*1.31+side,166+sin(a*7)*4,8.3,.045,.031]],{n:5,m:8})
}
for(let i=0;i<6;i++){
  sweep('hair','crown sweep',col('#653522',.78+random()*.55),
    [[-7,171,2,1.6,1.21],[-2,175+i*.31,5-i,2.5,1.42],[5,176+i*.28,6-i,1.62,1.04],
    [11+sin(i)*2,175.2+i*.47,5-i,.06,.04]],{normal:[0,1,0],n:7,m:14})
}

for(let i=0;i<10;i++){
  const side=i%2?1:-1
  const x=(4+i*.66)*side
  const y=170+1.7*cos(i*4)
  sweep('hair','tousled ends',col('#643621',.73+random()*.41),
    [[-.24*x,171,-3,1.78,1],[.75*x,174,-6,2.6,1.5],[1.24*x,172,-8,1.73,1.09],
      [x*1.48,y,-9-i*.27,.055,.05]],{normal:[0,1,-1],n:7,m:7})
}
