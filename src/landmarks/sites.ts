// The existing terrain seed has open approaches to these sites from +Z.
// approach is a playable development start, in metres relative to the landmark.
export const sites = [
  {id:'gate', name:'Gate of the Long Sun', x:-40,z:126, approach:[-2.35,10], verb:'Trace the carving',
    text:'At dusk the bronze sun casts a second arch across the stones.'},
  {id:'camp', name:'Foxglove Camp', x:42,z:100, approach:[1.25,9], verb:'Check the embers',
    text:'The coals are cold. A kettle still hangs over them.'},
  {id:'grotto', name:'Starfall Hollow', x:-73,z:-5, approach:[0,8], verb:'Study the crystals',
    text:'A seam of blue crystal runs deep into the hillside.'},
  {id:'falls', name:'Silverthread Falls', x:108,z:49, approach:[-4.3,8], verb:'Listen to the falls',
    text:'Two streams strike the ledges in a rolling rhythm.'},
  {id:'spire', name:'Meridian Lookout', x:-24,z:-72, approach:[0,6], verb:'Sight the horizon',
    text:'The brass rings line up with the peaks beyond the ridge.'},
  {id:'wreck', name:'The Petrel', x:-67,z:178, approach:[-2,8], verb:'Inspect the hull',
    text:'Salt has nearly erased the name beneath a pair of carved wings.'},
] as const
export type Site = typeof sites[number]

const cave=sites.find(site=>site.id==='grotto')!
const camp=sites.find(site=>site.id==='camp')!

// Only exclude decorative growth under the tent, fire pit and cave roof.
// Sampling and tree/rock placements stay identical for the same seed.
export function sheltered(x:number,z:number){
  return (Math.abs(x-cave.x)<3.8 && Math.abs(z-cave.z+1.5)<4.9) ||
    (Math.abs(x-camp.x+.75)<2.85 && Math.abs(z-camp.z+1)<2.4) ||
    (x-camp.x-1.25)**2+(z-camp.z-2.64)**2<1.13**2
}
