import { expect, test, Page } from '@playwright/test'

test.describe('Quick Action Type Configuration', () => {
  const openQuickActionsNodeTypeMenu = async (page: Page) => {
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()
    await expect(page.locator('.fab-submenu-desktop .fab-type-btn').first()).toBeVisible()
  }

  const getVisibleQuickActionLabels = async (page: Page): Promise<string[]> => {
    const labels = await page
      .locator('.fab-submenu-desktop .fab-type-btn .fab-type-label')
      .allInnerTexts()
    return labels.map((label) => label.trim())
  }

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
    await expect(quickActionsConfig.locator('.quick-actions-count')).toHaveText('3/4')
    await quickActionsConfig.getByRole('button', { name: addLabel }).click()
    await expect(quickActionsConfig.locator('.quick-actions-count')).toHaveText('4/4')
    await quickActionsConfig.getByRole('button', { name: 'Save Quick Actions' }).click()

    await page.locator('.modal-content .close-btn[aria-label="Close"]').click()

    await openQuickActionsNodeTypeMenu(page)
    const labelsAfterSave = await getVisibleQuickActionLabels(page)
    expect(labelsAfterSave).toContain(addLabel)
    expect(labelsAfterSave).not.toContain(removeLabel)

    // Verify persistence across refresh
    await page.waitForTimeout(500)
    await page.reload()
    await expect(page.locator('.react-flow')).toBeVisible()

    await openQuickActionsNodeTypeMenu(page)
    const labelsAfterReload = await getVisibleQuickActionLabels(page)
    expect(labelsAfterReload).toContain(addLabel)
    expect(labelsAfterReload).not.toContain(removeLabel)
  })
})
