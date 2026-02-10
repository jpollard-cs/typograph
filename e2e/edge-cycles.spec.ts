import { test, expect } from '@playwright/test'

test.describe('Edge Cycle Detection', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate first, then clear storage to ensure clean state
    await page.goto('/')

    // Clear IndexedDB to remove persisted state
    await page.evaluate(async () => {
      const databases = await indexedDB.databases()
      for (const db of databases) {
        if (db.name) {
          indexedDB.deleteDatabase(db.name)
        }
      }
    })

    // Reload to get fresh state
    await page.reload()

    // Wait for app to be ready
    await page.waitForSelector('.react-flow__renderer')
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    const fitBtn = page.locator('.react-flow__controls-fitview')
    if (await fitBtn.count()) {
      await fitBtn.first().click({ force: true })
      await page.waitForTimeout(300)
    }
  })

  test('Detects cycle when edge is set to "Both" (bidirectional)', async ({ page }) => {
    // Wait for edges to render
    await page.waitForSelector('.react-flow__edge', { state: 'attached' })

    // Use an existing edge from the demo graph (e.g., "Edge from n2 to n1")
    // First, let's click on the edge with aria-label matching pattern
    const edge = page.locator('[aria-label^="Edge from"]').first()
    await edge.waitFor({ state: 'attached' })
    await edge.scrollIntoViewIfNeeded().catch(() => {})

    // Click to select (force in case of offscreen SVG)
    await edge.click({ force: true })

    // Wait for the edge editor to appear
    await expect(page.getByText('Arrow Direction')).toBeVisible({ timeout: 5000 })

    // Verify we can see the Arrow Direction dropdown
    const arrowSelect = page.getByLabel('Arrow Direction')
    await expect(arrowSelect).toBeVisible()

    // Change Arrow Direction to "Both"
    await arrowSelect.selectOption('both')

    // Wait for cycle detection to update
    // The domain model should now detect a cycle for this bidirectional edge
    // Wait for UI to update by checking the cycle count changes
    await page.waitForFunction(
      () => {
        // Look for either "Contains Cycles" text or cycle count > 0
        const cycleText = document.body.textContent
        return (
          cycleText?.includes('Contains Cycles') ||
          (cycleText?.match(/Cycles:\s*(\d+)/) &&
            parseInt(cycleText?.match(/Cycles:\s*(\d+)/)?.[1] || '0') > 0)
        )
      },
      { timeout: 10000 }
    )

    // Verify the topology panel shows "Contains Cycles"
    const containsCycles = page.locator('text=Contains Cycles')
    await expect(containsCycles).toBeVisible({ timeout: 5000 })
  })
})
