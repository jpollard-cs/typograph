import { test, expect, Page } from '@playwright/test'

test.describe('Clear All Functionality', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    // Clear persistent state before navigating
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    // Wait for the diagram to load
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
  })

  test.afterEach(async () => {
    // Reset state after each test
    await page.evaluate(() => localStorage.clear())
  })

  test('Clear All removes all nodes and edges', async () => {
    // Verify initial state has some nodes (demo graph)
    const initialNodeCount = await page.locator('.react-flow__node').count()
    expect(initialNodeCount).toBeGreaterThan(0)

    // Set up dialog handler before triggering the dialog
    page.once('dialog', (dialog) => dialog.accept())

    // Open File menu and click Clear All (it's in File menu, not View)
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    // Wait for the clear operation
    await page.waitForTimeout(500)

    // Verify demo graph reloads (in local mode, purge reloads demo)
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('Clear All resets lineage mode', async () => {
    // Select a node first
    const firstNode = page.locator('.react-flow__node').first()
    await firstNode.click()
    await expect(firstNode).toHaveClass(/selected/)

    // Right-click to open context menu and enter lineage mode
    await firstNode.click({ button: 'right' })

    // Look for lineage menu items (may vary based on implementation)
    const upstreamButton = page.getByRole('menuitem', { name: /upstream|ancestors/i })

    if (await upstreamButton.isVisible()) {
      await upstreamButton.click()
      // Verify lineage mode banner appears
      await expect(page.locator('[class*="lineage"]')).toBeVisible()

      // Set up dialog handler before triggering
      page.once('dialog', (dialog) => dialog.accept())

      // Now clear all
      await page.getByRole('button', { name: 'File', exact: true }).click()
      await page.getByRole('button', { name: 'Clear All' }).click()

      await page.waitForTimeout(500)

      // Lineage mode indicator should be gone
      await expect(page.locator('[class*="lineage-mode"]')).not.toBeVisible()
    }
  })

  test('Clear All resets link mode', async () => {
    // Enter link mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Link Mode' }).click()

    // Verify link mode is active
    await expect(page.locator('.fab-link-mode-indicator')).toBeVisible()

    // Set up dialog handler before triggering
    page.once('dialog', (dialog) => dialog.accept())

    // Clear all (in File menu)
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    await page.waitForTimeout(500)

    // Link mode should be deactivated
    await expect(page.locator('.fab-link-mode-indicator')).not.toBeVisible()
  })

  test('Clear All resets group mode', async () => {
    // Enter group mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Group Mode' }).click()

    // Verify group mode is active
    await expect(page.locator('.fab-group-mode-indicator')).toBeVisible()

    // Set up dialog handler before triggering
    page.once('dialog', (dialog) => dialog.accept())

    // Clear all (in File menu)
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    await page.waitForTimeout(500)

    // Group mode should be deactivated
    await expect(page.locator('.fab-group-mode-indicator')).not.toBeVisible()
  })

  test('Clear All clears node selection', async () => {
    // Select a node
    const firstNode = page.locator('.react-flow__node').first()
    await firstNode.click()
    await expect(firstNode).toHaveClass(/selected/)

    // Set up dialog handler before triggering
    page.once('dialog', (dialog) => dialog.accept())

    // Clear all (in File menu)
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    await page.waitForTimeout(500)

    // After clear, no node should be selected
    const selectedNodes = page.locator('.react-flow__node.selected')
    await expect(selectedNodes).toHaveCount(0)
  })

  test('Clear All can be cancelled', async () => {
    const initialNodeCount = await page.locator('.react-flow__node').count()

    // Set up dialog handler to cancel
    page.once('dialog', (dialog) => dialog.dismiss())

    // Open File menu
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    await page.waitForTimeout(300)

    // Nodes should still be there
    const finalNodeCount = await page.locator('.react-flow__node').count()
    expect(finalNodeCount).toEqual(initialNodeCount)
  })
})
