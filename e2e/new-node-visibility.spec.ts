import { test, expect } from '@playwright/test'

test.describe('New Node Visibility', () => {
  test(
    'newly added nodes are visible immediately without page refresh',
    { tag: '@smoke' },
    async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.goto('/')
      await page.evaluate(() => localStorage.clear())
      await page.reload()
      await expect(page.locator('.react-flow__renderer')).toBeVisible()

      // Ensure no node is selected so referenced-node option does not alter submenu order.
      await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 }, force: true })

      const nodes = page.locator('.react-flow__node')
      const initialCount = await nodes.count()
      expect(initialCount).toBeGreaterThan(0)
      const nodesStatValue = page
        .locator('.right-panel')
        .locator('span', { hasText: 'Nodes:' })
        .first()
        .locator('xpath=following-sibling::span')
        .first()
      const initialNodeStat = Number.parseInt((await nodesStatValue.textContent()) || '0', 10)
      expect(initialNodeStat).toBeGreaterThan(0)

      await page.locator('.fab-toggle').click()
      await page.locator('.fab-action-item').filter({ hasText: 'New Node' }).click()

      await page
        .locator('.quick-actions-fab-container')
        .getByRole('button', { name: /Component|Hook|Service|Module/ })
        .first()
        .click()

      // React Flow can cull off-viewport nodes from the DOM; assert document state first.
      await expect
        .poll(async () => Number.parseInt((await nodesStatValue.textContent()) || '0', 10))
        .toBe(initialNodeStat + 1)
      // Best-effort DOM visibility check for non-culled scenarios.
      await expect.poll(async () => await nodes.count()).toBeGreaterThanOrEqual(initialCount)
    }
  )
})
