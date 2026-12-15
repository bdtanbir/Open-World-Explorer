import { extent } from '../island/terrain'

export type Location = {x:number,z:number}
export const distanceSq = (a:Location,b:Location) => (a.x-b.x)**2+(a.z-b.z)**2

const cell = (v:number) => Math.floor(v/16)
const stride = 2*extent/16+1

// Positions are fixed for the lifetime of this home-territory index.
export class HomeGrid<T extends Location> {
  private buckets = new Map<number,T[]>()

  add(item:T) {
    const key = cell(item.z)*stride+cell(item.x)
    const bucket = this.buckets.get(key)
    if (bucket) bucket.push(item)
    else this.buckets.set(key,[item])
  }

  nearby(center:Location,radius:number,results:T[]) {
    results.length=0
    const left=cell(Math.max(-extent,center.x-radius)), right=cell(Math.min(extent,center.x+radius))
    const top=cell(Math.max(-extent,center.z-radius)), bottom=cell(Math.min(extent,center.z+radius))
    for (let row=top;row<=bottom;row++) {
      for (let col=left;col<=right;col++) {
        const bucket = this.buckets.get(row*stride+col)
        if (!bucket) continue
        for (const item of bucket) if (distanceSq(item,center)<=radius*radius) results.push(item)
      }
    }
  }
}
