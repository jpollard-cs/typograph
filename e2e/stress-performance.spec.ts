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

    await page.evaluate(() => {
      const profileWindow = window as typeof window & {
        __typographStressProfile?: {
          heartbeat: number
          longTasks: number[]
          maxHeartbeatGapMs: number
          observer: PerformanceObserver
          previousHeartbeatAt: number
          startedAt: number
        }
      }
      const startedAt = performance.now()
      const profile = {
        heartbeat: 0,
        longTasks: [] as number[],
        maxHeartbeatGapMs: 0,
        observer: new PerformanceObserver((list) => {
          profile.longTasks.push(...list.getEntries().map((entry) => entry.duration))
        }),
        previousHeartbeatAt: startedAt,
        startedAt,
      }

      profile.observer.observe({ type: 'longtask' })
      profile.heartbeat = window.setInterval(() => {
        const now = performance.now()
        profile.maxHeartbeatGapMs = Math.max(
          profile.maxHeartbeatGapMs,
          now - profile.previousHeartbeatAt
        )
        profile.previousHeartbeatAt = now
      }, 16)
      profileWindow.__typographStressProfile = profile
    })

    await page.getByRole('button', { name: /Stress Test \(1k Nodes\)/ }).click()

    const canvas = page.getByTestId('graph-canvas')
    await expect(canvas).toHaveAttribute('data-node-count', '1000', { timeout: 30_000 })
    await expect(canvas).toHaveAttribute('data-edge-count', '1936')
    await expect(canvas).toHaveAttribute('data-render-mode', 'compact')
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    )

    const renderedNodeCount = await page.locator('.react-flow__node').count()
    const compactNodeCount = await page.locator('[data-compact-node="true"]').count()
    const compactHandleCount = await page.locator('.react-flow__handle').count()
    const metrics = await page.evaluate(() => {
      const profileWindow = window as typeof window & {
        __typographStressProfile?: {
          heartbeat: number
          longTasks: number[]
          maxHeartbeatGapMs: number
          observer: PerformanceObserver
          previousHeartbeatAt: number
          startedAt: number
        }
      }
      const profile = profileWindow.__typographStressProfile
      if (!profile) throw new Error('Stress profile was not initialized')

      window.clearInterval(profile.heartbeat)
      profile.observer.disconnect()
      profile.maxHeartbeatGapMs = Math.max(
        profile.maxHeartbeatGapMs,
        performance.now() - profile.previousHeartbeatAt
      )
      return {
        domElements: document.getElementsByTagName('*').length,
        loadMs: performance.now() - profile.startedAt,
        longestTaskMs: Math.max(0, ...profile.longTasks),
        maxHeartbeatGapMs: profile.maxHeartbeatGapMs,
      }
    })

    expect(renderedNodeCount).toBeGreaterThan(0)
    expect(renderedNodeCount).toBeLessThan(LARGE_RENDERED_NODE_LIMIT)
    expect(compactNodeCount).toBe(renderedNodeCount)
    expect(compactHandleCount).toBe(renderedNodeCount * DEFAULT_COMPACT_HANDLES_PER_NODE)
    expect(metrics.domElements).toBeLessThan(LARGE_DOM_ELEMENT_LIMIT)
    expect(metrics.loadMs).toBeLessThan(STRESS_LOAD_BUDGET_MS)
    expect(metrics.longestTaskMs).toBeLessThan(LONG_TASK_BUDGET_MS)
    expect(metrics.maxHeartbeatGapMs).toBeLessThan(MAIN_THREAD_GAP_BUDGET_MS)
    test.info().annotations.push({ type: 'stress-metrics', description: JSON.stringify(metrics) })

    await page.getByRole('button', { name: 'File', exact: true }).click()
    await expect(page.getByRole('button', { name: /Stress Test \(1k Nodes\)/ })).toBeVisible()
    expect(runtimeErrors).toEqual([])
  })
})

const LARGE_RENDERED_NODE_LIMIT = 250
const DEFAULT_COMPACT_HANDLES_PER_NODE = 2
const LARGE_DOM_ELEMENT_LIMIT = 3000
const STRESS_LOAD_BUDGET_MS = 3000
const LONG_TASK_BUDGET_MS = 1500
const MAIN_THREAD_GAP_BUDGET_MS = 1500
