// North is -Z. Normalized chart coordinates stay independent of pan, zoom and DPR.
export function project(x:number,z:number,extent:number){
  return {u:(x/extent+1)/2,v:(z/extent+1)/2}
}

export function unproject(u:number,v:number,extent:number){
  return {x:(2*u-1)*extent,z:(2*v-1)*extent}
}
