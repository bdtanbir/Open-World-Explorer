import {fogPrefix,useProgress,waypointKey} from '../journal/progress'
import {Exploration,resolution} from './fog'
import type {MapSource} from './source'
import {validPoint,type Destination} from './waypoint'

// Store only changed strips of the original feathered mask, independent of zoom.
const rows=16
const bytes=rows*resolution
export function restoreMap(source:MapSource){
  const exploration=new Exploration(source.extent)
  const mask=exploration.coverage
  const prefix=fogPrefix+source.extent+'.'+resolution+'.'
  const dirty=new Set<number>()
  let timer=0
  let blocked=useProgress.getState().readFailed
  function warn(){
    useProgress.setState({mapWarning:'Map changes may only last this session.'})
  }
  const destination:Destination={
    save(point){
      if(blocked)return
      try{
        if(point)localStorage.setItem(waypointKey,JSON.stringify(point))
        else localStorage.removeItem(waypointKey)
      }catch{warn()}
    }
  }
  if(!blocked)try{
    const raw=localStorage.getItem(waypointKey)
    if(raw)try{
      const point=JSON.parse(raw)
      if(point && validPoint(point,source))destination.point={x:point.x,z:point.z}
    }catch{ /* Ignore malformed destinations independently of fog. */ }
    for(let i=0;i<mask.length/bytes;i++){
      const data=localStorage.getItem(prefix+i)
      if(data?.length!==bytes*4/3)continue
      try{
        const strip=atob(data)
        if(strip.length===bytes)for(let j=0;j<bytes;j++)mask[i*bytes+j]=strip.charCodeAt(j)
      }catch{ /* Leave a damaged strip unexplored. */ }
    }
  }catch{
    blocked=true
    warn()
  }
  function flush(){
    clearTimeout(timer)
    timer=0
    try{
      for(const i of dirty){
        const strip=mask.subarray(i*bytes,(i+1)*bytes)
        localStorage.setItem(prefix+i,btoa(String.fromCharCode(...strip)))
        dirty.delete(i)
      }
    }catch{warn()}
  }
  function reset(){
    dirty.clear()
    flush()
    blocked=false
    destination.point=undefined
    exploration.reset()
  }
  function visibility(){
    if(document.hidden)flush()
  }
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('progress-reset',reset)
  return {
    exploration,destination,
    visit(x:number,z:number){
      const change=exploration.visit(x,z)
      if(!change || blocked)return
      for(let i=Math.floor(change.first/rows);i<=Math.floor(change.last/rows);i++)dirty.add(i)
      if(!timer)timer=window.setTimeout(flush,2000)
    },
    dispose(){
      window.removeEventListener('pagehide',flush)
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('progress-reset',reset)
      flush()
      exploration.dispose()
    }
  }
}
