import { expect, test } from '@playwright/test'

test.describe('Documentation', () => {
  test('is reachable from the landing page', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/?landing=true')
    await page.getByRole('link', { name: 'Documentation' }).click()

    await expect(page).toHaveURL(/\/docs\/$/)
    await expect(
      page.getByRole('heading', { name: 'Local diagrams, pinned runtime' })
    ).toBeVisible()
    await expect(page.getByText('Version 0.1 release candidate')).toBeVisible()
  })

  test('keeps navigation and content usable on a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/docs/')

    await expect(page.getByText('On this page')).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Local diagrams, pinned runtime' })
    ).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
})
