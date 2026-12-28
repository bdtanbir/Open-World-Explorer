import {create} from 'zustand'
import type {WildlifeAudio} from './wildlife'

type Mix={master:number,ambience:number,enabled:boolean,wildlife?:WildlifeAudio}
export const useMix=create<Mix>(()=>({master:85,ambience:65,enabled:false}))
