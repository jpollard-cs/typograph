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
    const selectedChips = quickActionsConfig.locator('.quick-action-chip.selected')
    const unselectedChips = quickActionsConfig.locator('.quick-action-chip:not(.selected)')

    await expect(selectedChips.first()).toBeVisible()
    await expect(unselectedChips.first()).toBeVisible()

    const removeLabel = (
      await selectedChips.first().locator('.quick-action-label').innerText()
    ).trim()

    await quickActionsConfig.getByRole('button', { name: removeLabel }).click()
    await expect(quickActionsConfig.locator('.quick-actions-count')).toHaveText('3/4')

    const addCandidates = quickActionsConfig.locator(
      '.quick-action-chip:not(.selected):not([disabled])'
    )
    const addCandidateCount = await addCandidates.count()

    let addChip = addCandidates.first()
    let addLabel = ''
    for (let i = 0; i < addCandidateCount; i += 1) {
      const candidate = addCandidates.nth(i)
      const candidateLabel = (await candidate.locator('.quick-action-label').innerText()).trim()
      if (candidateLabel !== removeLabel) {
        addChip = candidate
        addLabel = candidateLabel
        break
      }
    }

    if (!addLabel) {
      test.skip()
      return
    }

    await addChip.click()
    await expect(quickActionsConfig.locator('.quick-actions-count')).toHaveText('4/4')
    await quickActionsConfig.getByRole('button', { name: 'Save Quick Actions' }).click()

    await page.locator('.modal-content .close-btn[aria-label="Close"]').click()

    await openQuickActionsNodeTypeMenu(page)
    const labelsAfterSave = await getVisibleQuickActionLabels(page)
    expect(labelsAfterSave).toContain(addLabel)
    expect(labelsAfterSave).not.toContain(removeLabel)

    // y-indexeddb writes are async; allow one flush window before reloading.
    await page.waitForTimeout(1300)
    await page.reload()
    await expect(page.locator('.react-flow')).toBeVisible()

    await openQuickActionsNodeTypeMenu(page)
    const labelsAfterReload = await getVisibleQuickActionLabels(page)
    expect(labelsAfterReload).toContain(addLabel)
    expect(labelsAfterReload).not.toContain(removeLabel)
  })
})
