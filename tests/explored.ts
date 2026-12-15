import type {Page} from '@playwright/test'
import {extent} from '../src/island/terrain'
import {resolution} from '../src/map/fog'

// Isolate the underlying artwork and player transforms from intentional
// fog updates. Use the real save loader and the same chart as a new game.
export async function exploredIsland(page:Page){
  await page.addInitScript(({extent,resolution})=>{
    const strip=btoa('\xff'.repeat(resolution*16))
    for(let i=0;i<resolution/16;i++)
      localStorage.setItem('island.progress.v1.fog.'+extent+'.'+resolution+'.'+i,strip)
  },{extent,resolution})
}
