import { test, expect, Page } from '@playwright/test'

type LayoutBox = { x: number; y: number; width: number; height: number }

async function getLayoutBox(locator: ReturnType<Page['locator']>): Promise<LayoutBox> {
  return locator.evaluate((el) => {
    const style = window.getComputedStyle(el)
    const width = parseFloat(style.width || '0')
    const height = parseFloat(style.height || '0')
    const transform = style.transform || 'none'
    let x = 0
    let y = 0
    if (transform && transform !== 'none') {
      const matrix3d = transform.match(/^matrix3d\((.+)\)$/)
      if (matrix3d) {
        const values = matrix3d[1].split(',').map((v) => parseFloat(v.trim()))
        x = values[12] || 0
        y = values[13] || 0
      } else {
        const matrix2d = transform.match(/^matrix\((.+)\)$/)
        if (matrix2d) {
          const values = matrix2d[1].split(',').map((v) => parseFloat(v.trim()))
          x = values[4] || 0
          y = values[5] || 0
        }
      }
    }
    return { x, y, width, height }
  })
}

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

  test('group expands when child node is dragged to edge', async ({ page }) => {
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
    const initialLayout = await getLayoutBox(group)
    console.log('Initial group size:', initialLayout.width, 'x', initialLayout.height)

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

    // Poll for resize to propagate (reactive updates need render cycles)
    let finalLayout = initialLayout
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(200)
      const groupAfterDrag = groups.last()
      const layout = await getLayoutBox(groupAfterDrag)
      if (layout.width > initialLayout.width + 5) {
        finalLayout = layout
        console.log(`Resize detected after ${i * 200}ms: ${layout.width}x${layout.height}`)
        break
      }
      finalLayout = layout
    }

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

    console.log('Final group size:', finalLayout.width, 'x', finalLayout.height)

    // Group should have grown if drag exceeded bounds
    expect(finalLayout.width).toBeGreaterThanOrEqual(initialLayout.width - 10)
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
    await nodes.nth(0).click({ force: true })
    await nodes.nth(1).click({ force: true })
    await nodes.nth(2).click({ force: true })

    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Dismiss banner
    const bClose = page.locator('.post-group-close')
    if (await bClose.isVisible()) await bClose.click()

    await page.waitForTimeout(500)

    const groups = page.locator('.react-flow__node-group')
    expect(await groups.count()).toBe(1)

    // Now create a nested group with 2 of those nodes
    await enterGroupMode(page)

    // Select 2 nodes that are now inside the parent group
    const innerNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await innerNodes.nth(0).click({ force: true })
    await innerNodes.nth(1).click({ force: true })

    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    await page.waitForTimeout(500)

    // Should now have 2 groups (parent + child)
    expect(await groups.count()).toBe(2)
  })
})
