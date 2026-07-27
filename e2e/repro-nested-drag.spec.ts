import { test, expect, Locator, Page } from '@playwright/test'

async function findExposedPoint(locator: Locator): Promise<{ x: number; y: number }> {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    const ratios = [0.1, 0.3, 0.5, 0.7, 0.9]

    for (const yRatio of [0.25, 0.5, 0.75]) {
      for (const xRatio of ratios) {
        const point = {
          x: rect.left + rect.width * xRatio,
          y: rect.top + rect.height * yRatio,
        }
        const hit = document.elementFromPoint(point.x, point.y)
        if (hit && (hit === element || element.contains(hit))) return point
      }
    }

    throw new Error('Group drag handle has no exposed pointer target')
  })
}

test.describe('Nested Group Interaction', () => {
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

  async function enterGroupMode(page: Page) {
    // Dismiss post-group banner if visible
    const closeBanner = page.locator('.post-group-close')
    if (await closeBanner.isVisible()) {
      await closeBanner.click()
    }

    const fabToggle = page.locator('.fab-toggle')
    const actionsList = page.locator('.fab-actions-list')

    const isExpanded = (await fabToggle.getAttribute('aria-label')) === 'Close'
    if (!isExpanded) {
      await fabToggle.click()
      await expect(actionsList).toBeVisible({ timeout: 5000 })
    }

    // Look for ANY group related button (Group Mode or Group Selection)
    const groupBtn = page.locator('.fab-action-item').filter({ hasText: /group/i })
    await groupBtn.first().click()

    await page.waitForSelector('.fab-group-mode-indicator, .group-mode-badge', { timeout: 5000 })
  }

  test('should allow dragging a nested group', async ({ page }) => {
    // Use existing demo nodes instead of trying to create via dblclick
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 4) {
      test.skip()
      return
    }

    const nodeIds = await nodes.evaluateAll((elements) =>
      elements.slice(0, 4).map((element) => {
        const nodeId = element.getAttribute('data-id')
        if (!nodeId) throw new Error('React Flow node is missing its data-id')
        return nodeId
      })
    )
    const nodeById = (nodeId: string) =>
      page.locator(`.react-flow__node[data-id="${nodeId.replaceAll('"', '\\"')}"]`)
    const groupModeStatus = page.locator('.fab-group-mode-indicator .group-mode-text')

    // 1. Create Parent Group with 4 nodes
    await enterGroupMode(page)
    for (const nodeId of nodeIds) {
      await nodeById(nodeId).click({ force: true })
    }
    await expect(groupModeStatus).toHaveText('4 nodes selected')

    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Dismiss banner
    const bannerClose = page.locator('.post-group-close')
    if (await bannerClose.isVisible()) await bannerClose.click()

    await page.waitForTimeout(500)

    const groups = page.locator('.react-flow__node-group')
    expect(await groups.count()).toBe(1)

    const parentGroup = groups.first()

    // 2. Create nested Child Group with 2 of the nodes
    await page.locator('.react-flow__pane').click({ position: { x: 10, y: 10 } })
    await expect(page.locator('.react-flow__node.selected')).toHaveCount(0)
    await enterGroupMode(page)

    // React Flow can reorder nodes while reparenting them, so select by stable identity.
    await nodeById(nodeIds[0]).click({ force: true })
    await nodeById(nodeIds[1]).click({ force: true })
    await expect(groupModeStatus).toHaveText('2 nodes selected')

    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    if (await bannerClose.isVisible()) await bannerClose.click()

    await page.waitForTimeout(500)

    // Should now have 2 groups (parent + nested child)
    const groupCount = await groups.count()
    expect(groupCount).toBe(2)

    const childGroup = groups.last()
    await expect(childGroup).toBeVisible()

    // 3. Drag Child Group within Parent
    const childHeader = childGroup.locator('.group-drag-handle')
    const childBoxBefore = await childGroup.boundingBox()
    if (!childBoxBefore) throw new Error('Child group not found')

    const dragStart = await findExposedPoint(childHeader)
    await page.mouse.move(dragStart.x, dragStart.y)
    await page.mouse.down()
    await page.mouse.move(dragStart.x + 50, dragStart.y + 30, { steps: 10 })
    await page.mouse.up()

    await page.waitForTimeout(500)

    const childBoxAfter = await childGroup.boundingBox()
    if (!childBoxAfter) throw new Error('Child group not found after move')

    // Expect position to have changed
    // Allow for small tolerance in case of snapping
    const moved =
      Math.abs(childBoxAfter.x - childBoxBefore.x) > 5 ||
      Math.abs(childBoxAfter.y - childBoxBefore.y) > 5
    expect(moved).toBe(true)
  })
})
