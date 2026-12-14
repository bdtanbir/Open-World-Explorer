import {create} from 'zustand'
import {sites} from '../landmarks/sites'
import {discoveries} from '../island/finds'

const entries=[...sites,...discoveries]
type Entry=typeof entries[number]['id']
const key='island.progress.v1'
const legacyKey=(id:string)=>'island.discovery.'+id

function load(){
  const found=new Set<Entry>()
  try {
    const raw=localStorage.getItem(key)
    if(raw!==null){
      let ids:unknown
      try { ids=JSON.parse(raw) } catch { /* Fall back to older pickup records. */ }
      if(Array.isArray(ids)){
        for(const {id} of entries)if(ids.includes(id))found.add(id)
        return {found,readFailed:false}
      }
    }
    for(const {id} of discoveries)if(localStorage.getItem(legacyKey(id))==='1')found.add(id)
    return {found,readFailed:false}
  } catch {
    // Never overwrite a save we couldn't read with a partial session.
    return {found,readFailed:true}
  }
}

type Progress={found:ReadonlySet<Entry>,readFailed:boolean,warning:string}
export const useProgress=create<Progress>(()=>{
  const initial=load()
  return {...initial,warning:initial.readFailed?'Storage unavailable. Progress is session only.':''}
})

export function record(id:Entry){
  const state=useProgress.getState()
  if(state.found.has(id))return
  const found=new Set(state.found).add(id)
  if(state.readFailed)return useProgress.setState({found})
  try {
    localStorage.setItem(key,JSON.stringify([...found]))
  } catch {
    return useProgress.setState({found,warning:'Could not save new progress on this device.'})
  }
  useProgress.setState({found,warning:''})
}

export function resetProgress(){
  try {
    for(const {id} of discoveries)localStorage.removeItem(legacyKey(id))
    localStorage.removeItem(key)
  } catch {
    return useProgress.setState({warning:'Could not clear saved progress. Check browser storage and try again.'})
  }
  window.dispatchEvent(new Event('progress-reset'))
  useProgress.setState({found:new Set(),readFailed:false,warning:''})
}
