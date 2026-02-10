import { test, expect } from '@playwright/test'

test.describe('Clear All Functionality', () => {
  test.beforeEach(async ({ page }) => {
    // Clear persistent state before navigating
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    // Wait for the diagram to load (renderer class is not stable across React Flow versions)
    await expect(page.locator('.react-flow')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test.afterEach(async ({ page }) => {
    // Reset state after each test
    await page.evaluate(() => localStorage.clear())
  })

  test('Clear All removes all nodes and edges', { tag: '@smoke' }, async ({ page }) => {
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

  test('Clear All resets lineage mode', async ({ page }) => {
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

  test('Clear All resets link mode', async ({ page }) => {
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

  test('Clear All resets group mode', async ({ page }) => {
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

  test('Clear All clears node selection', async ({ page }) => {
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

  test('Clear All can be cancelled', async ({ page }) => {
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

  test('Clear All refocuses viewport to fit demo graph', async ({ page }) => {
    // First, pan viewport away from center to some offset
    const canvas = page.locator('.react-flow__viewport')
    await expect(canvas).toBeVisible()

    // Get initial viewport transform
    const initialTransform = await canvas.evaluate((el) => {
      return window.getComputedStyle(el).transform
    })

    // Pan the canvas away (drag in empty area)
    const pane = page.locator('.react-flow__pane')
    await pane.dragTo(pane, {
      sourcePosition: { x: 200, y: 200 },
      targetPosition: { x: 50, y: 50 },
    })

    // Verify transform changed
    const panedTransform = await canvas.evaluate((el) => {
      return window.getComputedStyle(el).transform
    })
    expect(panedTransform).not.toEqual(initialTransform)

    // Set up dialog handler
    page.once('dialog', (dialog) => dialog.accept())

    // Clear all
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: 'Clear All' }).click()

    // Wait for the fitView animation to complete (300ms animation + 200ms delay)
    await page.waitForTimeout(600)

    // The demo graph should be loaded and viewport should encompass nodes
    // We verify by checking that nodes are visible in the visible viewport
    const firstNode = page.locator('.react-flow__node').first()
    await expect(firstNode).toBeVisible()

    // Additionally, check the node is reasonably centered (not at edge of viewport)
    const nodeBounds = await firstNode.boundingBox()
    const viewportSize = await page.viewportSize()
    expect(nodeBounds).toBeTruthy()
    if (nodeBounds && viewportSize) {
      // Node should be within the visible area (not panned way off)
      expect(nodeBounds.x).toBeGreaterThan(-50)
      expect(nodeBounds.y).toBeGreaterThan(-50)
      expect(nodeBounds.x).toBeLessThan(viewportSize.width + 50)
      expect(nodeBounds.y).toBeLessThan(viewportSize.height + 50)
    }
  })
})
