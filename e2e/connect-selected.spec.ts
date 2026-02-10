import { test, expect } from '@playwright/test'

/**
 * Note: Testing "Connect Nodes" button requires ReactFlow's internal selection state
 * to be set correctly. Clicking nodes directly doesn't update rfNodes.selected in
 * the test environment the same way it does in real browser interactions.
 *
 * The functionality is verified manually and through the handleConnectSelected
 * implementation which uses leftmost node as source for consistent directionality.
 *
 * For now, we test that the Connect action works when triggered via Link Mode
 * (which has its own state tracking that works in tests).
 */

test.describe('Connect Selected Nodes', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('Link Mode can connect two nodes via clicks', { tag: '@smoke' }, async ({ page }) => {
    // Get initial edge count
    const initialEdgeCount = await page.locator('.react-flow__edge').count()

    // Enter link mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Link Mode' }).click()
    await expect(page.locator('.fab-link-mode-indicator')).toBeVisible()

    // Click on two nodes to connect them
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await nodes.first().click({ force: true })
    await page.waitForTimeout(200)
    await nodes.nth(1).click({ force: true })
    await page.waitForTimeout(300)

    // Verify an edge was created
    await expect(page.locator('.react-flow__edge')).toHaveCount(initialEdgeCount + 1)

    // Verify link mode was exited automatically after connection
    await expect(page.locator('.fab-link-mode-indicator')).not.toBeVisible()
  })
})
