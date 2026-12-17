import { expect, test } from '@playwright/test'

test('creates a job while offline and can find and reopen it after a reload', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByText('No jobs yet')).toBeVisible()
  await context.setOffline(true)

  await page.getByRole('button', { name: 'New job' }).click()
  await page.getByLabel('Customer name').fill('Zoë Example')
  await page.getByLabel('Property address').fill('20 Test Street, Bendigo')
  await page.getByLabel('Notes').fill('Roof inspection')
  await page.getByRole('button', { name: 'Save job' }).click()

  await expect(page.getByRole('heading', { name: '20 Test Street, Bendigo' })).toBeVisible()
  await expect(page.getByText('Saved on this device')).toBeVisible()
  await expect(page.getByRole('definition').filter({ hasText: 'Roof inspection' })).toBeVisible()

  await context.setOffline(false)
  await page.reload()
  await page.getByRole('searchbox').fill('Zoe')
  await expect(page.locator('form').getByRole('button', { name: /20 Test Street, Bendigo/ })).toBeVisible()
  await page.getByRole('searchbox').fill('bendigo')
  await page.locator('form').getByRole('button', { name: /20 Test Street, Bendigo/ }).click()
  await expect(page.getByRole('definition').filter({ hasText: 'Zoë Example' })).toBeVisible()
  await expect(page.getByRole('definition').filter({ hasText: 'Roof inspection' })).toBeVisible()
})

test('keeps entered values after validation and creates no job on cancel', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New job' }).click()
  await page.getByLabel('Customer name').fill('Alex Example')
  await page.getByRole('button', { name: 'Save job' }).click()
  await expect(page.getByText('Enter the property address.')).toBeVisible()
  await expect(page.getByLabel('Customer name')).toHaveValue('Alex Example')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('No jobs yet')).toBeVisible()
})
