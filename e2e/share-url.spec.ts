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

/** Allowlisted host used in share URLs; intercepted so CI stays deterministic. */
const MOCK_RAW_URL =
  'https://gist.githubusercontent.com/jpollard-cs/4cb7927dc6f937212378a016da8ffbb8/raw/3dbd333bb3d677983184b5aa6f8f42c64dcbc976/gistfile1.txt'

async function seedConflictingLocalDocument(page: import('@playwright/test').Page) {
  await page.goto('/?demo=0')
  await page.waitForFunction(
    () => Boolean((window as Window & { graphService?: unknown }).graphService),
    {
      timeout: 60_000,
    }
  )
  await page.evaluate(() => {
    const svc = (
      window as Window & {
        graphService?: { updateTitle?: (title: string) => void }
      }
    ).graphService
    svc?.updateTitle?.('LOCAL_SEED_DOC_SHOULD_NOT_APPEAR')
  })
  // Give IndexedDB a moment to flush the title before we open a share URL.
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
  await page.route('https://raw.githubusercontent.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json; charset=utf-8',
      body: FIXTURE_BODY,
    })
  })
}

test.describe('Share URL boot + viz focus', () => {
  test(
    'opens ?url= remote document instead of prior local IndexedDB doc',
    { tag: '@smoke' },
    async ({ page }) => {
      await seedConflictingLocalDocument(page)
      await mockShareDocumentFetch(page)

      const sharePath = `/?url=${encodeURIComponent(MOCK_RAW_URL)}`
      await page.goto(sharePath)

      await expect(page.getByTestId('remote-url-banner')).toBeVisible({ timeout: 30_000 })
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const title =
                (
                  window as Window & {
                    graphService?: { getDomainDocument?: () => { title: string } }
                  }
                ).graphService?.getDomainDocument?.()?.title ?? null
              // Ignore the ephemeral placeholder title while boot is in flight.
              if (!title || title.startsWith('Loading shared document')) return null
              return title
            }),
          { timeout: 30_000 }
        )
        .toBe(FIXTURE_DOC.title)

      await expect(page.getByText('LOCAL_SEED_DOC_SHOULD_NOT_APPEAR')).toHaveCount(0)

      const mermaidNode = FIXTURE_DOC.snapshot.nodes.find((n) => n.id === 'mermaid')
      expect(mermaidNode).toBeTruthy()
      await expect(page.locator('.react-flow__node[data-id="mermaid"]')).toBeVisible({
        timeout: 15_000,
      })
      await expect(page.locator('.react-flow__node[data-id="mermaid"]')).toContainText(
        mermaidNode!.label
      )
    }
  )

  test(
    'applies ?url=&node=&block= visualization focus after remote load',
    { tag: '@smoke' },
    async ({ page }) => {
      await mockShareDocumentFetch(page)

      const sharePath = `/?url=${encodeURIComponent(MOCK_RAW_URL)}&node=mermaid&block=${encodeURIComponent('mermaid:0')}`
      await page.goto(sharePath)

      await expect(page.getByTestId('remote-url-banner')).toBeVisible({ timeout: 30_000 })

      await expect
        .poll(async () =>
          page.evaluate(() => {
            const selected = [
              ...document.querySelectorAll('.react-flow__node.selected'),
            ] as HTMLElement[]
            return selected.map((el) => el.getAttribute('data-id'))
          })
        )
        .toEqual(['mermaid'])

      // Shared viz opens in the Mermaid-style fullscreen dialog (not editor chrome).
      const dialog = page.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
      await expect(dialog).toBeVisible({ timeout: 20_000 })
      await expect(dialog.locator('.mermaid-rendered, .mermaid').first()).toBeVisible({
        timeout: 20_000,
      })
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible()
    }
  )
})
