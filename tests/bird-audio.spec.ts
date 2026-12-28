import {expect,test} from '@playwright/test'
import {Vector3} from 'three'
import {downstroke} from '../src/audio/birds'
import type {FlightPose} from '../src/wildlife/flightTypes'
import type {useMix} from '../src/audio/mix'
import type {Individual} from '../src/wildlife/population'

test('one downstroke per powered cycle with no glide, folded wing or phase reset flaps',()=>{
  const pose:FlightPose={position:new Vector3(),normal:new Vector3(0,1,0),state:'powered',
    yaw:0,pitch:0,bank:0,phase:0,effort:1,spread:1,speed:5,feet:0}
  for(const fps of [30,60,120]){
    let beats=0
    pose.phase=0
    for(let i=1;i<=fps;i++){
      const last=pose.phase
      pose.phase=8.2*i/fps
      if(downstroke(last,pose))beats++
    }
    expect(beats).toBe(9)
  }
  expect(downstroke(9,pose)).toBe(false)
  for(const state of ['grounded','perched','prepare','glide'] as const){
    expect(downstroke(8,{...pose,state})).toBe(false)
  }
  expect(downstroke(8,{...pose,effort:0})).toBe(false)
  expect(downstroke(8,{...pose,spread:0})).toBe(false)
})

test('gull colony calls on alert and flaps during escape after audio unlock',async({page})=>{
  const files:string[]=[]
  page.on('response',r=>{
    if(/\/audio\/wildlife\/(robin|gull|duck)\.wav$/.test(r.url()) && r.ok())files.push(r.url())
  })
  await page.goto('/?site=gulls&hour=15&still')
  await expect(page.locator('canvas[data-gulls]')).toHaveAttribute('data-gulls',/gull:7/,{timeout:30000})
  expect(files).toHaveLength(0)
  await page.keyboard.press('h')
  await expect.poll(()=>files.length).toBe(3)
  const events=await page.evaluateHandle(async()=>{
    const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/src/audio/mix.ts'))!.name
    const store:typeof useMix=(await import(url)).useMix
    const audio=store.getState().wildlife!,play=audio.play.bind(audio)
    const result={calls:0,beats:0}
    audio.play=(a,m,b,r,l)=>{
      const started=play(a,m,b,r,l)
      const gull=(a as Individual).gull
      if(started && gull){
        if(gull.state==='alert')result.calls++
        if(gull.pose.spread>.2 && gull.pose.effort>0 && gull.state!=='glide')result.beats++
      }
      return started
    }
    return result
  })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect.poll(()=>events.evaluate(e=>e.calls),{timeout:9000,intervals:[90]}).toBeGreaterThan(0)
  await expect.poll(()=>events.evaluate(e=>e.beats),{timeout:7000,intervals:[90]}).toBeGreaterThan(0)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  expect(new Set(files).size).toBe(3)
})
