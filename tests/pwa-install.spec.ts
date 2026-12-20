import { expect, test } from '@playwright/test'

test('the installed app has a standalone manifest and icons in the offline shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Offline startup ready', { exact: true })).toBeVisible()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  const manifestLink = page.locator('link[rel="manifest"]')
  await expect(manifestLink).toHaveCount(1)
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('No jobs yet')).toBeVisible()

  const install = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!
    const response = await fetch(link.href)
    if (!response.ok) throw new Error('Manifest is not cached')
    const manifest = await response.json()
    const resolvePath = (path: string) => new URL(path, link.href).pathname
    const icons = await Promise.all(manifest.icons.map(async (icon: { src: string; sizes: string; purpose: string }) => {
      const asset = await fetch(new URL(icon.src, link.href))
      if (!asset.ok) throw new Error('Icon is not cached')
      const bitmap = await createImageBitmap(await asset.blob())
      const dimensions = `${bitmap.width}x${bitmap.height}`
      bitmap.close()
      return { dimensions, sizes: icon.sizes, purpose: icon.purpose }
    }))
    return { name: manifest.name, display: manifest.display, scope: resolvePath(manifest.scope),
      start: resolvePath(manifest.start_url), id: resolvePath(manifest.id), icons }
  })

  expect(install).toEqual({
    name: 'Sheet Set', display: 'standalone', scope: '/', start: '/', id: '/',
    icons: [
      { dimensions: '192x192', sizes: '192x192', purpose: 'any' },
      { dimensions: '512x512', sizes: '512x512', purpose: 'any maskable' },
    ],
  })
})
