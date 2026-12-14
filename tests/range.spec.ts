import { test, expect } from '@playwright/test'

test('range renders, responds to input and resolves ground contact', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.setViewportSize({ width: 960, height: 600 })
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url())
  })
  await page.goto('/?range')
  const height = page.locator('output')
  const settled = () => expect(height).toHaveText('0.00', { timeout: 15000 })
  await settled()
  await expect(page.locator('aside b')).toHaveText(/[1-9]/)
  await page.screenshot({ path: info.outputPath('range.png') })
  for (const action of [
    () => page.keyboard.press('Space'),
    () => page.getByText('Drop ball').click(),
  ]) {
    await action()
    await expect.poll(async () => Number(await height.textContent())).toBeGreaterThan(1)
    await settled()
  }
  await page.keyboard.press('h')
  await expect(page.locator('aside')).toBeHidden()
  await page.getByText('Show stats').click()
  await expect(height).toBeVisible()
  for (const [width, height] of [[360, 740], [740, 360]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('canvas')).toHaveCSS('width', width + 'px')
    await expect(page.locator('canvas')).toHaveCSS('height', height + 'px')
    await expect(page.locator('nav')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: info.outputPath(width + '.png') })
  }
  expect(errors).toEqual([])
})
