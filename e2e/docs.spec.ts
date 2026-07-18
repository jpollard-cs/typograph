import { expect, test, type Locator } from '@playwright/test'

const productTourSlides = [
  'Canvas',
  'Live editing',
  'Node docs',
  'Types & icons',
  'Layouts & theme',
  'Mobile',
] as const

async function expectImageLoaded(image: Locator) {
  await expect(image).toBeVisible()
  await expect
    .poll(() =>
      image.evaluate((element) => {
        const asset = element as HTMLImageElement
        return asset.complete && asset.naturalWidth > 0 && asset.naturalHeight > 0
      })
    )
    .toBe(true)
}

test.describe('Documentation', () => {
  test('is reachable from the landing page', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/?landing=true')
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /\/favicon\.svg$/)
    await expectImageLoaded(page.locator('.landing-brand-mark'))
    await page.getByRole('link', { name: 'Docs', exact: true }).click()

    await expect(page).toHaveURL(/\/docs\/$/)
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /\/favicon\.svg$/)
    await expectImageLoaded(page.locator('.docs-brand-mark'))
    await expect(
      page.getByRole('heading', { name: 'Local diagrams that travel with the work' })
    ).toBeVisible()
    await expect(page.getByText('Version 0.1 release candidate')).toBeVisible()

    const tour = page.getByRole('region', { name: 'Typograph editor tour' })
    for (const slide of productTourSlides) {
      await tour.getByRole('button', { name: slide, exact: true }).click()
      const image = tour.getByRole('img')
      await expectImageLoaded(image)
    }
  })

  test('keeps navigation and content usable on a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/docs/')

    await expect(page.getByText('On this page')).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Local diagrams that travel with the work' })
    ).toBeVisible()

    const tour = page.getByRole('region', { name: 'Typograph editor tour' })
    await tour.getByRole('button', { name: 'Mobile', exact: true }).click()

    const portraitIsContained = await tour.locator('.docs-carousel-stage').evaluate((stage) => {
      const image = stage.querySelector('img')
      if (!image) return false

      const stageBounds = stage.getBoundingClientRect()
      const imageBounds = image.getBoundingClientRect()
      return imageBounds.width <= stageBounds.width && imageBounds.height <= stageBounds.height
    })

    expect(portraitIsContained).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
})
