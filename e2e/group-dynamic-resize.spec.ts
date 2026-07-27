import { test, expect, Page } from '@playwright/test'

/**
 * Helper to expand the FAB menu
 */
async function expandFab(page: Page) {
  const fabToggle = page.locator('.fab-toggle')
  await fabToggle.click()
  await page.waitForSelector('.fab-actions-list', { timeout: 5000 })
}

/**
 * Helper to enter group mode via FAB
 */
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

async function selectFirstGroupCandidates(page: Page, count: number) {
  const candidates = page.locator('.react-flow__node:not(.react-flow__node-group)')
  const nodeIds = await candidates.evaluateAll((elements, requestedCount) => {
    return elements
      .slice(0, requestedCount)
      .map((element) => element.getAttribute('data-id'))
      .filter((id): id is string => Boolean(id))
  }, count)

  if (nodeIds.length !== count) {
    throw new Error(`Expected ${count} group candidates, found ${nodeIds.length}`)
  }

  for (const nodeId of nodeIds) {
    const node = page.locator(
      `.react-flow__node:not(.react-flow__node-group)[data-id=${JSON.stringify(nodeId)}]`
    )
    await node.click({ force: true })
    await expect(node).toHaveClass(/selected/)
  }
}

test.describe('Group Dynamic Resize', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    const fitBtn = page.locator('.react-flow__controls-fitview')
    if (await fitBtn.count()) {
      await fitBtn.first().click({ force: true })
      await page.waitForTimeout(300)
    }
  })

  test('group remains stable when child node is dragged near edge', async ({ page }) => {
    // Capture console logs
    page.on('console', (msg) => {
      if (msg.text().includes('[Group') || msg.text().includes('Resize')) {
        console.log('[Browser]', msg.text())
      }
    })

    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Enter group mode and select nodes
    await enterGroupMode(page)
    await nodes.nth(0).click({ force: true })
    await nodes.nth(1).click({ force: true })

    // Create group
    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // ALWAYS dismiss banner after group creation
    const bannerClose = page.locator('.post-group-close')
    if (await bannerClose.isVisible()) {
      await bannerClose.click()
    }

    // Wait for group creation
    await page.waitForTimeout(500)

    const groups = page.locator('.react-flow__node-group')
    const groupCount = await groups.count()
    console.log('Groups after creation:', groupCount)

    if (groupCount === 0) {
      console.log('No groups created!')
      test.fail()
      return
    }

    const group = groups.last()
    await expect(group).toBeVisible()

    // Get initial group dimensions
    const initialBox = await group.boundingBox()
    if (!initialBox) {
      test.fail()
      return
    }
    console.log('Initial group size:', initialBox.width, 'x', initialBox.height)

    // Find a child node inside the group
    const childNode = nodes.first()
    const childBox = await childNode.boundingBox()
    if (!childBox) {
      console.log('Child node not found')
      test.fail()
      return
    }

    // Drag the child node just a bit to the right (NOT outside the group)
    // This should trigger resize but not detachment
    const startX = childBox.x + childBox.width / 2
    const startY = childBox.y + childBox.height / 2
    const dragDistance = 50 // Small drag to avoid leaving group

    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX + dragDistance, startY, { steps: 10 })
    await page.mouse.up()

    // Wait for reactive updates to settle.
    await page.waitForTimeout(600)

    // Check if group still exists
    const groupsAfterDrag = await groups.count()
    console.log('Groups after drag:', groupsAfterDrag)

    if (groupsAfterDrag === 0) {
      console.log('ERROR: Group disappeared after drag!')
      // This is the bug - log for debugging
      await page.screenshot({ path: 'e2e/screenshots/group-disappeared.png' })
      test.fail()
      return
    }

    const finalBox = await group.boundingBox()
    expect(finalBox).toBeTruthy()
    console.log('Final group size:', finalBox!.width, 'x', finalBox!.height)

    // Drag should move the child and keep the group in a valid rendered state.
    const childBoxAfter = await childNode.boundingBox()
    expect(childBoxAfter).toBeTruthy()
    expect(childBoxAfter!.x).toBeGreaterThan(childBox.x + 10)
    expect(finalBox!.width).toBeGreaterThan(25)
    expect(finalBox!.height).toBeGreaterThan(20)
  })

  test('nested group creation preserves hierarchy', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 3) {
      test.skip()
      return
    }

    // Create first group with 3 nodes
    await enterGroupMode(page)
    await selectFirstGroupCandidates(page, 3)

    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Dismiss banner
    const bClose = page.locator('.post-group-close')
    if (await bClose.isVisible()) await bClose.click()

    const groups = page.locator('.react-flow__node-group')
    await expect(groups).toHaveCount(1)

    // Now create a nested group with 2 of those nodes
    await enterGroupMode(page)

    // Capture stable IDs before each selection mutates the live node collection.
    await selectFirstGroupCandidates(page, 2)

    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Should now have 2 groups (parent + child)
    await expect(groups).toHaveCount(2)
  })
})
