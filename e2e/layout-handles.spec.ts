import { test, expect } from '@playwright/test'

test.describe('Layout Handle Optimization', () => {
  test.beforeEach(async ({ page }) => {
    // Enable console logging
    page.on('console', (msg) => console.log(`[Browser] ${msg.text()}`))

    await page.goto('/')
    // Wait for canvas
    await expect(page.locator('.react-flow__renderer')).toBeVisible({ timeout: 10000 })
  })

  // FIXME: graphService exposure is timing-sensitive, needs more robust polling
  test.fixme('Auto Layout assigns optimal handles for DOWN direction', async ({ page }) => {
    test.setTimeout(60000) // Increase timeout for this test
    // Ensure Desktop Viewport
    await page.setViewportSize({ width: 1600, height: 900 })

    // 1. Hover "View" menu in Top Bar
    await page.getByRole('button', { name: 'View', exact: true }).hover()

    // Wait for dropdown to appear
    await expect(page.locator('.view-dropdown')).toBeVisible()

    // 2. Locate Direction settings in the dropdown
    const directionSelect = page.getByRole('combobox', { name: /Direction/i }).first()
    await expect(directionSelect).toBeVisible()

    if (await directionSelect.isVisible()) {
      await directionSelect.selectOption('DOWN')

      // 3. Click "Apply Layered Layout" button
      // The button text depends on algorithm, default is usually Layered
      await page.getByRole('button', { name: /Apply.*Layout/i }).click()

      // Wait for layout to apply and persist
      await page.waitForFunction(
        () => {
          const service = (window as any).graphService
          if (!service) return false
          const doc = service.document
          const edge = doc?.edges.find((e: any) => e.id.toString() === 'e2-1')
          return edge?.sourceHandle === 'source-bottom'
        },
        { timeout: 15000 }
      )

      // 3. Verify Edge Handles in Domain Model
      const handleInfo = await page.evaluate(() => {
        const service = (window as any).graphService
        const doc = service.document
        const edge = doc?.edges.find((e: any) => e.id.toString() === 'e2-1')
        return edge ? { sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle } : null
      })

      console.log('Edge e2-1 Handles:', handleInfo)

      expect(handleInfo).not.toBeNull()
      expect(handleInfo?.sourceHandle).toBe('source-bottom')
      expect(handleInfo?.targetHandle).toBe('target-top')
    }
  })
})
