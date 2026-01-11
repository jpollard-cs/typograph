import { test, expect, Page } from '@playwright/test'

/**
 * Helper to expand the FAB menu
 */
async function expandFab(page: Page) {
  const fabToggle = page.locator('.fab-toggle')
  // Check if we need to expand? Usually yes on mobile/default.
  // Wait for toggle to be visible
  await fabToggle.waitFor({ state: 'visible' })
  await fabToggle.click()
  // Wait for menu to expand
  await page.waitForSelector('.fab-actions-list', { timeout: 5000 })
}

/**
 * Helper to enter group mode via FAB
 */
async function enterGroupMode(page: Page) {
  await expandFab(page)

  // Look for the Group Mode button in the expanded menu
  const groupModeBtn = page.locator('.fab-action-item', { hasText: /group mode/i })
  await groupModeBtn.click()

  // Wait for group mode indicator
  await page.waitForSelector('.fab-group-mode-indicator, .group-mode-badge', { timeout: 5000 })
}

test.describe('Group Node Styling', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:5173/?reset=true')
    // Wait for canvas
    await page.waitForSelector('.react-flow__renderer')
    // Wait for nodes to load
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('should apply selection style to the wrapper element', async ({ page }) => {
    // 1. Create a group using the UI (Reliable)
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')

    // Ensure we have nodes to group
    await expect(nodes.first()).toBeVisible()
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await enterGroupMode(page)

    // Click first two nodes
    await nodes.nth(0).click()
    await nodes.nth(1).click()

    // Retrieve Create Button
    const createButton = page.locator('.group-mode-action-btn.confirm')
    await createButton.click()

    // 2. Wait for the new group
    const groupNode = page.locator('.react-flow__node-group').first()
    await groupNode.waitFor({ state: 'visible', timeout: 5000 })

    // 3. Select the group (click the header)
    const header = groupNode.locator('.group-drag-handle')
    await header.click()

    // 4. Verify 'selected' class is present on WRAPPER
    // Note: React Flow adds 'selected' class to the node wrapper string
    await expect(groupNode).toHaveClass(/selected/, { timeout: 5000 })

    // 5. Verify Computed Style (Box Shadow)
    // We expect the green glow from index.css
    await expect(groupNode).toHaveCSS('box-shadow', /rgba?\(0, 255, 136/, { timeout: 2000 })

    // 6. Verify z-index is 10 (from our !important rule)
    await expect(groupNode).toHaveCSS('z-index', '10')
  })
})
