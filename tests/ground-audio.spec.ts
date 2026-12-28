import {expect,test} from '@playwright/test'
import type {useMix} from '../src/audio/mix'
import type {Individual} from '../src/wildlife/population'

test('gate rabbits share a single alarm and land audibly during a sprint',async({page})=>{
  const assets:string[]=[]
  page.on('response',response=>{
    if(/\/audio\/wildlife\/(deer|fox|rabbit|squirrel)\.wav$/.test(response.url()))assets.push(response.url())
  })
  await page.goto('/?site=gate&hour=14&still')
  const canvas=page.locator('canvas[data-rabbits]')
  await expect(canvas).toHaveAttribute('data-rabbits',/rabbit:11/,{timeout:25000})
  expect(assets).toHaveLength(0)
  await page.mouse.move(480,315)
  await page.mouse.down()
  await page.mouse.move(879,292,{steps:12})
  await page.mouse.up()
  await expect.poll(()=>assets.length).toBe(4)
  const events=await page.evaluateHandle(async()=>{
    const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/src/audio/mix.ts'))!.name
    const mix:typeof useMix=(await import(url)).useMix
    const audio=mix.getState().wildlife!
    const play=audio.play.bind(audio)
    const result={alarms:0,landings:0}
    audio.play=(a,manager,buffer,range,gain)=>{
      const started=play(a,manager,buffer,range,gain)
      if(started && a.id.startsWith('rabbit:') && (a as Individual).rabbit?.state==='flee'){
        if(buffer.duration>.2)result.alarms++
        else result.landings++
      }
      return started
    }
    return result
  })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(()=>events.evaluate(e=>e.landings),{timeout:6000,intervals:[100]}).toBeGreaterThan(0)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  expect(await events.evaluate(e=>e.alarms)).toBe(1)
  expect(new Set(assets).size).toBe(4)
})
