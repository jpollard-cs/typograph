import { test, expect } from '@playwright/test'

test.describe('Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    // Clear persistent state before navigating to avoid stale data
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    // Wait for the diagram to load
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
  })

  test('Undo and Redo shortcuts work', async ({ page }) => {
    // 1. Add a node via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'New Node' }).click()
    // Select the first node type from the submenu
    await page.locator('.fab-type-btn').first().click()

    const node1 = page.locator('.react-flow__node').first()
    await expect(node1).toBeVisible()
    const initialCount = await page.locator('.react-flow__node').count()

    // 2. Undo (Ctrl+Z / Cmd+Z)
    // Wait for history to capture (debounce?)
    await page.waitForTimeout(500)
    await page.keyboard.press('ControlOrMeta+z')
    await expect(page.locator('.react-flow__node')).toHaveCount(initialCount - 1)

    // 3. Redo (Ctrl+Shift+Z / Cmd+Shift+Z)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(page.locator('.react-flow__node')).toHaveCount(initialCount)

    // 4. Redo alternate (Ctrl+Y / Cmd+Y)
    await page.keyboard.press('ControlOrMeta+z') // Undo again first
    await expect(page.locator('.react-flow__node')).toHaveCount(initialCount - 1)

    await page.keyboard.press('ControlOrMeta+y')
    await expect(page.locator('.react-flow__node')).toHaveCount(initialCount)
  })

  test('Escape cancels group mode', async ({ page }) => {
    // 1. Enter group mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Group Mode' }).click() // Text is "Group Mode" when inactive

    // Expect FAB to indicate group mode (check for "✓ Group Mode")
    // We need to wait for the menu to stay open or check the toggle state?
    // Actually, clicking Group Mode closes the menu (line 60 handleToggleGroupMode calls setIsExpanded(false))
    // But the toggle button itself should change style or show indicator?
    // Line 578: fab-group-mode-indicator is visible if groupMode is true.
    await expect(page.locator('.fab-group-mode-indicator')).toBeVisible()

    // 2. Press Escape
    await page.keyboard.press('Escape')

    // 3. Verify we are out of group mode
    await expect(page.locator('.fab-group-mode-indicator')).not.toBeVisible()
  })

  test('Shortcuts do not fire when typing in inputs', async ({ page }) => {
    // Open Insert menu which has a search input
    await page.getByRole('button', { name: 'Insert' }).click()

    // The Insert menu has a search input
    const searchInput = page
      .locator('.insert-dropdown .menu-search')
      .or(page.getByPlaceholder(/Find type|Find other/i))
      .first()
    await searchInput.fill('test')

    // Wait for node count to settle before checking keyboard shortcut behavior.
    // The seeded demo graph can still be hydrating right after load.
    await expect
      .poll(
        async () => {
          const firstCount = await page.locator('.react-flow__node').count()
          await page.waitForTimeout(200)
          const secondCount = await page.locator('.react-flow__node').count()
          return firstCount === secondCount ? secondCount : -1
        },
        { timeout: 10000 }
      )
      .not.toBe(-1)
    const nodeCountBefore = await page.locator('.react-flow__node').count()

    // Try to undo while focused in the input - should NOT undo graph state
    await page.keyboard.press('ControlOrMeta+z')

    // The undo should not have affected the graph
    await expect(page.locator('.react-flow__node')).toHaveCount(nodeCountBefore)

    // Verify the input still has focus and text wasn't affected by undo
    await expect(searchInput).toBeFocused()
  })

  test('Link mode and Group mode are mutually exclusive', async ({ page }) => {
    // Enter link mode
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Link Mode' }).click()
    await expect(page.locator('.fab-link-mode-indicator')).toBeVisible()

    // The FAB enforces exclusivity by hiding the Group Mode button when Link Mode is active
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    // Group Mode button should NOT be visible when Link Mode is active
    await expect(page.getByRole('button', { name: 'Group Mode' })).not.toBeVisible()

    // Exit link mode by clicking the active toggle
    await page.getByRole('button', { name: '✓ Link Mode' }).click()
    await expect(page.locator('.fab-link-mode-indicator')).not.toBeVisible()

    // Now Group Mode should be available
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Group Mode' }).click()
    await expect(page.locator('.fab-group-mode-indicator')).toBeVisible()

    // Similarly, Link Mode should be hidden when Group Mode is active
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await expect(page.getByRole('button', { name: 'Link Mode' })).not.toBeVisible()
  })
})
