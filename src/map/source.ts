import {create} from 'zustand'
import type {Solid} from '../island/scenery'

export interface MapSource {
  positions:Float32Array
  biome:Float32Array
  solids:Solid[]
  extent:number
}

// Borrow the finalized island arrays. Only the illustration worker receives copies.
export const useMapSource=create<{source?:MapSource,height?:(x:number,z:number)=>number}>(()=>({}))
