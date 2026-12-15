type Movement = 'ground' | 'climb' | 'fly' | 'swim'

// Capabilities only. Habitat selection and population budgets belong to placement.
export const species = {
  deer: ['ground'],
  rabbit: ['ground'],
  fox: ['ground'],
  squirrel: ['ground','climb'],
  robin: ['ground','fly'],
  gull: ['ground','fly'],
  duck: ['ground','swim','fly'],
  trout: ['swim'],
  butterfly: ['fly'],
  dragonfly: ['fly'],
  firefly: ['fly'],
} as const satisfies Record<string, readonly Movement[]>

export type Species = keyof typeof species

// Insects use separate ambient instancing in a later stage.
export type Resident = Exclude<Species,'butterfly'|'dragonfly'|'firefly'>
type Habitat = 'edge' | 'clearing' | 'cover' | 'trunk' | 'woodland' | 'coast' | 'surface' | 'channel'
export interface Preference {
  habitat: Habitat
  limit: number
  regional: number
  group: readonly [number,number]
  radius: number
  clearance: number
  maxGrade: number
  maxHeight: number
  activity: readonly ('dawn'|'day'|'dusk'|'night')[]
}

export const preferences: Record<Resident,Preference> = {
  deer: {habitat:'edge',limit:8,regional:3,group:[2,3],radius:17,clearance:1.2,
    maxGrade:.36,maxHeight:30,activity:['dawn','day','dusk']},
  rabbit: {habitat:'clearing',limit:16,regional:4,group:[2,4],radius:10,clearance:.55,
    maxGrade:.38,maxHeight:20,activity:['dawn','dusk']},
  fox: {habitat:'cover',limit:4,regional:1,group:[1,1],radius:24,clearance:.85,
    maxGrade:.55,maxHeight:34,activity:['dusk','night']},
  squirrel: {habitat:'trunk',limit:10,regional:3,group:[1,1],radius:7,clearance:.35,
    maxGrade:.55,maxHeight:26,activity:['day']},
  robin: {habitat:'woodland',limit:18,regional:4,group:[1,2],radius:9,clearance:.35,
    maxGrade:.55,maxHeight:32,activity:['day']},
  gull: {habitat:'coast',limit:8,regional:3,group:[2,3],radius:14,clearance:.65,
    maxGrade:.5,maxHeight:25,activity:['day','dusk']},
  duck: {habitat:'surface',limit:8,regional:4,group:[2,4],radius:9,clearance:.75,
    maxGrade:.45,maxHeight:0,activity:['day']},
  trout: {habitat:'channel',limit:20,regional:6,group:[3,5],radius:7,clearance:.5,
    maxGrade:.45,maxHeight:0,activity:['dawn','day','dusk']},
}
