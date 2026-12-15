import { IcosahedronGeometry } from 'three'
import { tau, type Point, type Workshop } from './workshop'

const {sin,cos,PI}=Math
const oak='#9c5732', rope='#d49e64', iron='#364541', gold='#ecb459'
const canvas='#e79b4f', trim='#357170'

export function camp(b:Workshop){
  // Suspended canvas with scalloped lower hems, a sagging ridge and sewn stripes.
  const roof=(s:number,u:number,t:number):Point=>[
    -1+s*(.048+2.13*u-.19*sin(u*PI)),
    2.83-2.6*u-.14*sin(PI*t)-.17*sin(PI*u)+.035*cos(15*t)*u,
    -3.5+4.55*t,
  ]
  for(const s of [-1,1]){
    b.sheet(16,32,(u,t)=>roof(s,u,t),canvas,'cloth',true)
    for(const t of [.03,.119,.93,.97]){
      b.sheet(18,2,(u,w)=>{
        const [x,y,z]=roof(s,u,t+.021*w)
        return [x+s*.014,y+.014,z]
      },trim,'cloth')
    }
    for(let j=0;j<=4;j++){
      const t=j/4,[x,y,z]=roof(s,1,t)
      b.line(Array.from({length:10},(_,i)=>roof(s,i/9,t)),.028,rope,'wood')
      const px=x+s*.55
      const py=b.ground(px,z)
      b.rod([x,y,z],[px,py+.06,z],.018,rope)
      b.rod([px,py-.07,z],[px+s*.09,py+.29,z],.043,oak)
    }
    b.rod([-1+s*2.2,-.24,1.04],[-1-s*.23,3.18,1.04],.075,oak,'wood',.052,true)
    b.sheet(10,10,(u,t)=>[-1+s*2.11*u,2.8-(2.8*u+2.8*t*(1-u)),-3.46],trim,'cloth',true)
    b.sheet(12,12,(u,t)=>{
      const [x,y,z]=roof(s,u,1)
      return [x-s*t*(.64*u+.3*sin(PI*u)),y-.35*t*u,z+.11*sin(PI*t)]
    },'#c27437','cloth')
  }
  b.rod([-1,2.78,-3.85],[-1,2.78,1.42],.091,oak)
  b.rod([-1,-.22,-3.46],[-1,2.86,-3.46],.071,oak)
  for(let i=0;i<7;i++)b.ring([-1,2.765,1.01+i*.04],.127,.027,rope)
  b.block([-.98,.18,-.78],[1.33,.11,2.56],trim,'cloth',.055,[0,-.09,0],false)
  b.rod([-1.7,.37,-1.69],[-.29,.37,-1.69],.234,'#b06637','cloth')
  for(const x of [-1.47,-.5])b.ring([x,.37,-1.69],.232,.035,'#623d27',[0,PI/2,0])
  const first=b.structure.length
  const cx=1.25,cz=2.64,gy=b.ground(cx,cz)
  for(let i=0;i<15;i++){
    const a=tau*i/15
    const x=cx+.78*sin(a),z=cz+.78*cos(a)
    const rock=new IcosahedronGeometry(.215+b.random()*.085,0).scale(.94,.73,1)
    b.add(rock,'stone',i%3?'#8a7363':'#595456',[x,b.ground(x,z)+.078,z],[a,a,0])
  }
  // Adjacent faceted stones deflect the capsule in opposing directions.
  // Give the hearth a continuous low rim, with a flat face on each axis.
  // Keep it in the same interactive mesh as the tripod and kettle.
  const rim=Array.from({length:16},(_,i):Point=>{
    const angle=tau*(i+.5)/16
    const x=cx+sin(angle),z=cz+cos(angle)
    return [x,b.ground(x,z)+.35,z]
  })
  for(const [i,a] of rim.entries()){
    const next=rim[(i+1)%rim.length]
    const foot:Point=[a[0],a[1]-.5,a[2]]
    const end:Point=[next[0],next[1]-.5,next[2]]
    b.structure.push(...foot,...end,...a, ...a,...end,...next, cx,gy+.35,cz,...a,...next)
  }
  for(let i=0;i<9;i++){
    const a=tau*i/9
    b.rod([cx+.54*sin(a),gy+.08,cz+.54*cos(a)],[cx,gy+.31,cz],.083,'#392c26')
  }
  for(let i=0;i<3;i++){
    const a=tau*i/3+PI
    b.rod([cx+sin(a),gy-.22,cz+cos(a)],[cx-.14*sin(a),gy+1.96,cz-.14*cos(a)],.051,oak,'wood',.036,true)
  }
  for(let i=0;i<5;i++)b.ring([cx,gy+1.65+i*.04,cz],.098,.024,rope,[PI/2,0,0])
  b.rod([cx,gy+1.69,cz],[cx,gy+1.03,cz],.012,iron,'metal')
  b.ring([cx,gy+.81,cz],.24,.017,iron)
  b.rod([cx,gy+.44,cz],[cx,gy+.76,cz],.185,'#242d32','metal',.27,true,24)
  b.rod([cx,gy+.76,cz],[cx,gy+.82,cz],.277,'#805237','metal',.09,false,24)
  b.focus(first,[cx,gy+.81,cz+.26])
  for(let i=0;i<6;i++){
    const x=2.75+(i%3)*.3,y=b.ground(x,-2)+.121+Math.floor(i/3)*.342
    b.rod([x,y,-2],[x,y+.055,.43],.18,'#774126','wood',.16,true)
    b.rod([x,y+.055,.42],[x,y+.055,.45],.124,'#e0b076')
  }
}

export function spire(b:Workshop){
  // The open southern edge meets the summit path at walking height.
  const r=3.51
  b.rod([0,-.64,0],[0,.125,0],5.16,'#b3a595','stone',r,true,48)
  for(let i=0;i<32;i++){
    const a=tau*i/32
    b.block([3.39*sin(a),.115,3.39*cos(a)],[.65,.126,.55],'#ecce97','stone',.023,[0,a,0],false)
  }
  for(const rad of [1.28,1.38,2.78,3.08])b.ring([0,.14,0],rad,.019,gold,[PI/2,0,0])
  for(let i=0;i<16;i++){
    const a=i*tau/16
    b.rod([1.37*sin(a),.14,1.37*cos(a)],[(i%2?2.05:2.76)*sin(a),.14,(i%2?2.05:2.76)*cos(a)],.092,gold,'metal',.004)
  }
  const arc=(t:number,y:number):Point=>[r*sin(4.49*(t-.5)),y,-r*cos(4.49*(t-.5))]
  for(let i=0;i<=56;i++){
    const t=i/56
    b.rod(arc(t,.14),arc(t,1.36),i%7?.019:.074,iron,'metal',i%7?.019:.059,i%7===0)
    if(i%7===0){
      for(const y of [.28,1.13,1.34])b.rod(arc(t,y),arc(t,y+.072),.104,gold,'metal')
      b.add(new IcosahedronGeometry(.13,1),'metal',gold,arc(t,1.52))
    }else{
      b.add(new IcosahedronGeometry(.065),'metal',gold,arc(t,.83))
    }
  }
  for(const y of [.41,1.14,1.36])b.line(Array.from({length:18},(_,i)=>arc(i/17,y)),.04,y===1.36?gold:iron,'metal',y===1.14)
  const start=b.structure.length
  for(const [y,top,width,end] of [[.122,.33,.84,.75],[.33,.47,.66,.54],[.47,1.08,.42,.31],[1.08,1.24,.41,.52]])
    b.rod([0,y,0],[0,top,0],width,'#dfc58d','stone',end,true,16)
  for(const [y,width] of [[.33,.71],[.47,.51],[1.11,.45],[1.26,.51]])
    b.ring([0,y,0],width,.044,gold,[PI/2,0,0])
  b.rod([0,1.2,0],[0,2.99,0],.048,iron,'metal',.029,true)
  b.focus(start,[0,1.18,.5])
  for(const angle of [0,PI/3,2*PI/3])b.ring([0,2.12,0],.81,.033,gold,[.24,angle,0],'metal',true)
  b.ring([0,2.12,0],.86,.054,iron,[1.11,0,.28],'metal',true)
  b.ring([0,2.12,0],.92,.023,gold,[PI/2,0,0],'metal',true)
  b.add(new IcosahedronGeometry(.31,2),'metal',gold,[0,2.12,0])
  for(let i=0;i<24;i++)b.add(new IcosahedronGeometry(i%3?.036:.07,1),'metal',gold,[.919*sin(tau*i/24),2.12,.919*cos(tau*i/24)])
}

export function wreck(b:Workshop){
  // Curved, clinker-built hull. The storm has torn the starboard gunwale away.
  const hull=(s:number,t:number,h:number):Point=>[
    6*t,.11+2.3*h+.87*t*t+.19*s*h, s*(.56+1.58*Math.sqrt(h+.012))*(1-.93*t*t),
  ]
  for(const s of [-1,1]){
    const start=b.structure.length
    for(let j=0;j<10;j++){
      const a=j/10,lo=s===1 && j>4?-.36+.055*j:-1
      const planks=s===1 && j>4?[[-1,lo-.077*b.random()],[.58+.24*b.random(),1]]:[[-1,1]]
      for(const [from,to] of planks){
        b.sheet(24,3,(u,t)=>{
          const p=hull(s,from+(to-from)*u,a+t*.101)
          p[2]+=s*.043*(1-t)
          return p
        },j===3||j===8?'#367984':j%2?'#ae7049':'#965a3a','wood',true)
      }
    }
    if(s===1)b.focus(start,[-2,1.19,1.66])
    else b.focus(start,[-2,1.25,-1.68])
    for(let i=-6;i<=6;i++){
      const t=i/6
      const h=s===1&&i>=0&&i<=3?.51+b.random()*.24:1.02+b.random()*.1
      const points=Array.from({length:8},(_,k)=>hull(s,t,h*k/7))
      b.line(points,.112,'#583523','wood',true)
      for(let k=2;k<=6;k+=2){
        const [x,y,z]=points[k]
        b.add(new IcosahedronGeometry(.041,0),'metal',gold,[x,y,z+s*.112])
      }
    }
    for(let i=0;i<3;i++){
      const x=-3.63+i*1.06,t=x/6
      const [,y,z]=hull(s,t,.71)
      b.rod([x,y,z],[x,y,z+s*.125],.176,'#231f19','metal')
      b.ring([x,y,z+s*.135],.196,.037,gold,[0,s*.36,0])
    }
  }
  // The old painted seabird is inlaid on both flanks.
  for(const s of [-1,1])for(const wing of [-1,1])for(let j=0;j<3;j++){
    const curve=Array.from({length:8},(_,i):Point=>{
      const u=i/7
      const x=-2.52+wing*u*(.4-.052*j)
      const [px,y,z]=hull(s,x/6,.487+.046*sin(PI*u)-.026*j)
      return [px,y,z+s*.066]
    })
    b.line(curve,.024,'#efc183')
  }
  // Keel timbers tie the upturned ends back into the buried lower hull.
  for(const s of [-1,1]){
    b.sheet(48,4,(u,t)=>{
      const [x,y,z]=hull(s,u*2-1,0)
      return [x,y+.023-t*(y+.58),z*(1-.8*t)]
    },'#734129','wood',true)
  }
  b.block([0,-.23,0],[11.72,.74,1.26],'#5e3725','wood',.11)
  b.rod([-1,-.2,0],[.69,7.24,-.12],.202,oak,'wood',.097,true)
  b.rod([-2.82,6.84,0],[3.48,5.56,0],.094,oak,'wood',.084,true)
  b.sheet(46,14,(u,t)=>[-2.64+5.8*u+.44*t,6.78-1.17*u-t*(2.41+.44*sin(u*16)+.3*cos(u*31)+.24*sin(u*61)),.12+.74*sin(PI*t)*sin(PI*u)+.14*t*cos(u*28)],'#ede0b3','cloth')
  for(const x of [-5.7,5.7])b.line([[x,3,0],[x*.6,4.14,-.17],[.56,6.9,-.15]],.029,rope,'wood')
  for(let i=0;i<7;i++)b.ring([.41+i*.008,6.05+i*.047,0],.171,.026,rope,[PI/2,0,.2])
  for(const x of [-5.97,5.97])b.rod([x,-.56,0],[x*1.05,3.9,0],.23,oak,'wood',.16,true)
}
