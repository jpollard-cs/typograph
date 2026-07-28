import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'explore-typograph.share.json')
const FIXTURE_BODY = readFileSync(FIXTURE_PATH, 'utf8')
const FIXTURE_DOC = JSON.parse(FIXTURE_BODY) as {
  title: string
  snapshot: { nodes: Array<{ id: string; label: string }> }
}

const MOCK_RAW_URL =
  'https://gist.githubusercontent.com/jpollard-cs/4cb7927dc6f937212378a016da8ffbb8/raw/3dbd333bb3d677983184b5aa6f8f42c64dcbc976/gistfile1.txt'

async function seedConflictingLocalDocument(page: import('@playwright/test').Page) {
  await page.goto('/?demo=0')
  await page.waitForFunction(
    () => Boolean((window as Window & { graphService?: unknown }).graphService),
    { timeout: 60_000 }
  )
  await page.evaluate(() => {
    const svc = (window as Window & { graphService?: { updateTitle?: (title: string) => void } })
      .graphService
    svc?.updateTitle?.('LOCAL_SEED_DOC_SHOULD_NOT_APPEAR')
  })
  await page.waitForTimeout(800)
}

async function mockShareDocumentFetch(page: import('@playwright/test').Page) {
  await page.route('https://gist.githubusercontent.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      body: FIXTURE_BODY,
    })
  })
}

test.describe('Share URL boot', () => {
  test(
    'opens ?url= remote document instead of prior local IndexedDB doc',
    { tag: '@smoke' },
    async ({ page }) => {
      await seedConflictingLocalDocument(page)
      await mockShareDocumentFetch(page)

      await page.goto(`/?url=${encodeURIComponent(MOCK_RAW_URL)}`)

      await expect(page.getByTestId('remote-url-banner')).toBeVisible({ timeout: 30_000 })
      await expect
        .poll(async () =>
          page.evaluate(
            () =>
              (
                window as Window & {
                  graphService?: { getDomainDocument?: () => { title: string } }
                }
              ).graphService?.getDomainDocument?.()?.title ?? null
          )
        )
        .toBe(FIXTURE_DOC.title)

      await expect(page.getByText('LOCAL_SEED_DOC_SHOULD_NOT_APPEAR')).toHaveCount(0)
      await expect(page.locator('.react-flow__node[data-id="mermaid"]')).toBeVisible({
        timeout: 15_000,
      })
    }
  )
})
