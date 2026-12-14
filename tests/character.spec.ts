import { acceptCue } from '../src/player/foley'
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'

test('explorer geometry, skin, facial morph and motion library are valid', () => {
  const buffer = readFileSync('public/assets/characters/rowan.glb')
  const size = buffer.readUInt32LE(12)
  const gltf = JSON.parse(buffer.toString('utf8',20,20+size))
  const skin=gltf.skins[0]
  expect(gltf.accessors[skin.inverseBindMatrices].count).toBe(skin.joints.length)
  expect(gltf.meshes[0].extras.targetNames).toContain('Blink')
  expect(gltf.animations.map((clip:{name:string})=>clip.name)).toEqual(
    ['Idle','Walk','Run','Rise','Fall','Land','Swim'])
  const weighted=new Set<string>()
  expect(gltf.images).toHaveLength(6)
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let triangles = 0, invalid = 0
  function offset(index: number) {
    return buffer.byteOffset + 28 + size + gltf.bufferViews[gltf.accessors[index].bufferView].byteOffset
  }
  for (const part of gltf.meshes[0].primitives) {
    const {JOINTS_0,WEIGHTS_0,POSITION}=part.attributes
    const count=gltf.accessors[POSITION].count
    expect(gltf.accessors[part.targets[0].POSITION].count).toBe(count)
    const joints=new Uint16Array(buffer.buffer,offset(JOINTS_0),count*4)
    const weights=new Float32Array(buffer.buffer,offset(WEIGHTS_0),count*4)
    for(let i=0;i<count*4;i+=4){
      let sum=0
      for(let j=i;j<i+4;j++){
        if(weights[j]>0)weighted.add(gltf.nodes[skin.joints[joints[j]]].name)
        sum+=weights[j]
      }
      if(!(Math.abs(sum-1)<.00001)) throw Error('Invalid skin weight')
    }
    const index = new Uint16Array(buffer.buffer,offset(part.indices),gltf.accessors[part.indices].count)
    const position = part.attributes.POSITION
    const coords = new Float32Array(buffer.buffer,offset(position),3*gltf.accessors[position].count)
    expect(coords.every(Number.isFinite)).toBe(true)
    expect(gltf.accessors[position].min[1]).toBeGreaterThanOrEqual(-.002)
    expect(gltf.accessors[position].max[1]).toBeLessThan(1.84)
    for(let i=0;i<index.length;i+=3) {
      a.fromArray(coords,index[i]*3)
      b.fromArray(coords,index[i+1]*3)
      c.fromArray(coords,index[i+2]*3)
      if (!(b.sub(a).cross(c.sub(a)).lengthSq()>0)) invalid++
      triangles++
    }
  }
  console.log('Rowan',triangles,'triangles,',invalid,'invalid faces')
  expect(invalid).toBe(0)
  expect(weighted.size).toBe(skin.joints.length)
})

test('character studio and gameplay load the same model', async ({page})=>{
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', m=>{if(m.type()==='error')errors.push(m.text())})
  for(const view of ['front','side','back','face','portrait','threequarter','gameplay']){
    const playing = view==='gameplay'
    const close = view==='face' || view==='portrait'
    await page.setViewportSize(playing ? {width:1280,height:720} : {width:close?1120:880,height:close?1120:1320})
    const loaded = page.waitForResponse(r=>r.url().endsWith('/rowan.glb') && r.ok())
    await page.goto(playing ? '/' : '/?model='+view)
    await loaded
    if(playing) {
      await expect(page.locator('canvas')).toHaveAttribute('data-motion', /"grounded":true/,{timeout:18000})
      await page.mouse.wheel(0,-420)
    }
    await page.waitForTimeout(1350)
    await page.screenshot({path:'screenshots/rowan-'+view+'.png'})
    expect(errors).toEqual([])
  }
})

test('contact sounds follow animation and stop in the air and at rest', async ({page})=>{
  await page.goto('/?course')
  const canvas=page.locator('canvas')
  const read=async()=>JSON.parse(await canvas.getAttribute('data-actor')??'{}')
  await expect(canvas).toHaveAttribute('data-actor',/Idle/,{timeout:15000})
  await page.keyboard.down('ArrowUp')
  await expect.poll(async()=> (await read()).count).toBeGreaterThan(1)
  expect(await read()).toMatchObject({state:'Walk',cue:'step',surface:'stone'})
  await page.keyboard.down('Shift')
  await expect.poll(async()=> (await read()).state).toBe('Run')
  await page.keyboard.press('Space')
  // Impact can precede the pose blend out of Fall. Capture the cue and count
  // from the same browser frame and check for any intervening footsteps.
  const takeoff=await page.waitForFunction(()=>{
    const actor=JSON.parse(document.querySelector('canvas')!.dataset.actor!)
    return actor.cue==='takeoff' && actor.count
  })
  const count=await takeoff.jsonValue()
  await page.waitForFunction(n=>{
    const actor=JSON.parse(document.querySelector('canvas')!.dataset.actor!)
    return actor.state==='Fall' && actor.cue==='takeoff' && actor.count===n
  },count)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.up('Shift')
  await expect.poll(read,{intervals:[40]}).toMatchObject({cue:'impact',count:count+1})
  await expect.poll(async()=> (await read()).state).toBe('Idle')
  const end=await read()
  await page.waitForTimeout(500)
  expect((await read()).count).toBe(end.count)
})

test('a resting explorer does not creep downhill after releasing movement',async ({page})=>{
  await page.goto('/?site=hike')
  const canvas=page.locator('canvas')
  const read=async()=>JSON.parse(await canvas.getAttribute('data-motion')??'{}')
  await expect(canvas).toHaveAttribute('data-motion',/"grounded":true/,{timeout:18000})
  await page.keyboard.down('w')
  await expect.poll(async()=> (await read()).z).toBeLessThan(21)
  await page.keyboard.up('w')
  await expect.poll(async()=> (await read()).speed).toBeLessThan(.02)
  await page.waitForTimeout(250)
  const before=await read()
  await page.waitForTimeout(1100)
  const after=await read()
  expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeLessThan(.001)
})

test('jump takes priority over a close heel strike without duplicating events',()=>{
  expect(acceptCue('takeoff','step',.016)).toBe(true)
  expect(acceptCue('takeoff','takeoff',.016)).toBe(false)
  expect(acceptCue('step','impact',.05)).toBe(false)
  expect(acceptCue('step','step',.26)).toBe(true)
})
