import { expect, test } from '@playwright/test'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test('branded Dashboard and Jobs fit ' + viewport.width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await expect(page.getByText('No jobs yet')).toBeVisible()
    const logo = page.getByRole('img', { name: 'Sheet Set' })
    await expect(logo).toBeVisible()
    await expect.poll(() => logo.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('dashboard.png'), fullPage: true })
    await page.getByRole('navigation').getByRole('button', { name: 'Jobs', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('jobs-empty.png'), fullPage: true })
    await page.getByRole('button', { name: 'New job', exact: true }).click()
    await page.getByLabel('Customer name', { exact: true }).fill('Example customer')
    await page.getByLabel('Property address', { exact: true }).fill('20 Example Street, Bendigo')
    await page.getByRole('button', { name: 'Save job', exact: true }).click()
    await expect(page.getByRole('heading', { name: '20 Example Street, Bendigo' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('job-detail.png'), fullPage: true })
    await page.getByRole('button', { name: '← Jobs', exact: true }).click()
    await expect(page.getByRole('button', { name: /20 Example Street, Bendigo/ })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('jobs.png'), fullPage: true })
  })
}
