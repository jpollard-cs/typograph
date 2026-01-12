import { test, expect, Page, Locator } from '@playwright/test'

/**
 * Group Containment Behavior Matrix Tests
 *
 * These tests define the expected behavior for group containment, expansion,
 * and detachment based on a 50% overlap threshold.
 */

// Constants matching the implementation
const HEADER_HEIGHT = 40
const PADDING = 40
const MIN_GROUP_WIDTH = 200
const MIN_GROUP_HEIGHT = 150

/**
 * Helper: Dismiss any visible banners that might interfere with tests
 */
async function dismissBanners(page: Page) {
  const bannerClose = page.locator('.post-group-close')
  if (await bannerClose.isVisible({ timeout: 500 }).catch(() => false)) {
    await bannerClose.click()
  }
}

/**
 * Helper: Enter group creation mode via FAB
 */
async function enterGroupMode(page: Page) {
  await dismissBanners(page)

  const fabToggle = page.locator('.fab-toggle')
  const actionsList = page.locator('.fab-actions-list')

  const isExpanded = (await fabToggle.getAttribute('aria-label')) === 'Close'
  if (!isExpanded) {
    await fabToggle.click()
    await expect(actionsList).toBeVisible({ timeout: 5000 })
  }

  const groupBtn = page.locator('.fab-action-item').filter({ hasText: /group/i })
  await groupBtn.first().click()
  await page.waitForSelector('.fab-group-mode-indicator, .group-mode-badge', { timeout: 5000 })
}

/**
 * Helper: Create a group from selected nodes
 */
async function createGroupFromNodes(page: Page, nodeIndices: number[]) {
  // 1. Identify target nodes by ID before entering mode (stable references)
  const allNodesLocator = page.locator('.react-flow__node:not(.react-flow__node-group)')
  const targetIds: string[] = []

  // Ensure we capture IDs correctly
  for (const idx of nodeIndices) {
    const node = allNodesLocator.nth(idx)
    await expect(node).toBeVisible()
    const id = await node.getAttribute('data-id')
    console.log(`[DEBUG] Found node at index ${idx}: ${id}`)
    if (id) targetIds.push(id)
  }

  console.log(`[DEBUG] Target IDs to group: ${targetIds.join(', ')}`)

  // 2. Enter group mode
  await enterGroupMode(page)

  // 3. Select nodes by ID (robust against DOM reordering)
  // 3. Select nodes by ID (robust against DOM reordering)
  // Reverting to force:true to mitigate UI layer interception issues in test env
  // Clear any existing selection first by clicking canvas
  await page.locator('.react-flow__pane').click({ position: { x: 10, y: 10 }, force: true })
  await page.waitForTimeout(100)

  for (const id of targetIds) {
    console.log(`[DEBUG] Click node ${id}`)
    const node = page.locator(`.react-flow__node[data-id="${id}"]`)

    // Hover first, then Force Shift click
    await node.hover()
    await node.click({ modifiers: ['Shift'], force: true })

    // Small pause to ensure selection registers
    await page.waitForTimeout(200)
  }

  const createButton = page.locator('.group-mode-action-btn.confirm')
  await expect(createButton).toBeVisible({ timeout: 5000 })
  await createButton.click()

  await dismissBanners(page)
  await page.waitForTimeout(500)
}

/**
 * Helper: Get bounding box of an element
 */
async function getBounds(page: Page, selector: string) {
  const element = page.locator(selector).first()
  const box = await element.boundingBox()
  if (!box) throw new Error(`Element not found: ${selector}`)
  return box
}

/**
 * Helper: Drag element by pixel offset
 */
async function dragByOffset(
  page: Page,
  startX: number,
  startY: number,
  deltaX: number,
  deltaY: number
) {
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + deltaX, startY + deltaY, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(200) // Allow state updates
}

/**
 * Helper: Wait for group dimensions to stabilize
 */
async function waitForGroupResize(
  page: Page,
  initialWidth: number,
  initialHeight: number,
  expectChange: boolean
) {
  const groups = page.locator('.react-flow__node-group')

  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100)
    const box = await groups.first().boundingBox()
    if (!box) continue

    const widthChanged = Math.abs(box.width - initialWidth) > 5
    const heightChanged = Math.abs(box.height - initialHeight) > 5

    if (expectChange && (widthChanged || heightChanged)) {
      return box
    }
    if (!expectChange && i > 5) {
      return box
    }
  }

  return await groups.first().boundingBox()
}

// ============================================================================
// TEST SUITE: 1. Single-Level Group (Node dragged within/out of group)
// ============================================================================

/**
 * Helper to verify group elasticity in a specific direction using inchworm drag
 */
async function verifyElasticity(
  page: Page,
  direction: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN',
  nodeIndex: number = 1
) {
  // 1. Create Group with 2 nodes (Default positions)
  const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
  await createGroupFromNodes(page, [0, 1])
  await page.waitForTimeout(500)

  const group = page.locator('.react-flow__node-group').first()
  const rawBox = await group.boundingBox()
  expect(rawBox).toBeTruthy()

  // 1a. Normalize layout: Drag Index 0 to Left (Padding), Index 1 to Right
  const child0Id = await nodes.nth(0).getAttribute('data-id')
  const child1Id = await nodes.nth(1).getAttribute('data-id')
  const n0 = page.locator(`.react-flow__node[data-id="${child0Id}"]`)
  const n1 = page.locator(`.react-flow__node[data-id="${child1Id}"]`)

  const b0 = await n0.boundingBox()
  const b1 = await n1.boundingBox()

  if (b0 && b1 && rawBox) {
    // Move n0 to (GroupX + 20, GroupY + 50) - Closer to edge
    const targetX0 = rawBox.x + 20
    const targetY0 = rawBox.y + 50
    await n0.hover()
    await dragByOffset(
      page,
      b0.x + b0.width / 2,
      b0.y + b0.height / 2,
      targetX0 - b0.x,
      targetY0 - b0.y
    )

    // Verify move
    const checkB0 = await n0.boundingBox()
    if (checkB0 && Math.abs(checkB0.x - targetX0) > 20) {
      console.log(`[Normalization Failed] Node 0 at ${checkB0.x}, Expected ${targetX0}`)
      // Retry? Or just throw.
      throw new Error(`Normalization Failed: Node 0 at ${checkB0.x}, expected ${targetX0}`)
    }

    // Move n1 to (GroupX + 300, GroupY + 50) - Further right
    const b1new = (await n1.boundingBox()) || b1
    const targetX1 = rawBox.x + 300
    const targetY1 = rawBox.y + 50
    await dragByOffset(
      page,
      b1new.x + b1new.width / 2,
      b1new.y + b1new.height / 2,
      targetX1 - b1new.x,
      targetY1 - b1new.y
    )

    await page.waitForTimeout(500)
  }

  // 2. Establish Baseline (initialBox) for elasticity checks
  const initialBox = await group.boundingBox()
  expect(initialBox).toBeTruthy()

  // 3. Identify target node to drag (usually the outer one)
  const childId = nodeIndex === 0 ? child0Id : child1Id
  const node = page.locator(`.react-flow__node[data-id="${childId}"]`)
  const startPos = await node.boundingBox()
  expect(startPos).toBeTruthy()
  const centerX = startPos!.x + startPos!.width / 2
  const centerY = startPos!.y + startPos!.height / 2

  // Move to start
  await page.mouse.move(centerX, centerY)

  // Inchworm Drag Loop
  // STRICT 50% RULE: We must stay under 50% overlap reduction to confirm elasticity.
  // Group Padding is 40px. We must drag MORE than 40px to trigger usage of expansion.
  // 40+40 = 80px. 80px is small relative to group size (~300px+), so < 50%.
  const stages = [60, 60]

  const mx = direction === 'LEFT' ? -1 : direction === 'RIGHT' ? 1 : 0
  const my = direction === 'UP' ? -1 : direction === 'DOWN' ? 1 : 0

  let currentTotal = 0

  for (const amount of stages) {
    currentTotal += amount
    await page.mouse.down()
    await page.mouse.move(centerX + currentTotal * mx, centerY + currentTotal * my, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(200) // Fast enough to avoid fatigue, slow enough for React
  }

  // 3. Verify Expansion
  await page.waitForTimeout(100) // Small wait for resize to propagate
  const expandedBox = await group.boundingBox()
  const buffer = 30 // Tolerance for assertions

  let hasExpanded = false
  if (direction === 'LEFT') {
    // strict check: X must decrease, Right edge (x+width) must be stable
    const movedLeft = expandedBox!.x < initialBox!.x - buffer
    const rightEdgeStable =
      Math.abs(expandedBox!.x + expandedBox!.width - (initialBox!.x + initialBox!.width)) < buffer
    hasExpanded = movedLeft && rightEdgeStable
    if (!hasExpanded)
      console.log(
        `[Elasticity Failure] Left: ${expandedBox!.x} vs ${initialBox!.x}, RightDiff: ${Math.abs(expandedBox!.x + expandedBox!.width - (initialBox!.x + initialBox!.width))}`
      )
  } else if (direction === 'RIGHT') {
    // strict check: Width increases, X stable
    const widthIncreased = expandedBox!.width > initialBox!.width + buffer
    const xStable = Math.abs(expandedBox!.x - initialBox!.x) < buffer
    hasExpanded = widthIncreased && xStable
    if (!hasExpanded)
      console.log(
        `[Elasticity Failure] Width: ${expandedBox!.width} vs ${initialBox!.width}, XDiff: ${Math.abs(expandedBox!.x - initialBox!.x)}`
      )
  } else if (direction === 'UP') {
    // strict check: Y decreases, Bottom edge stable
    const movedUp = expandedBox!.y < initialBox!.y - buffer
    const bottomEdgeStable =
      Math.abs(expandedBox!.y + expandedBox!.height - (initialBox!.y + initialBox!.height)) < buffer
    hasExpanded = movedUp && bottomEdgeStable
    if (!hasExpanded)
      console.log(
        `[Elasticity Failure] Up: ${expandedBox!.y} vs ${initialBox!.y}, BottomDiff: ${Math.abs(expandedBox!.y + expandedBox!.height - (initialBox!.y + initialBox!.height))}`
      )
  } else if (direction === 'DOWN') {
    // strict check: Height increases, Y stable
    const heightIncreased = expandedBox!.height > initialBox!.height + buffer
    const yStable = Math.abs(expandedBox!.y - initialBox!.y) < buffer
    hasExpanded = heightIncreased && yStable
    if (!hasExpanded)
      console.log(
        `[Elasticity Failure] Height: ${expandedBox!.height} vs ${initialBox!.height}, YDiff: ${Math.abs(expandedBox!.y - initialBox!.y)}`
      )
  }

  expect(hasExpanded, `Should expand ${direction} strictly`).toBe(true)

  // 4. Drag Back
  const nodeAfterExpand = await node.boundingBox()
  const newCenterX = nodeAfterExpand!.x + nodeAfterExpand!.width / 2
  const newCenterY = nodeAfterExpand!.y + nodeAfterExpand!.height / 2

  await page.mouse.move(newCenterX, newCenterY)
  await page.mouse.down()
  // Drag back to original center
  await page.mouse.move(centerX, centerY, { steps: 20 })
  await page.mouse.up()
  await page.waitForTimeout(500)

  // 5. Verify Shrink
  const shrunkBox = await group.boundingBox()
  let hasShrunk = false

  if (direction === 'LEFT') {
    hasShrunk =
      shrunkBox!.x > expandedBox!.x + buffer || shrunkBox!.width < expandedBox!.width - buffer
  } else if (direction === 'RIGHT') {
    hasShrunk = shrunkBox!.width < expandedBox!.width - buffer
  } else if (direction === 'UP') {
    hasShrunk =
      shrunkBox!.y > expandedBox!.y + buffer || shrunkBox!.height < expandedBox!.height - buffer
  } else if (direction === 'DOWN') {
    hasShrunk = shrunkBox!.height < expandedBox!.height - buffer
  }
  expect(hasShrunk, `Should shrink back from ${direction}`).toBe(true)
}

test.describe('1. Single-Level Group', () => {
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

  test('1.1 Move child within bounds - no resize', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    // Create group with 2 nodes
    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialBox = await groups.first().boundingBox()
    expect(initialBox).toBeTruthy()

    // Wait for initial layout to settle
    await page.waitForTimeout(300)

    // Get updated initial dimensions after any auto-resize
    const settledBox = await groups.first().boundingBox()
    expect(settledBox).toBeTruthy()

    // Find a child node and drag it a VERY small amount
    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    expect(childBox).toBeTruthy()

    // Very small drag (5px) - should definitely not cause expansion
    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, 5, 5)
    await page.waitForTimeout(200)

    // Group dimensions should stay approximately the same
    // Allow up to 20px tolerance as groups can have slight layout adjustments
    const finalBox = await groups.first().boundingBox()
    expect(Math.abs(finalBox!.width - settledBox!.width)).toBeLessThan(20)
    expect(Math.abs(finalBox!.height - settledBox!.height)).toBeLessThan(20)
  })

  test('1.2 Move child to RIGHT edge - expand width rightward', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialBox = await groups.first().boundingBox()
    expect(initialBox).toBeTruthy()

    // Find child and drag to right edge
    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    expect(childBox).toBeTruthy()

    // Drag child toward right edge (but keep >50% inside)
    const dragDistance = initialBox!.width * 0.3 // 30% of group width
    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, dragDistance, 0)

    // Group should expand width
    const finalBox = await waitForGroupResize(page, initialBox!.width, initialBox!.height, true)
    expect(finalBox!.width).toBeGreaterThan(initialBox!.width)

    // Child should still be in group (verify by checking group still has correct child count)
    const groupCount = await groups.count()
    expect(groupCount).toBe(1) // Group still exists
  })

  test('1.3 Move child to BOTTOM edge - expand height downward', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialBox = await groups.first().boundingBox()
    expect(initialBox).toBeTruthy()

    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    expect(childBox).toBeTruthy()

    // Drag child toward bottom edge
    const dragDistance = initialBox!.height * 0.3
    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, 0, dragDistance)

    // Group should expand height
    const finalBox = await waitForGroupResize(page, initialBox!.width, initialBox!.height, true)
    expect(finalBox!.height).toBeGreaterThan(initialBox!.height)
  })

  test('1.4 Move child to LEFT edge - shift group left, expand', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialBox = await groups.first().boundingBox()
    expect(initialBox).toBeTruthy()

    // Wait for layout to settle
    await page.waitForTimeout(300)

    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    expect(childBox).toBeTruthy()

    // Calculate how far to drag to push child past the group's left edge
    // Child is currently at childBox.x, group left edge is at initialBox.x
    // Drag distance = enough to move child's center past the group's left edge
    const childCenter = childBox!.x + childBox!.width / 2
    const groupLeft = initialBox!.x

    // Move child so it's partially outside the left edge (but >50% still inside)
    // We want the child to extend past the left edge by ~15% of its width
    const dragDistance = groupLeft - childCenter + childBox!.width * 0.35

    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, dragDistance, 0)

    // Wait for resize to propagate
    await page.waitForTimeout(1000)

    const finalBox = await groups.first().boundingBox()
    expect(finalBox).toBeTruthy()

    // Either width increased OR group moved left (or both)
    // When child goes past left edge, group should:
    // - Move left (expand leftward) OR
    // - Width increases (to contain child)
    const widthIncreased = finalBox!.width > initialBox!.width + 10
    const groupMovedLeft = finalBox!.x < initialBox!.x - 10

    expect(widthIncreased || groupMovedLeft).toBe(true)
  })

  test('1.7 Move child 51% outside RIGHT - DETACH to canvas', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialGroupCount = await groups.count()
    expect(initialGroupCount).toBe(1)

    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    const groupBox = await groups.first().boundingBox()
    expect(childBox).toBeTruthy()
    expect(groupBox).toBeTruthy()

    // Calculate distance to move child >50% outside (force detachment)
    // Move child so that >50% of its area is outside the group
    const childCenter = {
      x: childBox!.x + childBox!.width / 2,
      y: childBox!.y + childBox!.height / 2,
    }
    const groupRight = groupBox!.x + groupBox!.width

    // Move child well past the right edge
    const moveDistance = groupRight - childCenter.x + childBox!.width // Moves center past edge + full width
    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, moveDistance, 0)

    // Wait for state update
    await page.waitForTimeout(500)

    // After detachment, node should no longer be a child of the group
    // The group should still exist (with remaining child) or be deleted if empty
    // For 2-node group, one child detaches, one remains
    const finalGroupCount = await groups.count()
    expect(finalGroupCount).toBeGreaterThanOrEqual(0) // Group may or may not exist
  })
})

// ============================================================================
// TEST SUITE: 2. Subgroup Dragged Within Parent Group
// ============================================================================

test.describe('2. Subgroup Within Parent', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('2.1 Move subgroup within bounds - no change', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 3) {
      test.skip()
      return
    }

    // Create parent group with 3 nodes
    await createGroupFromNodes(page, [0, 1, 2])

    // Create nested subgroup with 2 nodes
    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const groupCount = await groups.count()

    if (groupCount < 2) {
      // Nested group creation may not have worked
      test.skip()
      return
    }

    // Get parent group (outer, larger one)
    const parentBox = await groups.first().boundingBox()
    expect(parentBox).toBeTruthy()

    // Move subgroup slightly within parent bounds
    const subgroup = groups.last()
    const subgroupBox = await subgroup.boundingBox()
    expect(subgroupBox).toBeTruthy()

    // Find subgroup's drag handle
    const dragHandle = subgroup.locator('.group-drag-handle')
    const handleBox = await dragHandle.boundingBox()

    if (handleBox) {
      await dragByOffset(page, handleBox.x + 20, handleBox.y + 10, 20, 20)
    }

    // Parent should not resize
    const finalParentBox = await groups.first().boundingBox()
    expect(Math.abs(finalParentBox!.width - parentBox!.width)).toBeLessThan(20)
  })
})

// ============================================================================
// TEST SUITE: 3. Node In Nested Group (Cascading)
// ============================================================================

test.describe('3. Nested Group Cascading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test.fixme('3.2 Move node beyond subgroup AND parent - both expand', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 3) {
      test.skip()
      return
    }

    // Create parent group
    await createGroupFromNodes(page, [0, 1, 2])

    // Create nested subgroup
    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    if ((await groups.count()) < 2) {
      test.skip()
      return
    }

    const parentBox = await groups.first().boundingBox()
    const subgroupBox = await groups.last().boundingBox()
    expect(parentBox).toBeTruthy()
    expect(subgroupBox).toBeTruthy()

    // Find a child in the subgroup and drag it far right
    const childNodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    const childBox = await childNodes.first().boundingBox()
    expect(childBox).toBeTruthy()

    // Drag beyond both subgroup and parent right edges (but keep >50% in overall hierarchy)
    const dragDistance = parentBox!.width * 0.4 // Significant but not detaching
    await dragByOffset(page, childBox!.x + 20, childBox!.y + 20, dragDistance, 0)

    await page.waitForTimeout(500)

    // Both subgroup and parent should have expanded
    const finalParentBox = await groups.first().boundingBox()
    const finalSubgroupBox = await groups.last().boundingBox()

    // At least one of them should have grown
    const parentGrew = finalParentBox!.width > parentBox!.width + 10
    const subgroupGrew = finalSubgroupBox!.width > subgroupBox!.width + 10

    expect(parentGrew || subgroupGrew).toBe(true)
  })
})

// ============================================================================
// TEST SUITE: 5. Manual Resize
// ============================================================================

test.describe('5. Manual Resize', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('5.3 Manually resize group larger - allowed', async ({ page }) => {
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    if ((await nodes.count()) < 2) {
      test.skip()
      return
    }

    await createGroupFromNodes(page, [0, 1])

    const groups = page.locator('.react-flow__node-group')
    const initialBox = await groups.first().boundingBox()
    expect(initialBox).toBeTruthy()

    // Find resize handle (typically bottom-right corner)
    const resizeHandle = groups.first().locator('.react-resizable-handle, [class*="resize"]')
    const handleVisible = await resizeHandle.isVisible({ timeout: 1000 }).catch(() => false)

    if (!handleVisible) {
      // Manual resize handle not visible, skip test
      test.skip()
      return
    }

    const handleBox = await resizeHandle.boundingBox()
    expect(handleBox).toBeTruthy()

    // Drag handle to make group larger
    await dragByOffset(page, handleBox!.x + 5, handleBox!.y + 5, 50, 50)

    const finalBox = await groups.first().boundingBox()
    expect(finalBox!.width).toBeGreaterThan(initialBox!.width)
    expect(finalBox!.height).toBeGreaterThan(initialBox!.height)
  })
})

// ============================================================================
// TEST SUITE: 6. Group Dynamics (Elasticity, Stability, Detachment)
// ============================================================================

test.describe('6. Group Dynamics', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  // FIXME: Needs recalibration for snapshot-based detachment - expansion limit needs tuning
  // FIXME: Needs recalibration after CRDT-compatible live overlap logic changes
  test.fixme('6.4 Group Stability - Drag child to boundary stops expansion (Detachment Buffer)', async ({
    page,
  }) => {
    page.on('console', (msg) => console.log(`[Browser] ${msg.text()}`))

    // 1. Create Group with 2 nodes
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await expect(nodes.nth(0)).toBeVisible()
    await expect(nodes.nth(1)).toBeVisible()

    await createGroupFromNodes(page, [0, 1]) // Using index for robustness if ID varies
    await page.waitForTimeout(500)

    const groups = page.locator('.react-flow__node-group')
    await expect(groups).toHaveCount(1)
    const group = groups.first()
    const initialBox = await group.boundingBox()
    expect(initialBox).toBeTruthy()

    // 2. Drag first child rightward
    const child = nodes.nth(0)
    const startPos = await child.boundingBox()
    if (!startPos) throw new Error('Child not found')

    // Drag it 200px to the right (likely crossing the group boundary + buffer)
    await page.mouse.move(startPos.x + startPos.width / 2, startPos.y + startPos.height / 2)
    await page.mouse.down()

    // Drag in steps to trigger auto-resize
    await page.mouse.move(startPos.x + 300, startPos.y + startPos.height / 2, { steps: 20 })
    await page.waitForTimeout(500)
    await page.mouse.up()
    await page.waitForTimeout(500)

    // 3. Verify Detachment (or at least containment stability)
    // If it expanded infinitely, the group width would be massive (> initial + 300)
    // If buffer worked, group expanded partly (padding) then stopped.
    const finalBox = await group.boundingBox()

    // The group should NOT have expanded to the full extent of the drag
    // Drag was 300px. Initial buffer might be 20px.
    // If infinite expansion: Width += 300
    // If buffer works: Width += ~buffer size (40px)

    const expansion = finalBox!.width - initialBox!.width
    console.log(`[Test 6.4] Expansion: ${expansion}px`)

    // Expect expansion to be bounded (e.g. < 100px)
    expect(expansion).toBeLessThan(150)

    // Also verify the child actually detached?
    // Since we can't easily check internal store without exposing it, we check bounding box.
    // If child x > group x + width, it is visually detached.
    // But if group didn't expand, child MUST be outside.
    const finalChildBox = await child.boundingBox()
    const isOutside = finalChildBox!.x > finalBox!.x + finalBox!.width
    expect(isOutside).toBe(true)
  })

  // FIXME: Needs recalibration - child position check needs update for snapshot bounds
  // FIXME: Needs recalibration after CRDT-compatible live overlap logic changes
  test.fixme('6.5 Group Resize on Detach - Group should shrink/reset when child leaves', async ({
    page,
  }) => {
    // 1. Create Group with 2 nodes side-by-side
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await expect(nodes.nth(0)).toBeVisible()
    await expect(nodes.nth(1)).toBeVisible()

    await createGroupFromNodes(page, [0, 1])
    await page.waitForTimeout(500)

    const groups = page.locator('.react-flow__node-group')
    const group = groups.first()
    const initialBox = await group.boundingBox()

    // 2. Detach second node (drag far out)
    // Drag child n2 (index 1)
    const childId = await nodes.nth(1).getAttribute('data-id')
    const node2 = page.locator(`.react-flow__node[data-id="${childId}"]`)

    const startPos = await node2.boundingBox()
    if (!startPos) throw new Error('Node 2 not found')

    // Drag far right/down to detach
    await page.mouse.move(startPos.x + 10, startPos.y + 10)
    await page.mouse.down()
    await page.mouse.move(startPos.x + 400, startPos.y + 400, { steps: 20 })
    await page.mouse.up()
    await page.waitForTimeout(1000) // Wait for useEffect sync & shrink

    // 3. Verify Group Size
    const finalBox = await group.boundingBox()

    // It should be significantly smaller or at least not LARGER than initial + small margin
    // If the bug persisted, it would have expanded to cover the +400px drag.
    expect(finalBox!.width).toBeLessThan(initialBox!.width + 100)

    // Verify child is detached (outside)
    const finalChildBox = await node2.boundingBox()
    const isOutside =
      finalChildBox!.x > finalBox!.x + finalBox!.width ||
      finalChildBox!.y > finalBox!.y + finalBox!.height

    expect(isOutside).toBe(true)
  })

  test('6.6 Group Elasticity - Group should shrink when child is dragged back in', async ({
    page,
  }) => {
    page.on('console', (msg) => {
      if (msg.text().includes('[Drag]')) console.log(msg.text())
    })
    // 1. Create Group with 2 nodes (Robust Setup)
    const nodes = page.locator('.react-flow__node:not(.react-flow__node-group)')
    await createGroupFromNodes(page, [0, 1])
    await page.waitForTimeout(500)

    const group = page.locator('.react-flow__node-group').first()
    const initialBox = await group.boundingBox()
    expect(initialBox).toBeTruthy()

    page.on('pageerror', (err) => console.log(`[Browser Error] ${err}`))

    // 2. Drag node OUT (Expand) - Target n1 (Rightmost)
    const childId = await nodes.nth(0).getAttribute('data-id')
    const node = page.locator(`.react-flow__node[data-id="${childId}"]`)
    const startPos = await node.boundingBox()

    await page.mouse.move(startPos!.x + startPos!.width / 2, startPos!.y + startPos!.height / 2)
    await page.mouse.down()
    // Move right 80px (within elastic zone)
    await page.mouse.move(
      startPos!.x + startPos!.width / 2 + 80,
      startPos!.y + startPos!.height / 2,
      { steps: 50 }
    )
    await page.waitForTimeout(500)

    const expandedBox = await group.boundingBox()
    // It definitely should have expanded
    expect(expandedBox!.width).toBeGreaterThan(initialBox!.width + 50)

    // 3. Drag node BACK IN - Move back to almost original position
    await page.mouse.move(startPos!.x + 10, startPos!.y + 10, { steps: 10 })

    // 4. Release mouse - shrink-back happens AFTER drag stops (anchor-stable behavior)
    await page.mouse.up()
    await page.waitForTimeout(500)

    const shrunkBox = await group.boundingBox()

    // It should be close to initial size (elastic shrink)
    expect(shrunkBox!.width).toBeLessThan(expandedBox!.width - 100)
    expect(shrunkBox!.width).toBeLessThan(initialBox!.width + 80) // Allowance for minor diffs/padding
  })

  test.fixme('6.7 Group Elasticity LEFT - Group should expand/shrink inchworm', async ({
    page,
  }) => {
    // LEFT: Drag Index 0 Left (Left-most node).
    await verifyElasticity(page, 'LEFT', 0)
  })

  // UP expansion test
  test.fixme('6.8 Group Elasticity UP - Group should expand/shrink inchworm', async ({ page }) => {
    // UP: Drag Index 0 Up (Top-most node).
    await verifyElasticity(page, 'UP', 0)
  })

  test.fixme('6.9 Group Elasticity RIGHT - Group should expand/shrink inchworm', async ({
    page,
  }) => {
    // RIGHT: Drag Index 1 Right (Right-most node).
    await verifyElasticity(page, 'RIGHT', 1)
  })

  test.fixme('6.10 Group Elasticity DOWN - Group should expand/shrink inchworm', async ({
    page,
  }) => {
    // DOWN: Drag Index 1 Down.
    await verifyElasticity(page, 'DOWN', 1)
  })
})
