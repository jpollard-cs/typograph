import { expect, test } from '@playwright/test'

test.describe('Large graph stress mode', () => {
  test('loads 1,000 nodes without blocking the editor', async ({ page }) => {
    test.slow()

    const runtimeErrors: string[] = []
    page.on('pageerror', (error) => runtimeErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') runtimeErrors.push(message.text())
    })

    await page.goto('/?devStressTest=1')
    await expect(page.locator('.react-flow__renderer')).toBeVisible()

    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('button', { name: /Stress Test \(1k Nodes\)/ }).click()

    const canvas = page.getByTestId('graph-canvas')
    await expect(canvas).toHaveAttribute('data-node-count', '1000', { timeout: 30_000 })
    await expect(canvas).toHaveAttribute('data-edge-count', '1936')
    await expect(canvas).toHaveAttribute('data-render-mode', 'compact')

    const renderedNodeCount = await page.locator('.react-flow__node').count()
    expect(renderedNodeCount).toBeGreaterThan(0)
    expect(renderedNodeCount).toBeLessThan(LARGE_RENDERED_NODE_LIMIT)

    await page.getByRole('button', { name: 'File', exact: true }).click()
    await expect(page.getByRole('button', { name: /Stress Test \(1k Nodes\)/ })).toBeVisible()
    expect(runtimeErrors).toEqual([])
  })
})

const LARGE_RENDERED_NODE_LIMIT = 250
