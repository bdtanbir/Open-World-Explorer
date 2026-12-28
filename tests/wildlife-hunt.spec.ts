import { test,expect } from '@playwright/test'

test('a dawn hunt starts on the seeded island',async({page})=>{
  await page.goto('/?site=river&hour=6&still')
  const canvas=page.locator('canvas[data-foxes]')
  await expect(canvas).toHaveAttribute('data-foxes',/"prey":"rabbit:/,{timeout:25000})
  await expect(canvas).toHaveAttribute('data-foxes',/"state":"chase"/,{timeout:15000})
})
