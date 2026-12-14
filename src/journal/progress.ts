import {create} from 'zustand'
import type {Site} from '../landmarks/sites'
import type {discoveries} from '../island/finds'

type Entry=Site['id'] | typeof discoveries[number]['id']

// One shared record for world visibility, pickup eligibility and journal totals.
// Existing pickup storage remains owned by the island. Visits live in memory.
export const useProgress=create<{found:ReadonlySet<Entry>}>(()=>({found:new Set()}))

export function record(id:Entry){
  useProgress.setState(state=>state.found.has(id) ? state : {found:new Set(state.found).add(id)})
}
