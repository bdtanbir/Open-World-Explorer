import { extent } from '../island/terrain'

export type Location = {x:number,z:number}
export const distanceSq = (a:Location,b:Location) => (a.x-b.x)**2+(a.z-b.z)**2

const cell = (v:number) => Math.floor(v/16)
const stride = 2*extent/16+1

const keyOf = (item:Location) => cell(item.z)*stride+cell(item.x)
export class HomeGrid<T extends Location> {
  private buckets = new Map<number,T[]>()

  add(item:T) {
    const key = keyOf(item)
    const bucket = this.buckets.get(key)
    if (bucket) bucket.push(item)
    else this.buckets.set(key,[item])
  }

  remove(item:T) {
    const key=keyOf(item)
    const bucket=this.buckets.get(key)
    if(!bucket)return
    const i=bucket.indexOf(item)
    if(i!==-1)bucket.splice(i,1)
    if(!bucket.length)this.buckets.delete(key)
  }

  move(item:T,position:Location) {
    const old=keyOf(item)
    item.x=position.x
    item.z=position.z
    if (keyOf(item)===old) return
    const bucket=this.buckets.get(old)!
    bucket.splice(bucket.indexOf(item),1)
    if (!bucket.length) this.buckets.delete(old)
    this.add(item)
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
