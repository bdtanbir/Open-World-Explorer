// Positions are relative to the center of the same surface as the terrain.
// Keep the geographic anchor fixed and offset only the badge when crowded.
export function bindMarkers(panel:HTMLDialogElement){
  const pins=Array.from(panel.querySelectorAll<HTMLElement>('.chart-anchor'),node=>({
    node,u:Number(node.dataset.u),v:Number(node.dataset.v),
    offset:undefined as number[]|undefined,
    button:node.querySelector('button')!,line:node.querySelector('i')!,
  }))
  let left=0,top=0,size=0,width=0,height=0
  let playerX=Infinity,playerY=Infinity
  let flagX=Infinity,flagY=Infinity
  const offsets=[[0,0],[0,-44],[44,0],[-44,0],[0,44],[32,-32],[-32,-32],[32,32],[-32,32]]
  function layout(){
    const occupied=[{x:playerX,y:playerY},{x:flagX+8,y:flagY-20}]
    for(const pin of pins){
      const {node,u,v,button,line}=pin
      if(node.hidden)continue
      const x=left+u*size,y=top+v*size
      const clear=([a,b]:number[])=>occupied.every(p=>(x+a-p.x)**2+(y+b-p.y)**2>39**2)
      const offset=offsets.find(offset=>
        Math.abs(x+offset[0])<width/2-17 && Math.abs(y+offset[1])<height/2-17 && clear(offset)
      )??offsets.find(clear)??offsets[0]
      const [dx,dy]=offset
      occupied.push({x:x+dx,y:y+dy})
      const tabIndex=Math.abs(x+dx)<width/2 && Math.abs(y+dy)<height/2?0:-1
      if(button.tabIndex!==tabIndex)button.tabIndex=tabIndex
      node.style.transform='translate('+x+'px,'+y+'px)'
      if(pin.offset!==offset){
        pin.offset=offset
        button.style.transform='translate('+dx+'px,'+dy+'px)'
        line.style.width=Math.hypot(dx,dy)+'px'
        line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
      }
      const tipLimit=width/2-100
      const tipX=Math.max(-tipLimit,Math.min(tipLimit,x+dx))
      node.style.setProperty('--tip-x',tipX-(x+dx)+'px')
      node.classList.toggle('tip-below',y+dy<70-height/2)
    }
  }
  return {
    layout,
    waypoint(x:number,y:number){flagX=x;flagY=y},
    view(x:number,y:number,w:number,panelWidth:number,panelHeight:number){
      left=x;top=y;size=w;width=panelWidth;height=panelHeight
      layout()
    },
    player(x:number,y:number,viewChanged:boolean){
      // Viewport changes already trigger a layout. During walking, only
      // reconsider collisions near a pin, at most once per six screen pixels.
      if(!viewChanged && (x-playerX)**2+(y-playerY)**2<36)return
      const near=(px:number,py:number)=>pins.some(p=>
        (left+p.u*size-px)**2+(top+p.v*size-py)**2<90**2)
      const redraw=!viewChanged && (near(x,y)||near(playerX,playerY))
      playerX=x;playerY=y
      if(redraw)layout()
    },
  }
}
