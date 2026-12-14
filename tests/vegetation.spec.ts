import { test, expect } from '@playwright/test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { generateTerrain, trail } from '../src/island/terrain'
import { scenery } from '../src/island/scenery'

test('plant placement, attachment, protected routes and distance detail', () => {
  const terrain = generateTerrain()
  const {group,update,solids} = scenery(terrain.height)
  const counts: Record<string,number> = {}
  const matrix = new Matrix4()
  const position = new Vector3()
  let violations = 0
  for (const mesh of group.children) {
    if (!(mesh instanceof InstancedMesh)) continue
    counts[mesh.name] = (counts[mesh.name] ?? 0) + mesh.count
    if (mesh.name==='flower' || mesh.name==='rock') continue
    for (let i=0; i<mesh.count; i++) {
      mesh.getMatrixAt(i,matrix)
      position.setFromMatrixPosition(matrix)
      const {x,y,z} = position
      if (Math.abs(y-terrain.height(x,z))>.001 || y<=0) violations++
    }
    const bend = mesh.geometry.attributes.bend
    expect(bend.array.some((n: number) => n>0)).toBe(true)
    for (let i=0; i<bend.count; i++) {
      if (mesh.geometry.attributes.position.getY(i)<=0 && bend.getX(i)!==0) violations++
    }
  }
  for (const item of solids) {
    if (item.z>0 && Math.abs(item.x-trail(item.z))<3) violations++
    if (item.z>=-72 && item.z<=30 && Math.abs(item.x+30)<4) violations++
  }
  console.log('Population',counts)
  expect(violations).toBe(0)
  for (const key of ['pine','fir','birch','oak','fern','bush','grass']) expect(counts[key]).toBeGreaterThan(0)
  const oak = group.children.find(o => o.name==='oak') as InstancedMesh
  const here = oak.boundingSphere!.center
  update(here,0)
  const near = oak.geometry.index!.count
  update(here.clone().add(new Vector3(170,0,0)),0)
  expect(oak.geometry.index!.count).toBeLessThan(near)
  update(new Vector3(900,0,0),0)
  expect(oak.visible).toBe(false)
  update(here,0)
  expect(oak.visible).toBe(true)
  expect(oak.geometry.index!.count).toBe(near)
})

test('fixed grove view moves with wind and stays still with wind frozen', async ({page}) => {
  await page.setViewportSize({width:1080,height:640})
  // Canopy crop excludes water, explorer, HUD and moving camera.
  const clip = {x:305,y:90,width:435,height:130}
  for (const still of [true,false]) {
    await page.goto('/?site=grove'+(still ? '&still' : ''))
    await expect(page.locator('canvas')).toHaveAttribute('data-motion', /"grounded":true/, {timeout:20000})
    await page.waitForTimeout(900)
    const first = await page.screenshot({clip})
    await page.waitForTimeout(640)
    const second = await page.screenshot({clip})
    expect(first.equals(second)).toBe(still)
  }
})
