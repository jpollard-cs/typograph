import { test, expect } from '@playwright/test'

test.describe('Edge Styling', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.react-flow__renderer', { timeout: 10000 })
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Dismiss banner if present
    const bannerClose = page.locator('.post-group-close')
    if (await bannerClose.isVisible().catch(() => false)) {
      await bannerClose.click()
    }
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('Update Edge Animation and Type', async ({ page }) => {
    // 1. Select the edge e2-1 (n2 -> n1)
    // ID might be e2-1 or generated. Default doc has e2-1.
    // React Flow renders edge group with data-id="e2-1" usually, or we can look for aria-label if set.
    // The edge group class is .react-flow__edge

    // We try to click the edge. Force click might be needed as path is thin.
    // Easier: Click n2, then n1? No, just click the edge path.
    // We can target the path inside the group.

    // Locate edge e2-1
    // Note: React Flow 11 uses data-id on the edge group.
    const edge = page
      .locator('.react-flow__edge')
      .filter({ has: page.locator('path') })
      .first()
    // Wait for edges to render
    await expect(edge).toBeVisible()

    // We need to know WHICH edge this is to check changes.
    // If we pick the first one, let's just use that.

    // Click it to select.
    // Use bounding box center to ensure we hit the edge path
    const box = await edge.boundingBox()
    if (!box) throw new Error('Edge not visible')

    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

    // Verification: Check if Right Panel shows Properties.
    // Also verify it's the EDGE editor by looking for the ID field or "Edge Type"
    const panel = page.locator('.right-panel')
    await expect(panel).toBeVisible()
    await expect(panel.getByText('ID', { exact: true })).toBeVisible() // Edge Editor has ID label

    // 2. Toggle Animated
    // Debugging: Wait a bit
    await page.waitForTimeout(500)

    const animatedCheckbox = page.getByLabel('Animated')
    // If not visible, dump page text to debug?
    await expect(animatedCheckbox).toBeVisible()
    // Check initial state
    const isAnimatedStart = await animatedCheckbox.isChecked()
    console.log(`[Test] Initial Animated State: ${isAnimatedStart}`)

    // Toggle
    await animatedCheckbox.click()
    console.log(`[Test] Clicked Animated`)

    // Verify toggle using auto-retry
    if (isAnimatedStart) {
      await expect(animatedCheckbox).not.toBeChecked({ timeout: 5000 })
    } else {
      await expect(animatedCheckbox).toBeChecked({ timeout: 5000 })
    }

    // Verify edge style update
    // In React Flow, animated edges usually have 'animated' class on path or 'stroke-dasharray' style.
    // Let's check the edge element again.
    // Note: styles are applied to the PATH element usually.
    const edgePath = edge.locator('path.react-flow__edge-path')

    // Wait for React to update
    await page.waitForTimeout(500)

    // If we enabled animation, expecting class or style.
    // If we disabled (default edges in demo are animated: true?), expect removal.
    // Default doc edges ARE animated: true.
    // So we toggled OFF.
    // If off, it should NOT have animation style.

    // 3. Change Type
    const typeSelect = page.getByLabel('Edge Type')
    await expect(typeSelect).toBeVisible()

    await typeSelect.selectOption('step')
    await page.waitForTimeout(500)

    // Verify d attribute of path changed (shape changed)
    const dBefore = await edgePath.getAttribute('d')

    await typeSelect.selectOption('straight')
    await page.waitForTimeout(500)

    const dAfter = await edgePath.getAttribute('d')
    expect(dBefore).not.toBe(dAfter)
  })
})
