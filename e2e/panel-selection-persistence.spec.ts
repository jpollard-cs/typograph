import { expect, test } from '@playwright/test'

test.describe('Document Panel Selection Persistence', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 10000 })
  })

  test('[@smoke] preserves selected node context across refresh in preview focus mode', async ({
    page,
  }) => {
    const firstNode = page.locator('.react-flow__node').first()
    await expect(firstNode).toBeVisible()

    const nodeId = await firstNode.getAttribute('data-id')
    expect(nodeId).toBeTruthy()

    await firstNode.click()

    const selectedNode = page.locator(`.react-flow__node[data-id="${nodeId}"]`)
    await expect(selectedNode).toHaveClass(/selected/)

    const previewButton = page.locator('.desktop-panel-controls .preview-btn')
    await expect(previewButton).toBeVisible()
    await previewButton.click()
    await expect(previewButton).toHaveClass(/active/)

    const focusButton = page.locator('.desktop-panel-controls .preview-focus-btn')
    await expect(focusButton).toBeVisible()
    await focusButton.click()
    await expect(focusButton).toHaveClass(/active/)

    const idCode = page
      .locator('.editor .form-group')
      .filter({ has: page.locator('label', { hasText: 'ID' }) })
      .locator('code')
      .first()
    await expect(idCode).toHaveText(nodeId!)

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = localStorage.getItem('diagram-manager.preferences')
          if (!raw) return null
          const parsed = JSON.parse(raw) as {
            documentPanelSelectionDocId?: string | null
            documentPanelSelectedNodeId?: string | null
            documentPanelDesktopMode?: string
            documentPreviewFocusMode?: boolean
          }
          return {
            docId: parsed.documentPanelSelectionDocId ?? null,
            nodeId: parsed.documentPanelSelectedNodeId ?? null,
            mode: parsed.documentPanelDesktopMode,
            focus: parsed.documentPreviewFocusMode,
          }
        })
      )
      .toEqual({
        docId: 'typograph-main',
        nodeId,
        mode: 'preview',
        focus: true,
      })

    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 10000 })

    await expect(previewButton).toHaveClass(/active/)
    await expect(focusButton).toBeVisible()
    await expect(focusButton).toHaveClass(/active/)
    await expect(page.locator(`.react-flow__node[data-id="${nodeId}"]`)).toHaveClass(/selected/)

    const restoredIdCode = page
      .locator('.editor .form-group')
      .filter({ has: page.locator('label', { hasText: 'ID' }) })
      .locator('code')
      .first()
    await expect(restoredIdCode).toHaveText(nodeId!)
  })
})
