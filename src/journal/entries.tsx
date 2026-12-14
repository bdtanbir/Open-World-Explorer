import type {discoveries} from '../island/finds'

export const isNote=(item:typeof discoveries[number])=>item.id==='book'

export const clues={
  gate:'Look for twin stone pillars west of the river.',
  camp:'Search the clearing southwest of the forest grove.',
  grotto:'Follow the blue glow in the western hillside.',
  falls:'Listen for rushing water in the east.',
  spire:'Climb the snowy ridge in the north.',
  wreck:'Follow the southern shore toward the broken hull.',
  sun:'Check the grass below the bronze sun.',
  crystal:'Look just inside the hollow, beside the crystal seam.',
  book:'Search the forest northeast of the campsite.',
  chest:'Wade into the shallows beside the wreck.',
  star:'Search along the railing at the lookout.',
}

// Small pen sketches for the field guide.
const sketches={
  gate:'M4 32h32M8 32V10h24v22M5 10h30V6H5zM14 32V20a6 6 0 0 1 12 0v12M8 25h6m12 0h6',
  camp:'M3 32 17 8l14 24H3m14-24 8 1 12 23h-6M12 32l5-12 5 12M15 5l3 5 3-5',
  grotto:'M4 32Q7 7 21 7t15 25H4M12 32q2-15 9-15t8 15M9 16l5 3m13-2 4-5',
  falls:'M4 10h23l8 18M10 10l-5 18m13-18-4 16m8-16 3 16M4 31q4-4 8 0t8 0 8 0 8 0',
  spire:'M4 33h32L23 10l-6 9-3-4L4 33M17 19l4 3 3-4 5 3M23 10V3l8 2-8 2',
  wreck:'M4 24h32l-6 8H11zM20 24V5L8 20h12m4-9 8 9h-8zM4 36h30',
  sun:'M20 10a10 10 0 1 0 .01 0M20 3v4m0 26v4M3 20h4m26 0h4M8 8l3 3m18 18 3 3M8 32l3-3m18-18 3-3M20 15l4 5-4 5-4-5z',
  crystal:'M20 3 8 15l12 22 12-22zM8 15h24M20 3l-5 12 5 22 5-22z',
  chest:'M5 32V15q0-7 7-7h16q7 0 7 7v17zM5 18h30M12 8v24M28 8v24M18 18v5h4v-5',
  star:'M20 4a16 16 0 1 0 .01 0M20 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3z',
  book:'M20 11Q13 6 4 8v23q9-2 16 3 7-5 16-3V8q-9-2-16 3v23M9 15l6 1m10 0 6-1M9 21l6 1m10 0 6-1',
}
export function Sketch({id}:{id:keyof typeof sketches}){
  return <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={sketches[id]}/></svg>
}
