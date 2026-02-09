import { expect, test } from '@playwright/test'

test.describe('Quick Action Type Configuration', () => {
  test('manage node types modal controls quick action menu types', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    await page.getByRole('button', { name: 'Manage Node Types' }).click()

    const quickActionsConfig = page.locator('.quick-actions-config')
    await expect(quickActionsConfig).toBeVisible()

    // Swap one default quick action type to verify config is respected in quick menus.
    await quickActionsConfig.getByRole('button', { name: 'Repository' }).click()
    await quickActionsConfig.getByRole('button', { name: 'Message Queue' }).click()
    await quickActionsConfig.getByRole('button', { name: 'Save Quick Actions' }).click()

    await page.locator('.modal-content .close-btn[aria-label="Close"]').click()

    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()

    await expect(page.getByRole('button', { name: 'Message Queue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Repository' })).toHaveCount(0)

    // Verify persistence across refresh
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()

    await expect(page.getByRole('button', { name: 'Message Queue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Repository' })).toHaveCount(0)
  })
})
