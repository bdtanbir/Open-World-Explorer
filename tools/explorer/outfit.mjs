import { sin,cos,abs,tau,PI,bell,clamp,signed,col,sweep,loft,pair,stud,cord,patch,vec,profile } from './mesh.mjs'

const linen='#f4deb4', trim='#b89361', bark='#63351f', hide='#97542d', dark='#482922'
const bronze='#dfa85b', gold='#ffcf7c', seam='#deb379',blue='#245468', edge='#509399'
const weave='cloth', leather='leather', metal='metal'
const stitch=(pts,r=.073,color=seam)=>cord(weave,'saddle stitch',color,pts,r,{n:4,m:pts.length-1})
function band(name,color,y,w,d,z,x,h=2,mat=leather,options={}){
  loft(mat,name,color,[[y-h*.5,w*.96,d*.96,z,x],[y-h*.38,w,d,z,x],[y+h*.38,w,d,z,x],[y+h*.5,w*.96,d*.96,z,x]],
    {n:16,m:4,...options})
}
function frame(x,y,z,w,h,r=.36){
  const line=[]
  for(const [u,v,angle] of [[1,1,0],[-1,1,PI*.5],[-1,-1,PI],[1,-1,PI*1.5]]){
    for(let j=0;j<=2;j++)line.push([x+u*(w*.5-r*2)+r*2*cos(angle+j*PI/4),y+v*(h*.5-r*2)+r*2*sin(angle+j*PI/4),z])
  }
  cord(metal,'cast buckle',bronze,[...line,line[0]],r,{n:5,m:17})
  cord(metal,'buckle pin',gold,[[x,y,z+.07],[x+w*.56,y,z+.14]],r*.64)
}
function strap(points,width,tint=hide){
  sweep(leather,'bridle strap',tint,points.map(p=>[...p,width/2,.41]),{power:.42,n:10,m:points.length*2})
}

const tunic=[
 [88.5,19.92,13.29,-.32],[95,18.66,12.62,-.25],[101,16.2,10.42,.02],[105,15.9,10.1,.2],
 [108,17.2,11.33,.23],[111,16.65,10.92,.13],[117,17.45,11.65,0],[124,19.05,12.01,.5],
 [130,20.04,11.22,.36],[133.5,19.31,9.71,.04],[136.2,14.2,8.01,0],[138,7.64,6.61,0]]
loft(weave,'linen tunic',linen,tunic,{n:36,m:23,repeat:4,shape(p,a,t){
 const fold=(.58*sin(11*a+4*t)+.41*sin(17*a-10*t)+.23*cos(23*a+6*t))*(.24+.86*bell(t-.32,.18)+.66*bell(t,.17))
 p.z+=fold*cos(a);p.x+=fold*sin(a)
 p.y+=(1.4*sin(2*a+.8)+3*bell(a,.23))*(1-t)**3+.47*sin(5*a+2*t)
 return .92+.08*fold-.28*bell(t-.26,.073)-.25*bell(t-.88,.13)
}})
strap([[0,92,13.31],[0,95,12.87],[0,98,12.48],[0,102,11.04],[0,108,12.04],[0,116,12.3],[0,124,12.91],[0,132,10.85]],1.75,'#d7ae77')
for(const [y,z] of [[95,13.46],[110,12.33],[116,12.8],[122,13.24],[128,12.37]]) stud(metal,'shirt buttons',bronze,0,y,z,.42,.42,.23)

// Fitted trousers and boots. Fabric bunches across the knee and above the gaiter.
loft(weave,'trouser seat','#875c42',[[84,4,4,-.7],[87,12,7,-.45],[94,16,9.64,-.47],[101,14,9.3,0]],{n:28})
pair(()=>{
  const x=10.65
  const pants=[
    [29,5.6,6,0,x],[33,6.7,7,.1,x],[35,7.37,7.47,.24,x],[36.5,6.4,6.75,.32,x],
    [39,7.05,7.22,.75,x],[42,6.22,6.64,.92,10.52],[46.5,6.66,7.6,1.85,10.36],
    [50,6.02,7.1,1.73,10.15],[52,6.88,7.63,1.76,10],[55,6.5,7.46,1.3,9.8],
    [62,7.1,8.31,.77,9.54],[71,8,9.14,.21,9.11],[78,8.45,9.93,0,8.62],
    [86,8.76,10.43,-.28,8.45],[94,8.24,9.1,-.5,8.1],[98,7,8,0,7.6]]
  loft(weave,'field trousers','#906042',pants,{n:24,m:46,repeat:3,shape(p,a,t){
    const w=.18+.56*bell(p.y-37,5)+.54*bell(p.y-50,5)+.25*bell(p.y-78,9)
    const d=w*(.68*sin(6*a+p.y*.78)+.42*cos(9*a-p.y*.37))
    p.z+=d*cos(a);p.x+=d*sin(a)
    p.y+=.98*sin(2*a+9*t)+.6*sin(a-t*12)
    return .87+d*.17-.3*bell(p.y-92,6)-.2*bell(p.y-33,2)-.15*bell(p.y-51,1.1)
  }})
  stitch([[16.89,36,1],[16.9,46,1.4],[16.9,54,1.7],[16.83,64,.7],[17.21,73,0],[17.46,81,-.4],[17.68,89,-1]],.102,'#b68351')
  loft(leather,'boot upper','#7a4329',[[3,6.57,13.66,4,x],[5.7,6.38,13.4,4.1,x],[7.92,6.11,11.62,2.74,x],
    [10.4,5.63,8.62,.15,x],[14.8,5.43,6.54,-.81,x],[17,5.69,6.73,-.83,x],[21,5.52,6.28,-.64,x],
    [25,6.12,6.61,-.53,x],[31,6.77,7.12,-.36,x],[33,6.78,7.17,-.25,x]],
    {power:.76,n:24,repeat:2,shape(p,a,t){
      p.x+=.084*(p.z+1)
      p.z+=.32*cos(a)*sin(4*a+p.y)*bell(p.y-16,6)
      return .83+.11*sin(4*a+t*4)-.23*bell(p.y-30,1.3)
    }})
  const shoe=(p)=>{p.x+=.084*(p.z+1);return 1}
  band('outsole','#291f1b',1.87,6.94,13.97,4,x,3.7,leather,{power:.71,shape:shoe,n:28})
  band('welt','#a46236',3.71,6.94,13.96,4,x,.86,leather,{power:.71,shape:shoe,n:28})
  loft(leather,'toe cap',dark,[[4,6.39,6.2,11.58,x],[6,6.36,6.1,11.41,x],[7.85,5.75,4.61,10.28,x],[8.88,4.3,2.11,8.61,x]],{power:.76,shape:shoe})
  band('boot collar',dark,31.4,7.45,7.96,-.2,x,4.45)
  band('cuff piping',hide,33.27,7.42,7.93,-.2,x,.68)
  for(const [y,z] of [[28.8,7.21],[16,6.49]]){
    band('boot belt',hide,y,7.08-(y<20?.44:0),z+.25,-.45,x,2.24)
    frame(x+3.05,y,z-.56,2.46,2,.21)
  }
  for(let i=0;i<5;i++){
    const y=17.8+i*1.94,z=6.16+.058*i
    for(const sign of [-1,1]){
      stud(metal,'eyelet',bronze,x+sign*2.12+.42,y,z-.38,.29,.29,.14)
      cord(leather,'boot laces','#cca36c',[[x+sign*2.12+.42,y,z-.3],[x+.48,y+.93,z+.42],[x-sign*2.12+.42,y+1.85,z-.19]],.135,{n:4,m:3})
    }
  }
  // A curved topstitch follows the reinforced knee panel.
  for(const [y,z,w] of [[57.6,8.93,5.6],[42.4,7.84,5.04]]){
    stitch(Array.from({length:12},(_,i)=>{
      const t=i/11*2-1
      return [10.1+w*t,y+1.3*t*t,z-2.43*t*t]
    }),.079,'#aa7651')
  }
  // Cargo pocket with a raised flap and seam on the outer thigh.
  loft(weave,'cargo pouch','#755039',[[65,1.45,4.72,1.63,16.4],[67,2.35,6.17,1.53,16.62],[76,2.18,6.06,1.38,16.85],[78,1.86,5.66,1.53,16.72]],{n:16,power:.53})
  loft(weave,'cargo flap','#a57249',[[73,1.18,4.12,1.39,18.22],[74.46,1.42,6.42,1.47,18.02],[78,1.35,6.3,1.46,18.12],[78.8,.89,5.81,1.5,17.84]],{n:14,power:.56})
  stud(metal,'cargo snap',bronze,19.63,75.04,1.57,.25,.43,.43)
  stitch([[18.58,67,-3.3],[18.68,66.51,1.34],[18.58,67,6.2]],.079)
  // Rolled sleeves, forearms, layered gauntlets and relaxed hands.
  loft(weave,'sleeve',linen,[[106,5.36,5.82,-1,23.4],[109,5.44,5.77,-.86,23.54],
    [111,5.68,5.65,-.91,23.31],[114,5.9,6.05,-.72,23.05],[118,6.23,6.52,-.52,22.36],
    [124,6.67,7.19,-.23,21.21],[130,6.44,7.12,.05,19.7],[133.42,5.33,6,.15,18.19],[135.2,2.81,3.8,.14,17.31]],
    {n:22,m:26,repeat:2,shape(p,a,t){
      const fold=(.31*cos(7*a+7*t)+.38*sin(4*a-11*t))*(1-t*.63)
      p.x+=sin(a)*fold;p.z+=cos(a)*fold;p.y+=.77*cos(2*a+8*t)
      return .92+.19*fold-.24*bell(t-.18,.19)
    }})
  for(let i=0;i<3;i++)band('rolled cuff',i===1?'#dac299':linen,106.8+i*1.87,6.26+i*.31,6.28+i*.3,-.85,23.62-i*.19,2.68,weave,{shape(p,a){p.y+=sin(a+i*1.9)*.7;return .94-.08*cos(a)}})
  loft('skin','forearm','#dfa17b',[[84,3.58,3.44,4,26.71],[94,4.51,4.31,1.8,25.85],[101,4.99,5.09,.25,24.53],[108,4.63,4.82,-.73,23.54]],{n:16,m:14})
  loft(leather,'bracer',bark,[[83.74,4.24,4.17,4,26.86],[87,4.46,4.46,3.57,26.65],[96.56,5.27,5.48,1.12,25.48],[98.2,5.35,5.44,.8,25.24]],{n:18})
  for(const [y,w,z,c] of [[85.2,4.8,3.93,26.83],[95.7,5.64,1.3,25.6]]){
    band('bracer trim',hide,y,w,w,z,c,1.95)
    stud(metal,'rivet',bronze,c+.74,y,z+w,.39,.39,.24)
  }
  loft('skin','palm','#e6a17b',[[75.68,2.04,3.96,5.78,26.4],[78.76,2.57,4.58,5.56,26.6],[81,2.95,4.25,4.93,26.87],[85,3.12,3.42,3.85,26.72]],{n:16,m:7})
  loft(leather,'glove','#583326',[[75.74,2.74,4.86,5.66,26.46],[79.4,3.01,5,5.55,26.74],[83,3.63,4.02,4.33,26.8],[85.23,3.84,3.97,4,26.78]],{n:16,m:6})
  for(let i=0;i<4;i++){
    const z=8.74-i*2.03,len=[6.41,7.16,6.6,5.16][i],x=26.57-i*.02
    const hand=[[x,77.8,z,1.07],[x+.05,75,z,1.03],[x-.73,76-len*.62,z+.17,.94],[x-2.11,76-len+.37,z+.15,.78],[x-2.52,76-len,z,.35]]
    sweep('skin','finger'+i,'#e7a77e',hand,{n:8,m:9})
    sweep(leather,'fingerless glove'+i,dark,[[x,78.26,z,1.22],[x,76.42,z,1.21],[x-.04,74.76,z,1.175]],{n:8,m:4})
  }
  band('glove binding',hide,76.43,2.92,5.03,5.61,26.54,.88,leather,{power:.71})
  sweep('skin','thumb','#e6a17b',[[25.6,81,8.31,1.29],[24.08,79.1,10.03,1.39],[23.15,76.64,10.67,1.19],[22.61,75.11,10.54,.68]],{n:9})
  sweep(leather,'thumb guard',dark,[[26,81,8,1.9],[24.68,79.75,9.68,1.65],[23.87,78.31,10.47,1.54]],{n:9})
})

// Belt, keeper loops and a pair of gusseted travel pouches.
band('waist belt',bark,102,17.87,12.48,.24,0,6.78)
for(const y of [99.27,104.72])band('belt welt',hide,y,17.94,12.55,.24,0,.48)
frame(0,102,13.28,8.47,6.28,.58)
pair(()=>{
  band('belt keeper',hide,102,1.23,.87,12.01,6.2,7.04,leather,{power:.44,n:12})
  stud(metal,'keeper stud',gold,6.21,103.3,12.85,.36,.36,.25)
  loft(leather,'gusset pocket',hide,[[90,3.8,2.37,8.65,14.7],[91,4.94,3.25,8.72,14.68],[95,5.07,3.81,8.73,14.53],[101.55,4.8,3.55,8.35,14.37],[103,4.2,2.99,8.36,14.36]],{n:18,power:.54,shape(p){p.z-=(p.x-14.4)*.49;return .83+.12*cos(p.y)}})
  loft(leather,'pouch flap','#aa6135',[[95.8,3.34,.63,12.64,14.5],[97.26,5.1,.72,12.61,14.5],[102.4,5.11,1.32,11.74,14.46],[103.5,4.63,2.1,10.18,14.46]],{n:18,power:.62,shape(p){p.z-=(p.x-14.45)*.49;return 1}})
  strap([[14.5,94.1,12.52],[14.5,97.3,13.52],[14.5,101,13.34],[14.5,103.45,12.04]],1.94,bark)
  stud(metal,'snap',bronze,14.5,96.75,13.97,.69,.69,.27)
  stitch([[10.2,97.4,15.25],[11.52,96.5,14.62],[14.54,96.42,13.32],[17.92,96.51,11.56],[18.74,97.4,10.98]],.088)
  strap([[15,104,-5],[16.5,115,-7.16],[15.85,129,-7.8],[14.5,135,-4],[14.03,136.6,1.45],[14,133,6.66],[14.57,126,8.66],[15.39,118,7.44],[16.02,109,4.39],[15.76,103,2.32]],4.23,bark)
  strap([[14.12,135.99,3.12],[14.24,131,7.86],[14.79,126,9.05],[15.28,119,8.01]],2.99,hide)
  frame(14.78,124.98,9.67,4.31,3.7,.34)
  for(let i=0;i<3;i++) stud(metal,'adjuster',bronze,14.86+i*.18,121.96-i*1.4,9.2-i*.35,.18)
})
for(const sign of [-1,1]){
  const dz=sign===1?.86:0
  const path=[[13.74,133,7.35],[10,128.45,11.47],[5,123.94,12.67],[0,119.42,13.14],[-5,114.62,11.92],[-10,109.63,10.24],[-14.4,103,7.22]]
    .map(([x,y,z],i)=>[x*sign,y,z+dz*bell(i-3,1.2)])
  strap(path,3.32,sign===1?'#995633':'#814122')
  for(const edge of [-1,1])stitch(path.map(([x,y,z])=>[x+edge*sign*.87,y-edge*.85,z+.426]),.063,'#c89357')
}

// Quilted field pack with flap, raised piping, two retention straps and bed roll.
loft(weave,'waxed canvas pack','#49605a',[[95,11.8,5.25,-14.56],[97,14.2,6.65,-15.53],
 [102,14.86,7.08,-16.02],[119,14.67,7.46,-15.98],[128,14.02,6.7,-15.38],[131,11.51,5.39,-14.8]],
 {n:28,power:.51,repeat:3,shape(p,a,v){p.z+=.17*sin(9*a+v*5);return .88+.055*cos(a*9)-.2*bell(v-.62,.16)}})
loft(leather,'pack flap','#93532b',[[112,9.2,1.11,-23.66],[115,14.41,1.49,-23.04],[123,14.8,2.4,-21.67],[129,14.4,5.91,-17.3],[131.6,12.79,5.81,-16.19]],{power:.52,n:24})
pair(()=>{
  strap([[9.54,98,-22.04],[9.54,105,-23.21],[9.54,113,-24.4],[9.54,119,-24.82],[9.54,127,-23.69],[9.54,131.24,-21.47],[9.54,132,-16.48]],2.61,dark)
  frame(9.53,110,-24.46,3.65,4.28,.36)
  stitch([[13.2,117,-23.78],[10,114,-24.32],[6,113,-24.66],[0,112.86,-24.86]],.082)
})
sweep(weave,'bedroll','#b59564',[[-16.8,98,-23,2.9],[-15.9,98,-23,3.88],[-10,98,-23,3.65],[0,98,-23,4.01],[10,98,-23,3.65],[15.9,98,-23,3.88],[16.8,98,-23,2.9]],{n:18,m:14})
pair(()=>{
  sweep(leather,'roll straps',bark,[[8.36,98,-23,3.95],[9.74,98,-23,4.13],[10.82,98,-23,3.99]],{n:16})
  const spiral=[]
  for(let i=0;i<30;i++){
    const r=.21+i*.091
    spiral.push([16.92,98+r*sin(i*.44),-23+r*cos(i*.44)])
  }
  cord(weave,'rolled hem',trim,spiral,.18,{n:4,m:30,normal:[1,0,0]})
})

// Draped cowl, folded over the shoulders and gathered at the collar.
function drape(p,a,t){
  const front=Math.max(0,cos(a))
  const fold=.49*sin(5*a+t*4)+.33*cos(9*a-t*5)
  p.z+=fold*cos(a); p.x+=fold*sin(a)
  p.y+=sin(a+.4)*1.34+sin(a*2-.6)*1.02-6.7*front**3*(1-t)**1.3+fold*.46
  return .92+fold*.075
}
loft(weave,'folded cowl',blue,[[133,15,11.67,.29],[135,17.23,13.98,.76],[136.6,17.62,14.83,.82],[137.6,16.43,13.58,.66],[138.84,16.83,14.66,.33],[140.33,16.02,13.6,.14],[141.31,15.14,12.62,-.15],[142.39,15.51,13.15,-.39],[144.28,14.51,12.01,-.48],[144.63,11.52,10.54,-.42],[143.67,7.4,7.89,-.25]],
  {shape:drape,n:48,m:25,repeat:4})
for(const [y,w,d,z,k] of [[132.8,15.3,11.82,.42,0],[137.84,16.76,14.47,.74,.34],[143.38,15.31,12.91,-.45,.77]]){
  band('cowl binding',edge,y,w,d,z,0,.52,weave,{n:44,shape(p,a){return drape(p,a,k)}})
}
sweep(weave,'scarf tail','#286277',[[-14,139,-4,4,.73],[-18,132,-9,4.34,.92],[-17,121,-12.82,4.65,.81],[-18.62,111,-13.3,4.17,.52],[-17,104,-12.2,3.68,.38]],{n:12,power:.61})
// Compass clasp with inlaid enamel and a raised four-point star.
function compass(y,z,sign){
  const line=[]
  for(let i=0;i<=24;i++)line.push([3.32*sin(i*tau/24),y+3.32*cos(i*tau/24),z])
  cord(metal,'compass bezel',bronze,line,.4,{n:7,m:24})
  stud('eyes','enamel',blue,0,y,z,3.21,3.21,.47)
  for(let i=0;i<4;i++){
    const a=i*PI*.5
    sweep(metal,'compass rose',gold,[[0,y,z+.5*sign,.42,.2],[.89*sin(a),y+.89*cos(a),z+.56*sign,.7,.27],[2.79*sin(a),y+2.79*cos(a),z+.47*sign,.058,.047]],{n:4,m:2})
  }
  stud(metal,'brass pivot',gold,0,y,z+.87*sign,.49,.49,.19)
}
compass(119.4,14.66,1)
compass(120,-24.61,-1)
