import { expect, test, type Page } from '@playwright/test'

async function start(page:Page){
  await page.goto('/')
  await expect(page.locator('canvas')).toHaveAttribute('data-motion',/"grounded":true/,{timeout:20000})
  return page.locator('.interaction[data-active="true"]')
}

test('approach, activate once, dismiss, leave and change object',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const buffer=this.buffer
      if(!this.loop && buffer && buffer.duration>.42 && buffer.getChannelData(0).some(v=>Math.abs(v)>.01)){
        document.body.dataset.cues=(document.body.dataset.cues??'')+buffer.duration+','
      }
      start.apply(this,args)
    }
  })
  const prompt=await start(page)
  await expect(prompt).toHaveCount(0)
  await page.keyboard.press('e')
  await page.keyboard.down('ArrowRight')
  await expect(prompt).toContainText('Shore boulder')
  await page.keyboard.up('ArrowRight')
  await expect(prompt).toContainText('Examine')
  await page.keyboard.down('e')
  await expect(prompt).toContainText('waterline')
  await page.keyboard.down('e')
  await page.keyboard.up('e')
  await page.keyboard.press('Escape')
  await expect(prompt).toContainText('Examine')
  await page.keyboard.press('e')
  await expect(page.locator('body')).toHaveAttribute('data-cues','0.44,')
  await page.keyboard.down('a')
  await expect(prompt).toHaveCount(0)
  await expect(prompt).toContainText('Oak')
  await page.keyboard.up('a')
  await page.keyboard.press('e')
  await expect(prompt).toContainText('rustle')
  await expect(page.locator('body')).toHaveAttribute('data-cues','0.44,1.15,')
  await page.keyboard.press('Space')
  await expect(prompt).toHaveCount(0)
  await expect(prompt).toContainText('Listen')
  expect(errors).toEqual([])
})

test('camera direction gates actions and zoom remains available',async({page})=>{
  const prompt=await start(page)
  await page.keyboard.down('a')
  await expect(prompt).toContainText('Oak')
  await page.keyboard.up('a')
  await page.mouse.move(600,350)
  await page.mouse.down()
  await page.mouse.move(820,350,{steps:6})
  await page.mouse.up()
  await expect(prompt).toHaveCount(0)
  await page.keyboard.press('e')
  await page.mouse.down()
  await page.mouse.move(450,350,{steps:8})
  await page.mouse.up()
  await page.mouse.wheel(0,-660)
  await expect(prompt).toContainText('Listen')
  await expect(page.locator('canvas')).toHaveAttribute('data-motion',/"distance":2\./)
  await expect(prompt).not.toContainText('Dismiss')
})

// Use a separate Rapier world in the browser so the obstruction is reproducible
// without changing island generation or adding a test wall to gameplay.
test('player and camera sight lines, priority, removal and range',async({page})=>{
  await page.goto('/?model=front')
  const results=await page.evaluate(async()=>{
    const load=(path:string)=>import(path)
    const rapier=await load('/node_modules/@dimforge/rapier3d-compat/rapier.mjs')
    await rapier.init()
    const { Targets }=await load('/src/interaction/targets.ts')
    const { Vector3,PerspectiveCamera }=await load('/node_modules/three/build/three.module.js')
    const world=new rapier.World({x:0,y:0,z:0})
    const targets=new Targets(rapier)
    const pos=new Vector3(0,1,0)
    const camera=new PerspectiveCamera(60,1,.05,100)
    camera.position.set(0,1,4)
    const player=world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,0))
    world.createCollider(rapier.ColliderDesc.ball(.35),player)
    const box=(x:number,z:number)=>world.createCollider(rapier.ColliderDesc.cuboid(.18,1,.15).setTranslation(x,1,z))
    const add=(name:string,x:number,z:number)=>targets.register(box(x,z),{name,anchor:new Vector3(x,1,z),range:2})
    const remove=add('centre',0,-1.8)
    const removeSide=add('side',1.5,-.4)
    const result:(string|null)[]=[]
    const scan=()=>{
      world.step()
      result.push(targets.select(world,player,pos,camera,null)?.name??null)
    }
    scan()
    const obstruction=box(0,-.9)
    scan()
    removeSide()
    scan()
    camera.position.x=1.7
    camera.lookAt(0,1,-1.8)
    scan()
    world.removeCollider(obstruction,true)
    scan()
    const behind=box(1.1,2)
    scan()
    world.removeCollider(behind,true)
    scan()
    remove()
    add('distant',0,-2.45)
    scan()
    world.free()
    return result
  })
  expect(results).toEqual(['centre','side',null,null,'centre',null,'centre',null])
})
