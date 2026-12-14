import type {Ref} from 'react'
import {guidance,type Destination} from './waypoint'
import './navigation.css'

const winds=['N','NE','E','SE','S','SW','W','NW']
const spacing=56

export function Navigation({ref}:{ref:Ref<HTMLDivElement>}){
  return <div className="navigation" ref={ref} role="group" aria-label="Navigation">
    <div className="heading" role="img" aria-label="Player heading">
      <div className="heading-track" aria-hidden="true">
        {Array.from({length:15},(_,i)=>{
          const label=winds[(i+5)%8]
          return <span key={i} style={{left:(i-3)*spacing}} data-north={label==='N'}>{label}</span>
        })}
      </div>
      <b aria-hidden="true"/>
    </div>
    <div className="navigation-goal" hidden>
      <svg viewBox="-14 -14 28 28" aria-hidden="true">
        <path d="M0-12 10 10 0 5-10 10Z" fill="#e3664f" stroke="#ffe6b4" strokeWidth="1.7" strokeLinejoin="round"/>
        <path d="M0-10V4L8 8Z" fill="#b63830"/>
      </svg>
      <span/>
    </div>
  </div>
}

// The map arrow rotates by -heading. Move the scale underneath a fixed index
// in the opposite direction, wrapping across identical copies of north.
export function bindNavigation(root:HTMLElement,destination:Destination){
  const scale=root.querySelector<HTMLElement>('.heading-track')!
  const dial=root.querySelector<HTMLElement>('.heading')!
  const goal=root.querySelector<HTMLElement>('.navigation-goal')!
  const arrow=goal.querySelector('svg')!
  const label=goal.querySelector('span')!
  let lastHeading=NaN,lastX=NaN,lastZ=NaN,lastPoint:Destination['point']
  let course:ReturnType<typeof guidance>|undefined
  return (x:number,z:number,heading:number)=>{
    const point=destination.point
    const turn=heading!==lastHeading
    if(turn){
      const degrees=(-heading*180/Math.PI%360+360)%360
      scale.style.transform='translateX('+(-degrees*spacing/45)+'px)'
      const name='Facing '+winds[Math.round(degrees/45)%8]+' '+Math.round(degrees)%360+'°'
      if(dial.getAttribute('aria-label')!==name)dial.setAttribute('aria-label',name)
      lastHeading=heading
    }
    if(point===lastPoint && (!point || (x===lastX && z===lastZ && !turn)))return
    if(point!==lastPoint || x!==lastX || z!==lastZ){
      course=point?guidance({x,z},point):undefined
      lastPoint=point;lastX=x;lastZ=z
      goal.hidden=!course
      if(course && label.textContent!==course.text)label.textContent=course.text
    }
    if(course){
      arrow.style.visibility=course.distance<.5?'hidden':'visible'
      arrow.style.transform='rotate('+(course.angle+heading)+'rad)'
    }
  }
}
