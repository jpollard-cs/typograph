import { test, expect, Page } from '@playwright/test'

test.describe('User Preferences', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    // Set desktop viewport for hover menu behavior
    await page.setViewportSize({ width: 1200, height: 800 })
    // Clear all persistent state before navigating
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    // Wait for the diagram to load
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
  })

  test('minimap preference persists across reloads', async () => {
    // 1. Verify minimap is visible by default
    await expect(page.locator('.react-flow__minimap')).toBeVisible()

    // 2. Toggle minimap off via the View menu (hover to open on desktop)
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    await page.locator('label[for="toggle-minimap"]').click()

    // 3. Verify minimap is now hidden
    await expect(page.locator('.react-flow__minimap')).not.toBeVisible()

    // 4. Reload the page
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    // 5. Verify minimap is still hidden after reload
    await expect(page.locator('.react-flow__minimap')).not.toBeVisible()

    // 6. Turn minimap back on
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    await page.locator('label[for="toggle-minimap"]').click()

    // 7. Verify minimap is visible again
    await expect(page.locator('.react-flow__minimap')).toBeVisible()

    // 8. Reload and verify persistence
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await expect(page.locator('.react-flow__minimap')).toBeVisible()
  })

  test('preferences are consolidated in new storage key', async () => {
    // 1. Toggle minimap to trigger a save
    await page.getByRole('button', { name: 'View', exact: true }).hover()
    await expect(page.locator('.view-dropdown')).toBeVisible()
    await page.locator('label[for="toggle-minimap"]').click()

    // 2. Wait for save to complete
    await page.waitForTimeout(500)

    // 3. Check localStorage has the new consolidated key
    const hasNewKey = await page.evaluate(() => {
      return localStorage.getItem('diagram-manager.preferences') !== null
    })
    expect(hasNewKey).toBe(true)

    // 4. Verify the stored preferences contain showMinimap
    const prefsJson = await page.evaluate(() => {
      return localStorage.getItem('diagram-manager.preferences')
    })
    expect(prefsJson).not.toBeNull()
    const prefs = JSON.parse(prefsJson!)
    expect(prefs.showMinimap).toBe(false)
  })

  test('legacy preferences are migrated on first load', async () => {
    // 1. Manually set old legacy keys
    await page.evaluate(() => {
      localStorage.clear()
      localStorage.setItem('diagram-manager.showMinimap', 'false')
      localStorage.setItem('diagram-manager.theme', 'dark')
      localStorage.setItem(
        'diagram-manager.layoutSettings',
        JSON.stringify({ layered: { direction: 'DOWN' } })
      )
    })

    // 2. Reload to trigger migration
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    // 3. Verify minimap is still off (migrated correctly)
    await expect(page.locator('.react-flow__minimap')).not.toBeVisible()

    // 4. Check that legacy keys are removed and new key exists
    const { hasNewKey, hasOldMinimap, hasOldTheme, hasOldLayout } = await page.evaluate(() => {
      return {
        hasNewKey: localStorage.getItem('diagram-manager.preferences') !== null,
        hasOldMinimap: localStorage.getItem('diagram-manager.showMinimap') !== null,
        hasOldTheme: localStorage.getItem('diagram-manager.theme') !== null,
        hasOldLayout: localStorage.getItem('diagram-manager.layoutSettings') !== null,
      }
    })

    expect(hasNewKey).toBe(true)
    expect(hasOldMinimap).toBe(false)
    expect(hasOldTheme).toBe(false)
    expect(hasOldLayout).toBe(false)

    // 5. Verify migrated data in new key
    const prefsJson = await page.evaluate(() => {
      return localStorage.getItem('diagram-manager.preferences')
    })
    const prefs = JSON.parse(prefsJson!)
    expect(prefs.showMinimap).toBe(false)
    expect(prefs.theme).toBe('dark')
    expect(prefs.layoutDefaults.layered?.direction).toBe('DOWN')
  })
})
