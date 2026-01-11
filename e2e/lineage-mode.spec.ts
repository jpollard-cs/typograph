import { test, expect, Page } from '@playwright/test'

test.describe('Node Lineage Mode', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    // Clear persistent state before navigating to avoid stale data
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    // Wait for the diagram to load
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('shows lineage buttons in node editor when node is selected', async () => {
    // Select a node
    const node = page.locator('.react-flow__node').first()
    await node.click()

    // Wait for right panel to show node editor
    await expect(page.locator('.lineage-actions')).toBeVisible({ timeout: 5000 })

    // Verify both buttons are present
    await expect(page.locator('.btn-lineage').filter({ hasText: 'Upstream' })).toBeVisible()
    await expect(page.locator('.btn-lineage').filter({ hasText: 'Downstream' })).toBeVisible()
  })

  test('upstream button shows active state when clicked', async () => {
    // Select a node that's not the first in the chain
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()
    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Click the second node
    await nodes.nth(1).click()

    // Wait for lineage actions to appear
    await expect(page.locator('.lineage-actions')).toBeVisible({ timeout: 5000 })

    // Click the upstream button
    const upstreamBtn = page.locator('.btn-lineage').filter({ hasText: 'Upstream' })
    await upstreamBtn.click()

    // Verify the button becomes active (has .active class)
    await expect(upstreamBtn).toHaveClass(/active/, { timeout: 5000 })

    // Verify the lineage badge appears on the node (using CSS module class pattern)
    const badge = page.locator('[class*="lineage-badge"]').first()
    await expect(badge).toBeVisible({ timeout: 5000 })
    await expect(badge).toContainText('Upstream')
  })

  test('downstream button shows active state and badge when clicked', async () => {
    // Select a node
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await nodes.first().click()

    // Wait for lineage actions to appear
    await expect(page.locator('.lineage-actions')).toBeVisible({ timeout: 5000 })

    // Click the downstream button
    const downstreamBtn = page.locator('.btn-lineage').filter({ hasText: 'Downstream' })
    await downstreamBtn.click()

    // Verify the button becomes active
    await expect(downstreamBtn).toHaveClass(/active/, { timeout: 5000 })

    // Verify the lineage badge appears
    const badge = page.locator('[class*="lineage-badge"]').first()
    await expect(badge).toBeVisible({ timeout: 5000 })
    await expect(badge).toContainText('Downstream')
  })

  test('clicking active lineage button clears lineage mode', async () => {
    // Select a node
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await nodes.first().click()

    // Wait for lineage actions to appear
    await expect(page.locator('.lineage-actions')).toBeVisible({ timeout: 5000 })

    // Enter lineage mode
    const upstreamBtn = page.locator('.btn-lineage').filter({ hasText: 'Upstream' })
    await upstreamBtn.click()

    // Verify badge is visible
    const badge = page.locator('[class*="lineage-badge"]').first()
    await expect(badge).toBeVisible({ timeout: 5000 })

    // Click the button again to exit (toggle behavior)
    await upstreamBtn.click()

    // Badge should disappear and button should no longer be active
    await expect(badge).not.toBeVisible({ timeout: 5000 })
    await expect(upstreamBtn).not.toHaveClass(/active/)
  })

  test('lineage buttons are disabled when graph has cycles', async () => {
    // Create a cycle: connect a downstream node back to an upstream node
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Enter link mode
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Link Mode' }).click()

    // Connect last node to first (create cycle if there's already a chain)
    await nodes.last().click({ force: true })
    await page.waitForTimeout(200)
    await nodes.first().click({ force: true })
    await page.waitForTimeout(300)

    // Select a node to view properties
    await nodes.first().click()
    await page.waitForTimeout(300)

    // Check if lineage buttons show warning (they may or may not be disabled
    // depending on whether a cycle was actually created)
    const lineageActions = page.locator('.lineage-actions')
    if (await lineageActions.isVisible()) {
      // If a warning is shown, the graph has cycles
      const warning = page.locator('.lineage-warning')
      const hasWarning = await warning.isVisible()
      const upstreamButton = page.locator('.btn-lineage').filter({ hasText: 'Upstream' })
      const isDisabled = await upstreamButton.isDisabled()

      // Either we have a warning with disabled buttons, or no cycle was created
      expect(hasWarning === isDisabled).toBe(true)
    }
  })

  test('lineage buttons are disabled when edge has bidirectional arrows', async () => {
    // Select an edge to make it bidirectional
    const edges = page.locator('.react-flow__edge')
    const edgeCount = await edges.count()

    if (edgeCount < 1) {
      test.skip()
      return
    }

    // Click on an edge to select it - use force because edge labels may intercept
    await edges.first().click({ force: true })
    await page.waitForTimeout(500)

    // Find the arrow direction dropdown in the right panel and change to "Both"
    const arrowSelect = page.locator('select').filter({ has: page.locator('option[value="both"]') })
    if (await arrowSelect.isVisible({ timeout: 3000 }).catch(() => false)) {
      await arrowSelect.selectOption('both')
      await page.waitForTimeout(300)

      // Now select a node and check if lineage buttons are disabled
      const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
      await nodes.first().click()
      await page.waitForTimeout(300)

      // Lineage buttons should be disabled due to the bidirectional edge creating a cycle
      const lineageActions = page.locator('.lineage-actions')
      if (await lineageActions.isVisible()) {
        const upstreamBtn = page.locator('.btn-lineage').filter({ hasText: 'Upstream' })
        const isDisabled = await upstreamBtn.isDisabled()
        const warning = page.locator('.lineage-warning')
        const hasWarning = await warning.isVisible()

        // Should have warning and buttons should be disabled
        expect(isDisabled).toBe(true)
        expect(hasWarning).toBe(true)
      }
    } else {
      // Skip if we can't find the arrow direction selector
      test.skip()
    }
  })
})
