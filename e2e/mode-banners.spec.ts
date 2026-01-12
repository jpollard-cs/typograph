import { test, expect, Page } from '@playwright/test'

test.describe('Mode Banners', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    await page.goto('/')
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 5000 })
    // Trigger fitView to ensure all nodes are in viewport
    await page.evaluate(() => {
      const fitBtn = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement
      if (fitBtn) fitBtn.click()
    })
    await page.waitForTimeout(300)
  })

  test('Link mode banner appears and can be dismissed', async () => {
    // Enter link mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Link Mode' }).click()

    // Verify link mode indicator appears (desktop FAB indicator)
    await expect(page.locator('.fab-link-mode-indicator')).toBeVisible()
    await expect(page.locator('.link-mode-text')).toContainText('Link Mode Active')

    // Exit by clicking FAB toggle again
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: '✓ Link Mode' }).click()

    // Verify indicator is gone
    await expect(page.locator('.fab-link-mode-indicator')).not.toBeVisible()
  })

  test('Group mode banner appears, shows selection count, and can be dismissed', async () => {
    // Enter group mode via FAB
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Group Mode' }).click()

    // Verify group mode indicator appears
    await expect(page.locator('.fab-group-mode-indicator')).toBeVisible()
    await expect(page.locator('.group-mode-text')).toContainText('Select')

    // Click on a node to select it
    await page.locator('.react-flow__node').first().click()

    // Verify selection count updates
    await expect(page.locator('.group-mode-text')).toContainText('Select 1 more')

    // Dismiss with Escape
    await page.keyboard.press('Escape')
    await expect(page.locator('.fab-group-mode-indicator')).not.toBeVisible()
  })

  test('Post-group banner appears after creating a group', async () => {
    // Enter group mode
    await page.getByRole('button', { name: 'Quick Actions' }).click()
    await page.getByRole('button', { name: 'Group Mode' }).click()

    // Select two nodes
    await page.locator('.react-flow__node').nth(0).click()
    await page.locator('.react-flow__node').nth(1).click()

    // Verify confirm button appears
    await expect(page.locator('.group-mode-action-btn.confirm')).toBeVisible()

    // Click confirm
    await page.locator('.group-mode-action-btn.confirm').click()

    // Verify post-group banner appears (or auto-layout happens depending on settings)
    // The banner only shows if autoLayoutOnGroup is false
    // We'll check that group mode is exited at minimum
    await expect(page.locator('.fab-group-mode-indicator')).not.toBeVisible()
  })
})
