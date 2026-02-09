import { expect, test } from '@playwright/test'

test.describe('Quick Action Type Configuration', () => {
  test('manage node types modal controls quick action menu types', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.react-flow')).toBeVisible()

    await page.getByRole('button', { name: 'Manage Node Types' }).click()

    const quickActionsConfig = page.locator('.quick-actions-config')
    await expect(quickActionsConfig).toBeVisible()

    // Swap one selected quick action type with one currently unselected type.
    // This makes the test deterministic even when prior tests modified persisted config.
    const selectedChips = quickActionsConfig.locator(
      '.quick-action-chip.selected .quick-action-label'
    )
    const unselectedChips = quickActionsConfig.locator(
      '.quick-action-chip:not(.selected) .quick-action-label'
    )

    await expect(selectedChips.first()).toBeVisible()
    await expect(unselectedChips.first()).toBeVisible()

    const removeLabel = (await selectedChips.first().innerText()).trim()
    const addLabel = (await unselectedChips.first().innerText()).trim()

    await quickActionsConfig.getByRole('button', { name: removeLabel }).click()
    await quickActionsConfig.getByRole('button', { name: addLabel }).click()
    await quickActionsConfig.getByRole('button', { name: 'Save Quick Actions' }).click()

    await page.locator('.modal-content .close-btn[aria-label="Close"]').click()

    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()

    await expect(page.getByRole('button', { name: addLabel })).toBeVisible()
    await expect(page.getByRole('button', { name: removeLabel })).toHaveCount(0)

    // Verify persistence across refresh
    await page.reload()
    await expect(page.locator('.react-flow')).toBeVisible()

    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()

    await expect(page.getByRole('button', { name: addLabel })).toBeVisible()
    await expect(page.getByRole('button', { name: removeLabel })).toHaveCount(0)
  })
})
