import { expect, test } from '@playwright/test'

test.describe('Description Resize', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 10000 })
  })

  test('[@smoke] dragging the divider resizes the description editor', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()

    const descriptionGroup = page
      .locator('.properties-section .description-group')
      .filter({ has: page.getByRole('separator', { name: /resize description panel/i }) })
      .first()
    await expect(descriptionGroup).toBeVisible()

    const editorWrapper = descriptionGroup.locator('.description-pane-editor .editor-wrapper')
    await expect(editorWrapper).toBeVisible()

    const resizeHandle = descriptionGroup.getByRole('separator', {
      name: /resize description panel/i,
    })
    await expect(resizeHandle).toBeVisible()

    const initialHeight = await editorWrapper.evaluate((el) =>
      Math.round(el.getBoundingClientRect().height)
    )
    const handleBox = await resizeHandle.boundingBox()
    if (!handleBox) throw new Error('Resize handle is not interactable')

    const startY = handleBox.y + handleBox.height / 2
    await resizeHandle.hover()
    await page.mouse.down()
    await expect(resizeHandle).toHaveClass(/is-resizing/)
    await page.mouse.move(handleBox.x + handleBox.width / 2, startY + 140, { steps: 14 })
    await page.mouse.up()
    await expect(resizeHandle).not.toHaveClass(/is-resizing/)

    await expect
      .poll(async () =>
        editorWrapper.evaluate((el) => Math.round(el.getBoundingClientRect().height))
      )
      .toBeGreaterThan(initialHeight + 80)
  })
})
