import { expect, test } from '@playwright/test'

test('restores unfinished job input after reloading the application', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New job' }).click()
  await page.getByLabel('Customer name').fill('Alex Example')
  await page.getByLabel('Notes').fill('Check ridge capping')
  await page.reload()
  await page.getByRole('button', { name: /^(New job|Resume draft)$/ }).click()
  await expect(page.getByLabel('Customer name')).toHaveValue('Alex Example')
  await expect(page.getByLabel('Notes')).toHaveValue('Check ridge capping')
  await page.getByLabel('Property address').fill('20 Test Street, Bendigo')
  await page.getByRole('button', { name: 'Save job' }).click()
  await expect(page.getByRole('heading', { name: '20 Test Street, Bendigo' })).toBeVisible()
  await page.getByRole('button', { name: /Jobs/ }).click()
  await page.getByRole('button', { name: 'New job' }).click()
  await expect(page.getByLabel('Customer name')).toHaveValue('')
  await expect(page.getByLabel('Notes')).toHaveValue('')
})
