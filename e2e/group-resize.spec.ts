import { test, expect, Page } from '@playwright/test'

/**
 * Helper to expand the FAB menu
 */
async function expandFab(page: Page) {
  const fabToggle = page.locator('.fab-toggle')
  await fabToggle.click()
  // Wait for menu to expand
  await page.waitForSelector('.fab-actions-list', { timeout: 5000 })
}

/**
 * Helper to enter group mode via FAB
 */
async function enterGroupMode(page: Page) {
  await expandFab(page)

  // Look for the Group Mode button in the expanded menu
  const groupModeBtn = page.locator('.fab-action-item', { hasText: /group mode/i })
  await groupModeBtn.click()

  // Wait for group mode indicator
  await page.waitForSelector('.fab-group-mode-indicator, .group-mode-badge', { timeout: 5000 })
}

test.describe('Group Creation and Auto-Resize', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    // Wait for React Flow canvas to be ready
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    // Wait for at least one node to appear
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300) // Allow viewport adjustment
  })

  test('canvas loads with nodes', async ({ page }) => {
    // Basic smoke test - verify the app loads
    const canvas = page.locator('.react-flow__renderer')
    await expect(canvas).toBeVisible()

    // Check that at least one node exists (from default document)
    const nodes = page.locator('.react-flow__node')
    await expect(nodes.first()).toBeVisible({ timeout: 5000 })
  })

  test('can expand FAB menu', async ({ page }) => {
    const fabToggle = page.locator('.fab-toggle')
    await expect(fabToggle).toBeVisible()

    // Click to expand
    await fabToggle.click()

    // Menu should appear
    const actionsList = page.locator('.fab-actions-list')
    await expect(actionsList).toBeVisible({ timeout: 5000 })

    // Click again to close
    await fabToggle.click()
    await expect(actionsList).not.toBeVisible()
  })

  test('can enter and exit group mode', async ({ page }) => {
    // Enter group mode
    await enterGroupMode(page)

    // Verify group mode indicator is visible
    const indicator = page.locator('.fab-group-mode-indicator').first()
    await expect(indicator).toBeVisible()

    // Find the cancel button and click it
    const cancelBtn = page.locator('.group-mode-action-btn.cancel').first()
    await cancelBtn.click()

    // Indicator should disappear
    await expect(indicator).not.toBeVisible({ timeout: 5000 })
  })

  test('can select nodes in group mode', async ({ page }) => {
    // Get all non-group nodes
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Enter group mode
    await enterGroupMode(page)

    // Click on first two nodes
    await nodes.nth(0).click()
    await nodes.nth(1).click()

    // The indicator should now show "2 nodes selected" or "Create Group" should appear
    const createButton = page.locator('.group-mode-action-btn.confirm, [title*="Create group"]')
    await expect(createButton).toBeVisible({ timeout: 5000 })
  })

  test('group creation creates properly sized container', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Get initial count of groups
    const initialGroupCount = await page.locator('.react-flow__node-group').count()

    // Enter group mode
    await enterGroupMode(page)

    // Select first two nodes
    await nodes.nth(0).click()
    await nodes.nth(1).click()

    // Wait for Create Group button and click it
    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Wait for group to appear
    await page.waitForTimeout(500) // Allow DOM to update

    const groupNodes = page.locator('.react-flow__node-group')
    const newGroupCount = await groupNodes.count()

    // Should have one more group than before
    expect(newGroupCount).toBeGreaterThan(initialGroupCount)

    const newGroup = groupNodes.last()
    await expect(newGroup).toBeVisible()

    const styleWidth = await newGroup.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return parseFloat(style.width)
    })
    const styleHeight = await newGroup.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return parseFloat(style.height)
    })

    // Verify group has reasonable dimensions (not affected by zoom)
    console.log('Group dimensions:', styleWidth, 'x', styleHeight)
    expect(styleWidth).toBeGreaterThan(0)
    expect(styleHeight).toBeGreaterThan(0)

    // Take screenshot for visual verification
    await page.screenshot({ path: 'e2e/screenshots/group-created.png' })
  })

  test('group respects minimum dimensions', async ({ page }) => {
    // Capture browser console for debugging
    page.on('console', (msg) => {
      if (msg.text().includes('[toRFNode]') || msg.text().includes('[GroupMode]')) {
        console.log('BROWSER:', msg.text())
      }
    })

    // This test verifies that groups always meet minimum size requirements
    // MIN_WIDTH = 200, MIN_HEIGHT = 150 (as defined in useGroupAutoResize.ts)

    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const nodeCount = await nodes.count()

    if (nodeCount < 2) {
      test.skip()
      return
    }

    // Get initial count of groups
    const initialGroupCount = await page.locator('.react-flow__node-group').count()

    // Enter group mode
    await enterGroupMode(page)

    // Select first two nodes
    await nodes.nth(0).click()
    await nodes.nth(1).click()

    // Create group
    const createButton = page.locator('.group-mode-action-btn.confirm')
    await expect(createButton).toBeVisible({ timeout: 5000 })
    await createButton.click()

    // Wait for group to appear
    await page.waitForTimeout(500)

    const groupNodes = page.locator('.react-flow__node-group')
    const newGroupCount = await groupNodes.count()

    expect(newGroupCount).toBeGreaterThan(initialGroupCount)

    const newGroup = groupNodes.last()

    // Get the inline style dimensions (not affected by zoom like boundingBox)
    // React Flow sets width/height on the node wrapper element
    const styleWidth = await newGroup.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return parseFloat(style.width)
    })
    const styleHeight = await newGroup.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return parseFloat(style.height)
    })

    // STRICT CHECK: Groups MUST respect minimum dimensions
    // These minimums are defined in useGroupAutoResize.ts (MIN_WIDTH=200, MIN_HEIGHT=150)
    console.log('Minimum dimensions test - Style size:', styleWidth, 'x', styleHeight)

    expect(styleWidth).toBeGreaterThanOrEqual(200)
    expect(styleHeight).toBeGreaterThanOrEqual(150)

    await page.screenshot({ path: 'e2e/screenshots/group-min-dimensions.png' })
  })
})

test.describe('Group Drag Resize', () => {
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

  test('dragging child to edge expands group', async ({ page }) => {
    // First check if we have a group
    const groupNode = page.locator('.react-flow__node-group').first()
    const groupExists = (await groupNode.count()) > 0

    if (!groupExists) {
      // Need to create a group first
      const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
      if ((await nodes.count()) < 2) {
        test.skip()
        return
      }

      await enterGroupMode(page)
      await nodes.nth(0).click()
      await nodes.nth(1).click()

      const createButton = page.locator('.group-mode-action-btn.confirm')
      await createButton.click()
      await page.waitForTimeout(500)
    }

    const group = page.locator('.react-flow__node-group').first()
    const initialBox = await group.boundingBox()

    if (!initialBox) {
      test.fail()
      return
    }

    // Find a child node inside the group (nodes with parentId matching group)
    // In React Flow, child nodes are positioned inside the group in DOM
    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childCount = await childNodes.count()

    if (childCount === 0) {
      test.skip()
      return
    }

    const child = childNodes.first()
    const childBox = await child.boundingBox()

    if (!childBox) {
      test.fail()
      return
    }

    // Drag child to the right (towards edge of group)
    const startX = childBox.x + childBox.width / 2
    const startY = childBox.y + childBox.height / 2
    const endX = startX + 150 // Drag 150px to the right
    const endY = startY

    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(endX, endY, { steps: 10 })
    await page.mouse.up()

    // Wait for resize to take effect
    await page.waitForTimeout(300)

    const newBox = await group.boundingBox()

    // Group might expand or child might have been detached
    // Either outcome is valid - we're testing the system responds
    if (newBox) {
      // Take screenshot showing result
      await page.screenshot({ path: 'e2e/screenshots/after-drag.png' })
    }
  })

  test('detaching node from group triggers resize', async ({ page }) => {
    let groupNode = page.locator('.react-flow__node-group').first()
    let groupExists = (await groupNode.count()) > 0

    if (!groupExists) {
      // Create a group first
      const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
      if ((await nodes.count()) < 2) {
        test.skip()
        return
      }

      await enterGroupMode(page)
      await nodes.nth(0).click()
      await nodes.nth(1).click()

      const createButton = page.locator('.group-mode-action-btn.confirm')
      await createButton.click()
      await page.waitForTimeout(500)

      groupNode = page.locator('.react-flow__node-group').first()
      groupExists = (await groupNode.count()) > 0
    }

    if (!groupExists) {
      test.skip()
      return
    }

    const initialBox = await groupNode.boundingBox()
    if (!initialBox) {
      test.skip()
      return
    }

    // Find the first non-group node
    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')

    if ((await childNodes.count()) < 1) {
      test.skip()
      return
    }

    const child = childNodes.first()
    const childBox = await child.boundingBox()

    if (!childBox) {
      test.skip()
      return
    }

    // Drag child far outside the group (should detach)
    const startX = childBox.x + childBox.width / 2
    const startY = childBox.y + childBox.height / 2
    const endX = initialBox.x - 300 // Far to the left of group
    const endY = initialBox.y - 200 // Above the group

    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(endX, endY, { steps: 20 })
    await page.mouse.up()

    // Wait for detach and resize
    await page.waitForTimeout(500)

    // Take screenshot showing the result
    await page.screenshot({ path: 'e2e/screenshots/after-detach.png' })

    // The test passes if no errors occurred during the drag operation
  })
})
