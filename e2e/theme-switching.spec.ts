import { test, expect } from '@playwright/test'

test.describe('Theme Switching', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 })
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('theme change updates CSS variables correctly', async ({ page }) => {
    // 1. Explicitly switch to Light theme first (in case default is different)
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    const themeSelect = page.locator('.view-dropdown select').filter({ hasText: 'Light' }).first()
    await themeSelect.selectOption('light')
    await page.waitForTimeout(100)

    // 2. Verify Light theme colors
    const initialBg = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    })
    expect(initialBg).toBe('#fcfbfa') // Light theme bg

    // 3. Change to dark theme
    await themeSelect.selectOption('dark')

    // 3. Verify CSS variables updated to dark theme
    const darkBg = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    })
    expect(darkBg).toBe('#1a1a1a') // Dark theme bg

    const darkPanel = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--panel').trim()
    })
    expect(darkPanel).toBe('#2a2a2a') // Dark theme panel

    const darkBorder = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--border').trim()
    })
    expect(darkBorder).toBe('#52525b') // Dark theme border
  })

  test('dropdown menu is readable in dark mode', async ({ page }) => {
    // 1. Switch to dark theme
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    const themeSelect = page.locator('.view-dropdown select').filter({ hasText: 'Light' }).first()
    await themeSelect.selectOption('dark')

    // 2. Close and reopen menu
    await page.mouse.click(500, 500)
    await page.waitForTimeout(100)

    await page.getByRole('button', { name: 'File', exact: true }).hover()
    await expect(page.locator('.dropdown')).toBeVisible()

    // 3. Check dropdown background color
    const dropdownBg = await page.locator('.dropdown').evaluate((el) => {
      return getComputedStyle(el).backgroundColor
    })
    // Should be dark (rgb values around 42, 42, 42 for #2a2a2a)
    expect(dropdownBg).toMatch(/rgb\(4[0-9], 4[0-9], 4[0-9]\)/)

    // 4. Check dropdown text is light colored
    const dropdownText = await page
      .locator('.dropdown button')
      .first()
      .evaluate((el) => {
        return getComputedStyle(el).color
      })
    // Should be light (rgb values around 228, 228, 231 for #e4e4e7)
    expect(dropdownText).toMatch(/rgb\(2[0-3][0-9], 2[0-3][0-9], 2[0-3][0-9]\)/)
  })

  test('theme switching works on mobile viewport', async ({ page }) => {
    // 1. Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 })
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    // 2. Click View menu (mobile uses click not hover)
    await page.getByRole('button', { name: 'View', exact: true }).click()
    await expect(page.locator('.dropdown')).toBeVisible()

    // Ensure we are in Light mode for the assertion
    const themeSelect = page.locator('.dropdown select').filter({ hasText: 'Light' }).first()
    await themeSelect.selectOption('light')
    await page.waitForTimeout(500)

    // 3. Verify dropdown has theme-aware styling (uses var(--panel))
    const initialDropdownBg = await page.locator('.dropdown').evaluate((el) => {
      return getComputedStyle(el).backgroundColor
    })
    // Should be light in light mode
    expect(initialDropdownBg).toMatch(/rgb\(25[0-5], 25[0-5], 25[0-5]\)/)

    // 4. Change to dark theme
    await themeSelect.selectOption('dark')

    // 5. Close dropdown by clicking the close button (more reliable than clicking canvas)
    const closeBtn = page.locator('.dropdown-close')
    if (await closeBtn.isVisible()) {
      await closeBtn.click()
    } else {
      await page.keyboard.press('Escape')
    }
    await page.waitForTimeout(500)

    // 6. Reopen dropdown
    await page.getByRole('button', { name: 'View', exact: true }).click()
    await expect(page.locator('.dropdown')).toBeVisible()

    // 7. Verify dropdown is now dark
    const darkDropdownBg = await page.locator('.dropdown').evaluate((el) => {
      return getComputedStyle(el).backgroundColor
    })
    expect(darkDropdownBg).toMatch(/rgb\(4[0-9], 4[0-9], 4[0-9]\)/)
  })

  test('action buttons have proper contrast in dark mode', async ({ page }) => {
    // 1. Add two nodes to enable action buttons
    await page.getByRole('button', { name: 'Insert', exact: true }).hover()
    await expect(page.locator('.insert-dropdown')).toBeVisible()
    await page.locator('.insert-dropdown .dropdown-item').nth(1).click()

    await page.getByRole('button', { name: 'Insert', exact: true }).hover()
    await expect(page.locator('.insert-dropdown')).toBeVisible()
    await page.locator('.insert-dropdown .dropdown-item').nth(1).click()

    // 2. Select both nodes (click first, shift+click second)
    const nodes = page.locator('.react-flow__node')
    await nodes.first().click()
    await nodes.nth(1).click({ modifiers: ['Shift'] })

    // 3. Check that action buttons are visible
    const actionButtons = page.locator('.toolbar-actions .action-btn')
    await expect(actionButtons.first()).toBeVisible()
    await expect(actionButtons).toHaveCount(2)

    // 4. Switch to dark theme
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    const themeSelect = page.locator('.view-dropdown select').filter({ hasText: 'Light' }).first()
    await themeSelect.selectOption('dark')

    // 5. Close the dropdown by moving mouse away and clicking on canvas
    await page.mouse.move(600, 400)
    await page.waitForTimeout(150)
    await page.mouse.click(600, 400)
    await page.waitForTimeout(500)

    // 6. Re-select nodes after theme change
    await nodes.first().click()
    await nodes.nth(1).click({ modifiers: ['Shift'] })

    // 7. Verify action buttons have proper contrast (bg should be --btn-bg which is light in dark mode)
    const actionBtnBg = await page
      .locator('.action-btn')
      .first()
      .evaluate((el) => {
        return getComputedStyle(el).backgroundColor
      })
    // In dark mode, btn-bg is #e4e4e7 (light gray)
    expect(actionBtnBg).toMatch(/rgb\(22[0-9], 22[0-9], 23[0-9]\)/)

    const actionBtnColor = await page
      .locator('.action-btn')
      .first()
      .evaluate((el) => {
        return getComputedStyle(el).color
      })
    // In dark mode, btn-ink is #18181b (dark)
    expect(actionBtnColor).toMatch(/rgb\(2[0-4], 2[0-4], 2[0-9]\)/)
  })

  test('blueprint theme applies correctly', async ({ page }) => {
    // 1. Switch to blueprint theme
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    const themeSelect = page.locator('.view-dropdown select').filter({ hasText: 'Light' }).first()
    await themeSelect.selectOption('blueprint')

    // 2. Verify blueprint-specific colors
    const blueprintBg = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    })
    expect(blueprintBg).toBe('#0f172a') // Slate 900

    const blueprintAccent = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
    })
    expect(blueprintAccent).toBe('#38bdf8') // Sky 400
  })
})
