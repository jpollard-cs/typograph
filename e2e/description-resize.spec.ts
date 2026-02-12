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

  test('preview mode TOC links scroll the live preview pane', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const split = page.locator('.description-preview-split')
    await expect(split).toBeVisible()

    const textarea = page.locator('.description-preview-textarea')
    await expect(textarea).toBeVisible()

    const introLines = Array.from({ length: 90 }, (_, i) => `Intro line ${i + 1}`).join('\n')
    const deepLines = Array.from({ length: 160 }, (_, i) => `Deep line ${i + 1}`).join('\n')
    const markdown = [
      '# Architecture',
      '',
      '[TOC]',
      '',
      '## Intro',
      introLines,
      '',
      '## Deep Section',
      deepLines,
    ].join('\n')

    await textarea.fill(markdown)

    const previewPane = page.locator('.description-preview-pane')
    await expect(previewPane).toBeVisible()
    await expect(previewPane.locator('.markdown-toc')).toBeVisible()

    await previewPane.locator('.markdown-toc a', { hasText: 'Intro' }).click()
    const introScrollTop = await previewPane.evaluate((el) => el.scrollTop)

    await previewPane.locator('.markdown-toc a', { hasText: 'Deep Section' }).click()

    await expect
      .poll(
        async () =>
          previewPane.evaluate((el, start) => Math.abs(el.scrollTop - start), introScrollTop),
        {
          timeout: 3000,
        }
      )
      .toBeGreaterThan(40)
  })

  test('mermaid fullscreen popout opens from focus mode', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()

    await page.locator('.desktop-panel-controls .preview-btn').click()
    await page.locator('.desktop-panel-controls .preview-focus-btn').click()

    const textarea = page.locator('.description-preview-textarea')
    await expect(textarea).toBeVisible()
    await textarea.fill(['## Preview', '', '```mermaid', 'graph TD', '  A --> B', '```'].join('\n'))

    const openFullscreenButton = page.getByLabel('Open mermaid fullscreen preview').first()
    await expect(openFullscreenButton).toBeVisible()
    await openFullscreenButton.click()

    const dialog = page.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Mermaid Preview')).toBeVisible()

    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
  })
})
