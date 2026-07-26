import { expect, test } from '@playwright/test'
import fs from 'node:fs/promises'

const INPUT_SAMPLE_COUNT = 48
const DEFAULT_P95_BUDGET_MS = 200
const DEFAULT_MAX_BUDGET_MS = 500

function parseBudget(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function buildLargeMarkdown(sectionCount = 45): string {
  const lines: string[] = [
    '# Description Performance Fixture',
    '',
    'This fixture intentionally stresses the split editor + markdown preview path.',
    '',
    '[TOC]',
    '',
    '> [!NOTE]',
    '> This fixture includes TOC and table-heavy sections to mirror real-world docs.',
    '',
  ]

  for (let index = 1; index <= sectionCount; index += 1) {
    lines.push(`## Section ${index}`)
    lines.push(
      `This is section ${index}. It includes markdown, code blocks, and Mermaid to exercise preview rendering while typing.`
    )
    lines.push('')
    lines.push('| Key | Value |')
    lines.push('| --- | --- |')
    lines.push(`| section | ${index} |`)
    lines.push(`| mode | split-preview |`)
    lines.push('')
    lines.push('```mermaid')
    lines.push('flowchart LR')
    lines.push(`  s${index}["Section ${index}"] --> m${index}["Markdown"]`)
    lines.push(`  s${index} --> c${index}["Code"]`)
    lines.push(`  s${index} --> p${index}["Preview"]`)
    lines.push('```')
    lines.push('')
    lines.push('```ts')
    lines.push(`export const section${index} = {`)
    lines.push(`  id: "section-${index}",`)
    lines.push('  enabled: true,')
    lines.push('  tags: ["perf", "preview", "typing"],')
    lines.push('}')
    lines.push('```')
    lines.push('')
  }

  return lines.join('\n')
}

async function loadPerformanceFixture(): Promise<string> {
  const fixturePath = process.env.PW_DESCRIPTION_PERF_FIXTURE_PATH
  if (!fixturePath) {
    return buildLargeMarkdown()
  }

  return fs.readFile(fixturePath, 'utf8')
}

test.describe('Description Performance Budget', () => {
  test('typing latency in split preview mode stays within budget', async ({ page }, testInfo) => {
    test.slow()

    const p95BudgetMs = parseBudget(
      process.env.PW_DESCRIPTION_INPUT_P95_BUDGET_MS,
      DEFAULT_P95_BUDGET_MS
    )
    const maxBudgetMs = parseBudget(
      process.env.PW_DESCRIPTION_INPUT_MAX_BUDGET_MS,
      DEFAULT_MAX_BUDGET_MS
    )

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.locator('.react-flow__renderer')).toBeVisible()
    await page.waitForSelector('.react-flow__node', { timeout: 10_000 })

    await page.locator('.react-flow__node').first().click()

    const previewModeButton = page.locator('.desktop-panel-controls .preview-btn')
    await expect(previewModeButton).toBeVisible()
    await previewModeButton.click()
    await expect(previewModeButton).toHaveClass(/active/)
    await expect(page.locator('.description-preview-split')).toBeVisible()

    const textarea = page.locator('.description-preview-textarea').first()
    await expect(textarea).toBeVisible()

    const markdown = await loadPerformanceFixture()
    await textarea.evaluate((input, nextValue) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )?.set
      setter?.call(input, nextValue)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, markdown)

    await page.waitForTimeout(400)

    const supportsEventTiming = await page.evaluate(() => {
      return (
        typeof PerformanceObserver !== 'undefined' &&
        Array.isArray(PerformanceObserver.supportedEntryTypes) &&
        PerformanceObserver.supportedEntryTypes.includes('event')
      )
    })

    test.skip(!supportsEventTiming, 'Event Timing API is unavailable in this environment.')

    await page.evaluate(() => {
      type EventTimingEntry = PerformanceEntry & {
        duration: number
        name: string
        interactionId?: number
      }
      type PerfBag = {
        eventDurations: number[]
        interactionMaxById: Record<string, number>
        eventObserver: PerformanceObserver
      }

      const eventDurations: number[] = []
      const interactionMaxById: Record<string, number> = {}
      const trackedEvents = new Set(['keydown', 'keyup', 'beforeinput', 'input'])
      const eventObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const eventEntry = entry as EventTimingEntry
          if (!trackedEvents.has(eventEntry.name)) continue
          if (!Number.isFinite(eventEntry.duration)) continue
          eventDurations.push(eventEntry.duration)

          if (typeof eventEntry.interactionId === 'number' && eventEntry.interactionId > 0) {
            const interactionKey = String(eventEntry.interactionId)
            const previousMax = interactionMaxById[interactionKey] ?? 0
            interactionMaxById[interactionKey] = Math.max(previousMax, eventEntry.duration)
          }
        }
      })

      eventObserver.observe({
        type: 'event',
        buffered: true,
        durationThreshold: 16,
      })
      ;(window as Window & { __descriptionPerfBag?: PerfBag }).__descriptionPerfBag = {
        eventDurations,
        interactionMaxById,
        eventObserver,
      }
    })

    await textarea.focus()
    await textarea.evaluate((input) => {
      const offset = input.value.length
      input.setSelectionRange(offset, offset)
      input.scrollTop = Math.max(0, input.scrollHeight - input.clientHeight)
    })

    await textarea.type('x'.repeat(INPUT_SAMPLE_COUNT), { delay: 0 })
    await page.waitForTimeout(300)

    const summary = await page.evaluate(() => {
      type Stats = {
        count: number
        p50: number
        p95: number
        avg: number
        max: number
      }

      const summarize = (samples: number[]): Stats => {
        if (samples.length === 0) return { count: 0, p50: 0, p95: 0, avg: 0, max: 0 }
        const sorted = [...samples].sort((a, b) => a - b)
        const sum = sorted.reduce((total, value) => total + value, 0)
        const pick = (ratio: number) => {
          const index = Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))
          return sorted[index]
        }
        return {
          count: sorted.length,
          p50: Number(pick(0.5).toFixed(2)),
          p95: Number(pick(0.95).toFixed(2)),
          avg: Number((sum / sorted.length).toFixed(2)),
          max: Number(sorted[sorted.length - 1].toFixed(2)),
        }
      }

      const bag = (
        window as Window & {
          __descriptionPerfBag?: {
            eventDurations: number[]
            interactionMaxById: Record<string, number>
            eventObserver: PerformanceObserver
          }
        }
      ).__descriptionPerfBag

      if (!bag) {
        return {
          primarySeries: 'none',
          primary: summarize([]),
          interaction: summarize([]),
          event: summarize([]),
        }
      }

      bag.eventObserver.disconnect()

      const interactionDurations = Object.values(bag.interactionMaxById)
      const interaction = summarize(interactionDurations)
      const event = summarize(bag.eventDurations)
      const useInteractionSeries = interaction.count > 0

      return {
        primarySeries: useInteractionSeries ? 'interaction' : 'event',
        primary: useInteractionSeries ? interaction : event,
        interaction,
        event,
      }
    })

    await testInfo.attach('description-input-performance.json', {
      body: Buffer.from(JSON.stringify(summary, null, 2)),
      contentType: 'application/json',
    })

    console.log(
      `DESCRIPTION_INPUT_PERF series=${summary.primarySeries} count=${summary.primary.count} p50=${summary.primary.p50} p95=${summary.primary.p95} avg=${summary.primary.avg} max=${summary.primary.max}`
    )

    expect(summary.primary.count).toBeGreaterThan(0)
    expect(summary.primary.p95).toBeLessThanOrEqual(p95BudgetMs)
    expect(summary.primary.max).toBeLessThanOrEqual(maxBudgetMs)
  })
})
