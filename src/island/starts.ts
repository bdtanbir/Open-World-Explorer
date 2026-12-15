import { sites } from '../landmarks/sites'
import { discoveries } from './finds'

export const starts: Record<string, [number,number]> = {
  river: [0,134], summit: [-30,-65], hike: [-30,22], alpine: [-30,-47], lake: [10,53], coast: [0,180], forest: [60,80],
}

for(const {id,x,z,approach} of sites)starts[id]=[x+approach[0],z+approach[1]]
for(const {id,x,z} of discoveries)starts[id]=[x-(id==='crystal' ? .62 : .95),z+4]
