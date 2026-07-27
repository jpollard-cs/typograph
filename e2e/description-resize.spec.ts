import { expect, test, type Locator } from '@playwright/test'
import fs from 'node:fs/promises'

async function loadPluginArchitectureFixture(): Promise<string> {
  return fs.readFile('docs/PLUGIN_ARCHITECTURE.md', 'utf8')
}

async function ensureMermaidZoomUnlocked(previewDiagram: Locator) {
  const lockButton = previewDiagram.getByRole('button', { name: /^Lock mermaid zoom controls$/i })
  if (await lockButton.isVisible()) return

  const unlockButton = previewDiagram.getByRole('button', {
    name: /^Unlock mermaid zoom controls$/i,
  })

  await unlockButton.click()
  if (await lockButton.isVisible()) return

  // First click can be consumed when editor focus is transitioning.
  await unlockButton.click()
  await expect(lockButton).toBeVisible()
}

async function editorSourceViewportTop(textarea: Locator, source: string): Promise<number> {
  return textarea.evaluate((el, sourceText) => {
    const preLayer = el.closest('.editor-wrapper')?.querySelector<HTMLElement>('.code-editor pre')
    const content = preLayer?.textContent ?? ''
    const targetOffset = content.indexOf(sourceText)
    if (!preLayer || targetOffset < 0) {
      throw new Error(`Source checkpoint not found: ${sourceText}`)
    }

    const walker = document.createTreeWalker(preLayer, NodeFilter.SHOW_TEXT)
    let consumed = 0
    let node = walker.nextNode()
    while (node) {
      const textNode = node as Text
      const end = consumed + textNode.data.length
      if (targetOffset >= consumed && targetOffset < end) {
        const range = document.createRange()
        const localOffset = targetOffset - consumed
        range.setStart(textNode, localOffset)
        range.setEnd(textNode, localOffset + 1)
        return range.getBoundingClientRect().top - el.getBoundingClientRect().top
      }
      consumed = end
      node = walker.nextNode()
    }

    throw new Error(`Rendered source checkpoint not found: ${sourceText}`)
  }, source)
}

async function previewElementViewportTop(element: Locator): Promise<number> {
  return element.evaluate((el) => {
    const pane = el.closest('.description-preview-pane')
    if (!(pane instanceof HTMLElement)) throw new Error('Preview pane not found')
    return el.getBoundingClientRect().top - pane.getBoundingClientRect().top
  })
}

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

  test('default description editor stays scrollable for long documents', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()

    const codeEditor = page.locator('.code-editor').first()
    const textarea = page.locator('.code-editor-textarea').first()
    await expect(codeEditor).toBeVisible()
    await expect(textarea).toBeVisible()

    const longMarkdown = Array.from({ length: 260 }, (_, i) => `Line ${i + 1}`).join('\n')
    await textarea.fill(longMarkdown)

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(120)

    await codeEditor.evaluate((el) => {
      el.scrollTop = 0
    })
    await textarea.evaluate((el) => {
      el.setSelectionRange(0, 0)
      el.scrollTop = 0
    })
    await textarea.hover()
    await page.mouse.wheel(0, 900)

    await expect.poll(async () => textarea.evaluate((el) => el.scrollTop)).toBeGreaterThan(40)
    await expect.poll(async () => codeEditor.evaluate((el) => el.scrollTop)).toBeLessThan(5)
  })

  test('[@smoke] default description editor keeps textarea hit-target active after deep scrolling', async ({
    page,
  }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .mode-btn', { hasText: '¼' }).click()

    const codeEditor = page.locator('.code-editor').first()
    const textarea = page.locator('.code-editor-textarea').first()
    await expect(codeEditor).toBeVisible()
    await expect(textarea).toBeVisible()

    const resizeHandle = page.getByRole('separator', { name: /resize description panel/i }).first()
    const handleBox = await resizeHandle.boundingBox()
    if (handleBox) {
      await resizeHandle.hover()
      await page.mouse.down()
      await page.mouse.move(
        handleBox.x + handleBox.width / 2,
        handleBox.y + handleBox.height / 2 + 360,
        {
          steps: 12,
        }
      )
      await page.mouse.up()
    }

    const tableRows = Array.from({ length: 120 }, (_, i) => {
      const rowIndex = i + 1
      return `| \`op${rowIndex}\` | Description row ${rowIndex} |`
    }).join('\n')
    const longMarkdown = [
      '| Method | Description |',
      '|--------|-------------|',
      tableRows,
      '',
      '```mermaid',
      'sequenceDiagram',
      '  participant UI as Shell',
      '  participant Hook as useGraphDocument',
      '  participant Service as CollaborativeDiagramService',
      '  participant Repo as YjsGraphRepository',
      '',
      '  UI->>Hook: addNode(props)',
      '  Hook->>Service: addNode(props)',
      '  Service->>Repo: saveNode(dto)',
      '  Repo-->>Service: change event',
      '  Service-->>Hook: updated doc',
      '  Hook-->>UI: re-render',
      '```',
      '',
      '```mermaid',
      '---',
      'config:',
      '  layout: elk',
      '---',
      'flowchart TB',
      '  subgraph legInfra["infra"]',
      '    legE["fa:fa-bolt EventBus"]',
      '    legS[("Storage")]',
      '    legQ["Queue<br>fa:fa-envelope"]',
      '  end',
      '```',
      '',
      ...Array.from({ length: 180 }, (_, i) => `Tail line ${i + 1}`),
    ].join('\n')
    await textarea.fill(longMarkdown)

    const hitBefore = await page.evaluate(() => {
      const editor = document.querySelector('.code-editor') as HTMLElement | null
      if (!editor) return [{ reason: 'missing-editor' }]
      const rect = editor.getBoundingClientRect()
      const x = rect.left + Math.min(32, rect.width * 0.12)
      const sampleCount = 8
      const blocked: Array<Record<string, unknown>> = []
      for (let index = 0; index <= sampleCount; index += 1) {
        const ratio = index / sampleCount
        const y = rect.top + 12 + ratio * Math.max(0, rect.height - 24)
        const hit = document.elementFromPoint(x, y)
        const isInsideEditor = Boolean(hit && editor.contains(hit))
        if (!isInsideEditor) {
          blocked.push({
            y: Math.round(y),
            tag: hit?.tagName || null,
            className: (hit as HTMLElement | null)?.className || null,
          })
        }
      }
      return blocked
    })
    expect(hitBefore).toEqual([])

    await textarea.evaluate((el) => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - 40)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })

    const hitAfter = await page.evaluate(() => {
      const editor = document.querySelector('.code-editor') as HTMLElement | null
      if (!editor) return [{ reason: 'missing-editor' }]
      const rect = editor.getBoundingClientRect()
      const x = rect.left + Math.min(32, rect.width * 0.12)
      const sampleCount = 8
      const blocked: Array<Record<string, unknown>> = []
      for (let index = 0; index <= sampleCount; index += 1) {
        const ratio = index / sampleCount
        const y = rect.top + 12 + ratio * Math.max(0, rect.height - 24)
        const hit = document.elementFromPoint(x, y)
        const isInsideEditor = Boolean(hit && editor.contains(hit))
        if (!isInsideEditor) {
          blocked.push({
            y: Math.round(y),
            tag: hit?.tagName || null,
            className: (hit as HTMLElement | null)?.className || null,
          })
        }
      }
      return blocked
    })
    expect(hitAfter).toEqual([])
  })

  test('quarter view keeps editor visual layer in sync while scrolling', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()

    const quarterButton = page.locator('.desktop-panel-controls .mode-btn', { hasText: '¼' })
    await quarterButton.click()
    await expect(quarterButton).toHaveClass(/active/)

    const codeEditor = page.locator('.code-editor').first()
    const textarea = page.locator('.code-editor-textarea').first()
    await expect(codeEditor).toBeVisible()
    await expect(textarea).toBeVisible()

    const longMarkdown = Array.from({ length: 320 }, (_, i) => `Quarter line ${i + 1}`).join('\n')
    await textarea.fill(longMarkdown)

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(160)

    const rightPanel = page.locator('.right-panel')
    const panelScrollBefore = await rightPanel.evaluate((el) => el.scrollTop)

    const syncState = await page.evaluate(() => {
      const codeEditorEl = document.querySelector('.code-editor') as HTMLElement | null
      const textareaEl = document.querySelector(
        '.code-editor-textarea'
      ) as HTMLTextAreaElement | null

      const scrollTarget =
        textareaEl && textareaEl.scrollHeight > textareaEl.clientHeight + 1
          ? textareaEl
          : codeEditorEl && codeEditorEl.scrollHeight > codeEditorEl.clientHeight + 1
            ? codeEditorEl
            : null

      if (scrollTarget) {
        scrollTarget.scrollTop = Math.min(
          200,
          scrollTarget.scrollHeight - scrollTarget.clientHeight
        )
        scrollTarget.dispatchEvent(new Event('scroll', { bubbles: true }))
      }

      return {
        codeEditorScrollTop: codeEditorEl?.scrollTop ?? 0,
        textareaScrollTop: textareaEl?.scrollTop ?? 0,
        textareaSelectionStart: textareaEl?.selectionStart ?? null,
      }
    })

    expect(syncState.textareaScrollTop).toBeGreaterThan(40)
    expect(syncState.codeEditorScrollTop).toBeLessThan(5)
    expect(syncState.textareaSelectionStart).toBeGreaterThanOrEqual(0)

    const panelScrollAfter = await rightPanel.evaluate((el) => el.scrollTop)
    expect(Math.abs(panelScrollAfter - panelScrollBefore)).toBeLessThan(16)
  })

  test('preview/focus editor stays scrollable with syntax-highlighted editor', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()
    await page.locator('.desktop-panel-controls .preview-focus-btn').click()

    const codeEditor = page.locator('.description-preview-code-editor').first()
    const textarea = page.locator('.description-preview-textarea').first()
    await expect(codeEditor).toBeVisible()
    await expect(textarea).toBeVisible()

    const longMarkdown = Array.from({ length: 320 }, (_, i) => `Preview line ${i + 1}`).join('\n')
    await textarea.fill(longMarkdown)

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(160)

    const rightPanel = page.locator('.right-panel')
    const panelScrollBefore = await rightPanel.evaluate((el) => el.scrollTop)

    await textarea.evaluate((el) => {
      el.setSelectionRange(0, 0)
      el.scrollTop = 0
    })
    await textarea.hover()
    await page.mouse.wheel(0, 1000)

    await expect.poll(async () => textarea.evaluate((el) => el.scrollTop)).toBeGreaterThan(80)
    await expect.poll(async () => codeEditor.evaluate((el) => el.scrollTop)).toBeLessThan(5)
    await expect.poll(async () => textarea.evaluate((el) => el.selectionStart ?? 0)).toBe(0)

    const panelScrollAfter = await rightPanel.evaluate((el) => el.scrollTop)
    expect(Math.abs(panelScrollAfter - panelScrollBefore)).toBeLessThan(16)
  })

  test('preview/focus editor keeps textarea hit-target active after deep scrolling', async ({
    page,
  }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()
    await page.locator('.desktop-panel-controls .preview-focus-btn').click()

    const codeEditor = page.locator('.description-preview-code-editor').first()
    const textarea = page.locator('.description-preview-textarea').first()
    await expect(codeEditor).toBeVisible()
    await expect(textarea).toBeVisible()

    const longMarkdown = Array.from({ length: 500 }, (_, i) => `Preview deep line ${i + 1}`).join(
      '\n'
    )
    await textarea.fill(longMarkdown)

    const hitBefore = await page.evaluate(() => {
      const editor = document.querySelector(
        '.description-preview-code-editor'
      ) as HTMLElement | null
      if (!editor) return [{ reason: 'missing-editor' }]
      const rect = editor.getBoundingClientRect()
      const x = rect.left + Math.min(32, rect.width * 0.12)
      const sampleCount = 8
      const blocked: Array<Record<string, unknown>> = []
      for (let index = 0; index <= sampleCount; index += 1) {
        const ratio = index / sampleCount
        const y = rect.top + 12 + ratio * Math.max(0, rect.height - 24)
        const hit = document.elementFromPoint(x, y)
        const isInsideEditor = Boolean(hit && editor.contains(hit))
        if (!isInsideEditor) {
          blocked.push({
            y: Math.round(y),
            tag: hit?.tagName || null,
            className: (hit as HTMLElement | null)?.className || null,
          })
        }
      }
      return blocked
    })
    expect(hitBefore).toEqual([])

    await textarea.evaluate((el) => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - 40)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })

    const hitAfter = await page.evaluate(() => {
      const editor = document.querySelector(
        '.description-preview-code-editor'
      ) as HTMLElement | null
      if (!editor) return [{ reason: 'missing-editor' }]
      const rect = editor.getBoundingClientRect()
      const x = rect.left + Math.min(32, rect.width * 0.12)
      const sampleCount = 8
      const blocked: Array<Record<string, unknown>> = []
      for (let index = 0; index <= sampleCount; index += 1) {
        const ratio = index / sampleCount
        const y = rect.top + 12 + ratio * Math.max(0, rect.height - 24)
        const hit = document.elementFromPoint(x, y)
        const isInsideEditor = Boolean(hit && editor.contains(hit))
        if (!isInsideEditor) {
          blocked.push({
            y: Math.round(y),
            tag: hit?.tagName || null,
            className: (hit as HTMLElement | null)?.className || null,
          })
        }
      }
      return blocked
    })
    expect(hitAfter).toEqual([])
  })

  test('focused typing does not jump the editor when preview content reflows', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()
    await expect(textarea).toBeVisible()
    await expect(previewPane).toBeVisible()

    const markdown = [
      '# Focused Typing Scroll Stability',
      '',
      '[TOC]',
      '',
      ...Array.from({ length: 55 }, (_, sectionIndex) => {
        const section = sectionIndex + 1
        return [
          `## Section ${section}`,
          '',
          '| Key | Value |',
          '| --- | --- |',
          `| section | ${section} |`,
          ...Array.from(
            { length: 12 },
            (_, lineIndex) => `Section ${section} paragraph line ${lineIndex + 1}.`
          ),
          '',
        ].join('\n')
      }),
    ].join('\n')
    await textarea.fill(markdown)

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(300)
    await expect
      .poll(async () => previewPane.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(300)

    const initialState = await textarea.evaluate((el) => {
      const offset = Math.floor(el.value.length * 0.72)
      el.focus()
      el.setSelectionRange(offset, offset)
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight)
      el.scrollTop = maxScrollTop * 0.72
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
      return {
        offset,
        scrollTop: el.scrollTop,
        clientHeight: el.clientHeight,
      }
    })

    await textarea.type('x')
    await page.waitForTimeout(750)

    const finalState = await textarea.evaluate((el) => ({
      isFocused: document.activeElement === el,
      selectionStart: el.selectionStart,
      scrollTop: el.scrollTop,
    }))

    expect(finalState.isFocused).toBe(true)
    expect(finalState.selectionStart).toBe(initialState.offset + 1)
    expect(Math.abs(finalState.scrollTop - initialState.scrollTop)).toBeLessThan(
      Math.max(80, initialState.clientHeight * 0.25)
    )
  })

  test('plugin architecture preview keeps stable render density while typing', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()
    const previewBody = previewPane.locator('.description-markdown-preview')
    await expect(textarea).toBeVisible()
    await expect(previewPane).toBeVisible()

    const markdown = await loadPluginArchitectureFixture()
    await textarea.fill(markdown)
    await expect(
      previewPane.getByRole('heading', { name: 'Plugin Architecture Guide', exact: true })
    ).toBeVisible({ timeout: 10_000 })

    const measurePreview = () =>
      previewBody.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        scrollHeight: el.scrollHeight,
        childCount: el.childElementCount,
      }))
    const beforeTyping = await measurePreview()

    await textarea.evaluate((el) => {
      const titleEnd = el.value.indexOf('\n')
      el.focus()
      el.setSelectionRange(titleEnd, titleEnd)
      el.scrollTop = 0
    })
    await textarea.type('x')

    const whileTyping = await measurePreview()
    const typingHeightDelta =
      Math.abs(whileTyping.height - beforeTyping.height) / Math.max(1, beforeTyping.height)
    expect(typingHeightDelta).toBeLessThan(0.005)
    expect(whileTyping.childCount).toBe(beforeTyping.childCount)

    await expect(
      previewPane.getByRole('heading', { name: 'Plugin Architecture Guidex', exact: true })
    ).toBeVisible({ timeout: 10_000 })
    const afterRender = await measurePreview()
    const renderedHeightDelta =
      Math.abs(afterRender.height - beforeTyping.height) / Math.max(1, beforeTyping.height)
    expect(renderedHeightDelta).toBeLessThan(0.005)
  })

  test('deep plugin architecture cursor alignment remains stable while typing', async ({
    page,
  }) => {
    const targetText = 'type TGraphDoc = {'
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()
    const startPreviewScrollSampling = () =>
      previewPane.evaluate((el) => {
        const pane = el as HTMLElement & {
          __scrollSamples?: number[]
          __stopScrollSampling?: () => void
        }
        pane.__scrollSamples = [pane.scrollTop]
        const recordScroll = () => pane.__scrollSamples?.push(pane.scrollTop)
        pane.addEventListener('scroll', recordScroll)
        pane.__stopScrollSampling = () => pane.removeEventListener('scroll', recordScroll)
      })
    const stopPreviewScrollSampling = () =>
      previewPane.evaluate((el) => {
        const pane = el as HTMLElement & {
          __scrollSamples?: number[]
          __stopScrollSampling?: () => void
        }
        pane.__stopScrollSampling?.()
        const samples = [...(pane.__scrollSamples ?? []), pane.scrollTop]
        return Math.max(...samples) - Math.min(...samples)
      })

    await textarea.fill(await loadPluginArchitectureFixture())
    await expect(
      previewPane.getByRole('heading', { name: 'Plugin Architecture Guide', exact: true })
    ).toBeVisible({ timeout: 10_000 })

    await textarea.evaluate((el, sourceText) => {
      const offset = el.value.indexOf(sourceText)
      el.focus()
      el.setSelectionRange(offset, offset)
    }, targetText)
    await textarea.press('ArrowRight')
    await page.waitForTimeout(500)

    const alignmentDelta = await textarea.evaluate((el, sourceText) => {
      const pane = document.querySelector('.description-preview-pane') as HTMLElement
      const editorPre = document.querySelector(
        '.description-preview-code-editor pre'
      ) as HTMLElement
      const previewCode = Array.from(pane.querySelectorAll<HTMLElement>('code')).find((code) =>
        code.textContent?.includes(sourceText)
      )
      if (!previewCode) return null

      const paneRect = pane.getBoundingClientRect()
      const editorRect = el.getBoundingClientRect()

      const offsetY = (root: HTMLElement, offset: number, containerTop: number) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        let remaining = offset
        let textNode = walker.nextNode()
        while (textNode) {
          const length = textNode.textContent?.length ?? 0
          if (remaining < length) {
            const range = document.createRange()
            range.setStart(textNode, remaining)
            range.setEnd(textNode, remaining + 1)
            return range.getBoundingClientRect().top - containerTop
          }
          remaining -= length
          textNode = walker.nextNode()
        }
        return null
      }

      const editorY = offsetY(editorPre, el.selectionStart, editorRect.top)
      const previewOffset = previewCode.textContent?.indexOf(sourceText) ?? -1
      const previewY = offsetY(previewCode, previewOffset, paneRect.top)
      return editorY === null || previewY === null ? null : Math.abs(editorY - previewY)
    }, targetText)
    expect(alignmentDelta).not.toBeNull()
    expect(alignmentDelta ?? Number.POSITIVE_INFINITY).toBeLessThan(12)

    await startPreviewScrollSampling()
    await textarea.type('Graph', { delay: 45 })
    await page.waitForTimeout(800)
    const typingScrollDelta = await stopPreviewScrollSampling()
    expect(typingScrollDelta).toBeLessThan(2)

    await textarea.evaluate((el) => {
      const sourceText = '    layout?: LayoutConfig'
      const offset = el.value.indexOf(sourceText) + sourceText.length
      el.focus()
      el.setSelectionRange(offset, offset)
    })
    await textarea.press('ArrowLeft')
    await textarea.press('ArrowRight')
    await page.waitForTimeout(500)

    const beforeEnter = await previewPane.evaluate((el) => el.scrollTop)
    await startPreviewScrollSampling()
    await textarea.press('Enter')
    await page.waitForTimeout(800)
    const enterScrollDelta = await stopPreviewScrollSampling()
    expect(enterScrollDelta).toBeLessThan(12)

    await textarea.type('random')
    await page.waitForTimeout(800)
    const afterText = await previewPane.evaluate((el) => el.scrollTop)
    expect(Math.abs(afterText - beforeEnter)).toBeLessThan(12)
  })

  test('preview mode TOC links scroll the live preview pane', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const split = page.locator('.description-preview-split')
    await expect(split).toBeVisible()

    const textarea = page.locator('.description-preview-textarea')
    await expect(textarea).toBeVisible()

    const introLines = Array.from({ length: 90 }, (_, i) => `- Intro line ${i + 1}`).join('\n')
    const deepLines = Array.from({ length: 160 }, (_, i) => `- Deep line ${i + 1}`).join('\n')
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
    await expect
      .poll(async () => previewPane.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(120)

    const deepLink = previewPane.locator('.markdown-toc a', { hasText: 'Deep Section' }).first()
    await expect(deepLink).toBeVisible()
    const deepHref = await deepLink.getAttribute('href')
    const deepId = deepHref?.replace(/^#/, '').trim()
    if (!deepId) throw new Error('Missing TOC href for Deep Section link')

    const initialPreviewScroll = await previewPane.evaluate((el) => el.scrollTop)
    const initialTargetTop = await previewPane.evaluate((el, targetId) => {
      const selector =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? `#${CSS.escape(targetId)}`
          : `#${targetId.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1')}`
      const target = el.querySelector<HTMLElement>(selector)
      if (!target) return null
      const paneRect = el.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      return targetRect.top - paneRect.top
    }, deepId)
    if (initialTargetTop === null)
      throw new Error('Deep Section heading not found before TOC click')

    await deepLink.click()
    await expect
      .poll(async () => previewPane.evaluate((el) => el.scrollTop), { timeout: 5000 })
      .not.toBe(initialPreviewScroll)

    const deepPosition = await previewPane.evaluate((el, targetId) => {
      const selector =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? `#${CSS.escape(targetId)}`
          : `#${targetId.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1')}`
      const target = el.querySelector<HTMLElement>(selector)
      if (!target) return null
      const paneRect = el.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      return {
        top: targetRect.top - paneRect.top,
        scrollTop: el.scrollTop,
      }
    }, deepId)

    if (!deepPosition) throw new Error('Deep Section heading not found after TOC navigation')
    expect(Math.abs(deepPosition.scrollTop - initialPreviewScroll)).toBeGreaterThan(5)
    expect(Math.abs(deepPosition.top - initialTargetTop)).toBeGreaterThan(5)
  })

  test('plugin architecture preview scroll keeps a focused editor in sync', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()
    await expect(textarea).toBeVisible()
    await expect(previewPane).toBeVisible()

    const markdown = await loadPluginArchitectureFixture()
    await textarea.fill(markdown)

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(120)
    await expect
      .poll(async () => previewPane.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(120)

    await textarea.evaluate((el) => {
      el.scrollTop = 0
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })
    await textarea.click({ position: { x: 80, y: 60 } })
    await expect
      .poll(async () => textarea.evaluate((el) => document.activeElement === el))
      .toBe(true)

    await previewPane.evaluate((el) => {
      el.scrollTop = Math.max(0, (el.scrollHeight - el.clientHeight) * 0.6)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollTop), { timeout: 5000 })
      .toBeGreaterThan(40)
    const afterMidScroll = await textarea.evaluate((el) => el.scrollTop)

    await textarea.click({ position: { x: 100, y: 140 } })
    await expect
      .poll(async () => textarea.evaluate((el) => document.activeElement === el))
      .toBe(true)

    await previewPane.evaluate((el) => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - 8)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })

    await expect
      .poll(async () => textarea.evaluate((el) => el.scrollTop), { timeout: 5000 })
      .toBeGreaterThan(afterMidScroll)
  })

  test('plugin architecture editor scrolling stays source-aligned at increasing depths', async ({
    page,
  }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()
    await textarea.fill(await loadPluginArchitectureFixture())
    await expect(
      previewPane.getByRole('heading', { name: 'Plugin Architecture Guide' })
    ).toBeVisible()
    await page.waitForTimeout(800)

    const checkpoints = [
      { source: '### Import Plugins', heading: 'Import Plugins' },
      { source: '## Plugin Registry API', heading: 'Plugin Registry API' },
      { source: '## CLI Integration', heading: 'CLI Integration' },
    ]

    for (const checkpoint of checkpoints) {
      const heading = previewPane.getByRole('heading', {
        name: checkpoint.heading,
        exact: true,
      })
      const sourceTop = await editorSourceViewportTop(textarea, checkpoint.source)
      await textarea.evaluate((el, viewportTop) => {
        const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight)
        el.scrollTop = Math.max(0, Math.min(maxScrollTop, el.scrollTop + viewportTop - 10))
        el.dispatchEvent(new Event('scroll', { bubbles: true }))
      }, sourceTop)

      await expect
        .poll(async () => Math.abs(await previewElementViewportTop(heading)), { timeout: 5000 })
        .toBeLessThan(40)
    }

    for (const checkpoint of checkpoints) {
      const heading = previewPane.getByRole('heading', {
        name: checkpoint.heading,
        exact: true,
      })
      const headingTop = await previewElementViewportTop(heading)
      await previewPane.evaluate((pane, viewportTop) => {
        const maxScrollTop = Math.max(0, pane.scrollHeight - pane.clientHeight)
        pane.scrollTop = Math.max(0, Math.min(maxScrollTop, pane.scrollTop + viewportTop - 12))
        pane.dispatchEvent(new Event('scroll', { bubbles: true }))
      }, headingTop)

      await expect
        .poll(async () => Math.abs(await editorSourceViewportTop(textarea, checkpoint.source)), {
          timeout: 5000,
        })
        .toBeLessThan(40)
    }
  })

  test('undo keeps the caret and preview on the edit it reverted', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()

    // A generated document keeps the deep and shallow edit sites stable regardless of doc content.
    const sections = Array.from({ length: 200 }, (_, index) => {
      const section = index + 1
      return `## Section ${section}\n\nParagraph body for section ${section} with enough text to give the rendered block a realistic height.\n`
    }).join('\n')
    await textarea.fill(sections)
    await expect(previewPane.getByRole('heading', { name: 'Section 1', exact: true })).toBeVisible({
      timeout: 10_000,
    })

    const caretAt = async (marker: string) => {
      await textarea.evaluate((el, source) => {
        const offset = el.value.indexOf(source) + source.length
        el.focus()
        el.setSelectionRange(offset, offset)
      }, marker)
      await textarea.press('ArrowRight')
      await page.waitForTimeout(700)
    }
    const caretOffset = () => textarea.evaluate((el) => el.selectionStart)
    const previewScrollTop = () => previewPane.evaluate((el) => Math.round(el.scrollTop))

    // Edit deep in the document so the editor records a history entry with a distant caret.
    await caretAt('## Section 150')
    await textarea.type('ZZ', { delay: 40 })
    await page.waitForTimeout(700)
    const deepCaret = await caretOffset()

    // Move far away and add a blank line there.
    await caretAt('## Section 20')
    const caretBeforeEnter = await caretOffset()
    const previewBeforeEnter = await previewScrollTop()

    await textarea.press('Enter')
    await page.waitForTimeout(700)
    expect(await caretOffset()).toBe(caretBeforeEnter + 1)

    await textarea.press('ControlOrMeta+z')
    await page.waitForTimeout(900)

    const caretAfterUndo = await caretOffset()
    const previewAfterUndo = await previewScrollTop()

    // The blank line is gone, and neither the caret nor the preview followed the earlier deep edit.
    expect(await textarea.inputValue()).not.toContain('## Section 20\n\n\n')
    expect(Math.abs(caretAfterUndo - caretBeforeEnter)).toBeLessThanOrEqual(2)
    expect(Math.abs(caretAfterUndo - deepCaret)).toBeGreaterThan(1000)
    expect(Math.abs(previewAfterUndo - previewBeforeEnter)).toBeLessThan(24)
  })

  test('swapping the preview side keeps the caret and both scroll positions', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()

    const sections = Array.from({ length: 80 }, (_, index) => {
      const section = index + 1
      return `## Section ${section}\n\nParagraph body for section ${section} with enough text to give the rendered block height.\n`
    }).join('\n')
    await textarea.fill(sections)
    await expect(previewPane.getByRole('heading', { name: 'Section 1', exact: true })).toBeVisible({
      timeout: 10_000,
    })

    // Park the caret deep in the document so there is a position worth losing.
    await textarea.evaluate((el) => {
      const marker = '## Section 30'
      const offset = el.value.indexOf(marker) + marker.length
      el.focus()
      el.setSelectionRange(offset, offset)
    })
    await textarea.press('ArrowRight')
    await page.waitForTimeout(800)

    const paneOrder = () =>
      page.evaluate(() => {
        const editor = document.querySelector('.description-pane-editor')
        const preview = document.querySelector('.description-preview-pane')
        if (!(editor instanceof HTMLElement) || !(preview instanceof HTMLElement)) {
          throw new Error('Split panes not found')
        }
        return editor.getBoundingClientRect().left < preview.getBoundingClientRect().left
          ? 'editor-first'
          : 'preview-first'
      })

    const caretBefore = await textarea.evaluate((el) => el.selectionStart)
    const editorScrollBefore = await textarea.evaluate((el) => Math.round(el.scrollTop))
    const previewScrollBefore = await previewPane.evaluate((el) => Math.round(el.scrollTop))
    expect(editorScrollBefore).toBeGreaterThan(40)
    expect(previewScrollBefore).toBeGreaterThan(40)
    expect(await paneOrder()).toBe('editor-first')

    await page.locator('.desktop-panel-controls .preview-swap-btn').click()
    await page.waitForTimeout(900)

    // The panes trade places visually, but the editing position survives: swapping the JSX
    // children instead rebuilds both subtrees and resets caret and scroll to the top.
    expect(await paneOrder()).toBe('preview-first')
    expect(await textarea.evaluate((el) => el.selectionStart)).toBe(caretBefore)
    expect(await textarea.evaluate((el) => Math.round(el.scrollTop))).toBe(editorScrollBefore)
    expect(
      Math.abs((await previewPane.evaluate((el) => Math.round(el.scrollTop))) - previewScrollBefore)
    ).toBeLessThan(40)

    // Swapping back restores the original layout without disturbing the position either.
    await page.locator('.desktop-panel-controls .preview-swap-btn').click()
    await page.waitForTimeout(900)
    expect(await paneOrder()).toBe('editor-first')
    expect(await textarea.evaluate((el) => el.selectionStart)).toBe(caretBefore)
    expect(await textarea.evaluate((el) => Math.round(el.scrollTop))).toBe(editorScrollBefore)
  })

  test('formatting a code block takes one click and moves neither pane', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()

    const sections = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => {
        const section = from + index
        return `## Section ${section}\n\nParagraph body for section ${section} with enough text to give the rendered block height.\n`
      }).join('\n')
    const uglyJson = [
      '```json',
      '{"name":"typograph","version":"1.0.0","nested":{"a":1,"b":[1,2,3],"c":{"d":true}}}',
      '```',
    ].join('\n')

    await textarea.fill([sections(1, 20), uglyJson, '', sections(21, 40)].join('\n'))
    await expect(previewPane.getByRole('heading', { name: 'Section 1', exact: true })).toBeVisible({
      timeout: 10_000,
    })
    await page.waitForTimeout(800)

    // The user is mid-edit with the caret parked well above the block they are about to format.
    await textarea.evaluate((el) => {
      const marker = '## Section 18'
      const offset = el.value.indexOf(marker) + marker.length
      el.focus()
      el.setSelectionRange(offset, offset)
    })
    await textarea.press('ArrowRight')
    await page.waitForTimeout(700)

    // Bring the block into view the way scrolling the preview would.
    await previewPane.evaluate((el) => {
      const shell = el.querySelector('.markdown-code-block-shell')
      if (!(shell instanceof HTMLElement)) throw new Error('Code block not rendered')
      const delta =
        shell.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight * 0.3
      el.scrollTop = Math.max(0, el.scrollTop + delta)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })
    await page.waitForTimeout(900)

    const viewState = () =>
      page.evaluate(() => {
        const input = document.querySelector(
          '.description-preview-textarea'
        ) as HTMLTextAreaElement | null
        const pane = document.querySelector('.description-preview-pane') as HTMLElement | null
        const shell = pane?.querySelector('.markdown-code-block-shell')
        if (!input || !pane) throw new Error('Split panes not found')
        return {
          editorScroll: Math.round(input.scrollTop),
          previewScroll: Math.round(pane.scrollTop),
          caret: input.selectionStart,
          blockTop:
            shell instanceof HTMLElement
              ? Math.round(shell.getBoundingClientRect().top - pane.getBoundingClientRect().top)
              : -1,
        }
      })

    const before = await viewState()
    expect(before.blockTop).toBeGreaterThan(0)

    // A single click must format: taking focus used to rebuild the button between mousedown and
    // mouseup, which swallowed the first click entirely.
    await previewPane.locator('.markdown-code-format-button').first().click()
    await expect
      .poll(async () => textarea.inputValue(), { timeout: 10_000 })
      .toContain('"name": "typograph"')
    await page.waitForTimeout(900)

    // Nothing the user was looking at may move.
    const after = await viewState()
    expect(after.caret).toBe(before.caret)
    expect(after.editorScroll).toBe(before.editorScroll)
    expect(Math.abs(after.previewScroll - before.previewScroll)).toBeLessThan(24)
    expect(Math.abs(after.blockTop - before.blockTop)).toBeLessThan(24)
  })

  test('formatting a code block above the viewport keeps both panes on the same content', async ({
    page,
  }) => {
    // The case that raw scrollTop preservation gets wrong: rewriting a block above the fold
    // changes the height of everything under it, so the same offset then frames different text,
    // and the two panes drift because only one of them moved.
    await page.locator('.react-flow__node').first().click()
    await page.locator('button.preview-btn').click()

    const textarea = page.locator('.description-preview-textarea').first()
    const previewPane = page.locator('.description-preview-pane').first()

    const sections = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => {
        const section = from + index
        return `## Section ${section}\n\nParagraph body for section ${section} with enough text to give the rendered block height.\n`
      }).join('\n')
    const uglyJson = [
      '```json',
      '{"name":"typograph","version":"1.0.0","nested":{"a":1,"b":[1,2,3],"c":{"d":true}}}',
      '```',
    ].join('\n')

    await textarea.fill([sections(1, 8), uglyJson, '', sections(9, 50)].join('\n'))
    await expect(previewPane.getByRole('heading', { name: 'Section 1', exact: true })).toBeVisible({
      timeout: 10_000,
    })
    await page.waitForTimeout(800)

    // Park the caret and both viewports well below the block about to be formatted.
    await textarea.evaluate((el) => {
      const marker = '## Section 30'
      const offset = el.value.indexOf(marker) + marker.length
      el.focus()
      el.setSelectionRange(offset, offset)
    })
    await textarea.press('ArrowRight')
    await page.waitForTimeout(700)

    await previewPane.evaluate((el) => {
      const heading = Array.from(el.querySelectorAll('h2')).find((node) =>
        (node.textContent ?? '').includes('Section 30')
      )
      if (!(heading instanceof HTMLElement)) throw new Error('Section 30 not rendered')
      const delta =
        heading.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        el.clientHeight * 0.25
      el.scrollTop = Math.max(0, el.scrollTop + delta)
      el.dispatchEvent(new Event('scroll', { bubbles: true }))
    })
    await page.waitForTimeout(900)

    const viewState = () =>
      page.evaluate(() => {
        const input = document.querySelector(
          '.description-preview-textarea'
        ) as HTMLTextAreaElement | null
        const pane = document.querySelector('.description-preview-pane') as HTMLElement | null
        if (!input || !pane) throw new Error('Split panes not found')

        const headingAt = (root: HTMLElement, ratio: number): string => {
          const rootRect = root.getBoundingClientRect()
          const probeY = rootRect.top + root.clientHeight * ratio
          const probeX = rootRect.left + root.clientWidth * 0.5
          const hit = document.elementFromPoint(probeX, probeY)
          const heading = hit?.closest('h1, h2, h3, h4, h5, h6')
          return heading?.textContent?.trim() ?? ''
        }

        return {
          editorScroll: Math.round(input.scrollTop),
          previewScroll: Math.round(pane.scrollTop),
          caret: input.selectionStart,
          previewHeading: headingAt(pane, 0.3),
          editorVisible: input.value
            .slice(Math.max(0, input.selectionStart - 40), input.selectionStart + 80)
            .includes('Section 30'),
        }
      })

    const before = await viewState()
    expect(before.editorScroll).toBeGreaterThan(200)
    expect(before.previewScroll).toBeGreaterThan(200)
    expect(before.previewHeading).toContain('Section 30')
    expect(before.editorVisible).toBe(true)

    // Format without scrolling the block into view: click() would auto-scroll it, so the pointer
    // is synthesised at the button's off-screen coordinates instead.
    await previewPane
      .locator('.markdown-code-format-button')
      .first()
      .evaluate((button) => {
        if (!(button instanceof HTMLButtonElement)) throw new Error('Format button missing')
        button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
        button.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }))
        button.click()
      })
    await expect
      .poll(async () => textarea.inputValue(), { timeout: 10_000 })
      .toContain('"name": "typograph"')
    await page.waitForTimeout(1100)

    const after = await viewState()
    // The caret stays on the same characters (its raw offset grows with the rewrite above it), and
    // both panes keep showing Section 30. Raw scroll offsets are allowed — and expected — to move,
    // because the edit above them grew; what is visible must not.
    const caretText = await textarea.evaluate((el) =>
      el.value.slice(Math.max(0, el.selectionStart - 20), el.selectionStart + 40)
    )
    expect(caretText).toContain('Section 30')
    expect(after.caret).toBeGreaterThan(before.caret)
    expect(after.previewHeading).toContain('Section 30')
    expect(after.editorVisible).toBe(true)
    expect(Math.abs(after.editorScroll - before.editorScroll)).toBeGreaterThan(0)
    expect(Math.abs(after.previewScroll - before.previewScroll)).toBeGreaterThan(0)
  })

  test('mermaid fullscreen popout opens from focus mode', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()

    await page.locator('.desktop-panel-controls .preview-btn').click()
    await page.locator('.desktop-panel-controls .preview-focus-btn').click()

    const textarea = page.locator('.description-preview-textarea')
    await expect(textarea).toBeVisible()
    await textarea.fill(['## Preview', '', '```mermaid', 'graph TD', '  A --> B', '```'].join('\n'))

    const openFullscreenButton = page
      .locator('.description-preview-pane .mermaid-rendered')
      .getByLabel('Open mermaid fullscreen preview')
      .first()
    await expect(openFullscreenButton).toBeVisible()
    await openFullscreenButton.click()

    const dialog = page.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Mermaid Preview')).toBeVisible()

    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('.description-preview-split')).toBeVisible()
    await expect(textarea).toBeVisible()
  })

  test('mermaid zoom lock resets pan and zoom state in preview mode', async ({ page }) => {
    await page.locator('.react-flow__node').first().click()
    await page.locator('.desktop-panel-controls .preview-btn').click()
    await page.locator('.desktop-panel-controls .preview-focus-btn').click()

    const textarea = page.locator('.description-preview-textarea')
    await expect(textarea).toBeVisible()
    await textarea.fill(['## Preview', '', '```mermaid', 'graph TD', '  A --> B', '```'].join('\n'))

    const previewDiagram = page.locator('.description-preview-pane .mermaid-rendered').first()
    await expect(previewDiagram).toBeVisible()
    await expect(previewDiagram.locator('.mermaid-canvas svg').first()).toBeVisible()
    await expect
      .poll(async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => svg.textContent || '')
      )
      .toContain('A')
    await expect
      .poll(async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => svg.textContent || '')
      )
      .toContain('B')

    await ensureMermaidZoomUnlocked(previewDiagram)
    const zoomIn = previewDiagram.getByRole('button', { name: /zoom in mermaid diagram/i })
    await expect(zoomIn).toBeVisible()
    await zoomIn.click()

    const viewport = previewDiagram.locator('.mermaid-viewport').first()
    const canvas = previewDiagram.locator('.mermaid-canvas-transform').first()
    await expect(viewport).toBeVisible()
    await expect
      .poll(async () =>
        canvas.evaluate((el) => {
          const transform = el.style.transform || ''
          const match = transform.match(/scale\(([^)]+)\)/)
          if (!match) return 1
          return Number.parseFloat(match[1])
        })
      )
      .toBeGreaterThan(1.1)

    const viewportBox = await viewport.boundingBox()
    if (!viewportBox) throw new Error('Viewport is not interactable')
    await page.mouse.move(
      viewportBox.x + viewportBox.width * 0.55,
      viewportBox.y + viewportBox.height * 0.55
    )
    await page.mouse.down()
    await page.mouse.move(
      viewportBox.x + viewportBox.width * 0.72,
      viewportBox.y + viewportBox.height * 0.68,
      {
        steps: 8,
      }
    )
    await page.mouse.up()

    const lockZoomControls = previewDiagram.getByRole('button', {
      name: /^Lock mermaid zoom controls$/i,
    })
    await lockZoomControls.click()
    await expect(
      previewDiagram.getByRole('button', { name: /^Unlock mermaid zoom controls$/i })
    ).toBeVisible()
    await expect(canvas).toHaveAttribute('style', /translate\(0px, 0px\) scale\(1\)/)
  })

  for (const theme of ['dark', 'tron'] as const) {
    test(`mermaid zoom lock preserves readable styles in ${theme} theme`, async ({ page }) => {
      await page.evaluate((nextTheme) => {
        localStorage.setItem('diagram-manager.theme', nextTheme)
      }, theme)
      await page.reload()
      await expect(page.locator('.react-flow__renderer')).toBeVisible()
      await page.waitForSelector('.react-flow__node', { timeout: 10000 })

      await page.locator('.react-flow__node').first().click()
      await page.locator('.desktop-panel-controls .preview-btn').click()
      await page.locator('.desktop-panel-controls .preview-focus-btn').click()

      const textarea = page.locator('.description-preview-textarea')
      await expect(textarea).toBeVisible()
      await textarea.fill(
        [
          '## Preview',
          '',
          '```mermaid',
          '---',
          'config:',
          '  theme: neutral',
          '  layout: elk',
          '  look: handDrawn',
          '---',
          'flowchart TB',
          '  subgraph app["application"]',
          '    O["✨ Orchestrator"]',
          '    PL["📆 PlannerService"]',
          '    EX["fa:fa-tasks TaskGroupExecutorService"]',
          '  end',
          '  subgraph infra["infra"]',
          '    MQ["MessageQueue<br>fa:fa-envelope"]',
          '    EB["fa:fa-bolt EventBus"]',
          '  end',
          '  subgraph dom["domain"]',
          '    CK(["fa:fa-database CheckpointRepository"])',
          '    CWR(["fa:fa-database ContextWindowRepository"])',
          '  end',
          '  O -- PlanProposal (what/why + TaskGroups) --> PL',
          '  O -- Execute TaskGroup --> EX',
          '  O -- enqueue TOOL_RESULT --> MQ',
          '  O -- emit metrics --> EB',
          '  O -- persist messages + summaries + metadata (thread_id, checkpoint_id, plan_version, tg_id, tool_call_id) --> CK',
          '  O -- distill/curate context given most recent inputs + previous checkpoint data --> CWR',
          '  style app fill:#FBF9F6',
          '  style infra fill:#FBF9F6',
          '  style dom fill:#FBF9F6',
          '```',
        ].join('\n')
      )

      const previewDiagram = page.locator('.description-preview-pane .mermaid-rendered').first()
      await expect(previewDiagram).toBeVisible()
      await expect(previewDiagram.locator('.mermaid-canvas svg').first()).toBeVisible()
      await expect
        .poll(async () =>
          previewDiagram
            .locator('.mermaid-canvas svg')
            .first()
            .evaluate((svg) => svg.textContent || '')
        )
        .toContain('CheckpointRepository')

      const readEdgeStroke = async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => {
            const edge = svg.querySelector(
              '.edgePath path, .flowchart-link, .messageLine0, .messageLine1, .relation'
            ) as SVGElement | null
            return edge ? getComputedStyle(edge).stroke : null
          })

      const readEdgeStrokeAttr = async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => {
            const edge = svg.querySelector(
              '.edgePath path, .flowchart-link, .messageLine0, .messageLine1, .relation'
            ) as SVGElement | null
            return edge?.getAttribute('stroke') || null
          })

      const readSampleLabelColor = async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => {
            const label =
              (svg.querySelector('.nodeLabel, .edgeLabel, .cluster-label') as HTMLElement | null) ||
              (svg.querySelector(
                'foreignObject span, foreignObject div, foreignObject p'
              ) as HTMLElement | null)
            if (!label) return null
            return getComputedStyle(label).color
          })

      const readSvgBackground = async () =>
        previewDiagram
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => getComputedStyle(svg).backgroundColor)

      const initialStroke = await readEdgeStroke()
      expect(initialStroke).not.toBeNull()
      expect(initialStroke || '').not.toMatch(/rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i)
      const initialStrokeAttr = await readEdgeStrokeAttr()
      expect(initialStrokeAttr || '').not.toMatch(
        /rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i
      )
      const initialLabelColor = await readSampleLabelColor()
      expect(initialLabelColor).not.toBeNull()
      expect(initialLabelColor || '').not.toMatch(
        /rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i
      )
      const initialSvgBackground = await readSvgBackground()
      expect(initialSvgBackground || 'transparent').not.toMatch(
        /rgb\(255,\s*255,\s*255\)|rgb\(248,\s*250,\s*252\)/i
      )

      await ensureMermaidZoomUnlocked(previewDiagram)
      const zoomIn = previewDiagram.getByRole('button', { name: /zoom in mermaid diagram/i })
      await expect(zoomIn).toBeVisible()
      await zoomIn.click()

      const lockZoomControls = previewDiagram.getByRole('button', {
        name: /^Lock mermaid zoom controls$/i,
      })
      await lockZoomControls.click()
      await expect(
        previewDiagram.getByRole('button', { name: /^Unlock mermaid zoom controls$/i })
      ).toBeVisible()

      const lockedStroke = await readEdgeStroke()
      expect(lockedStroke).not.toBeNull()
      expect(lockedStroke || '').not.toMatch(/rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i)
      const lockedStrokeAttr = await readEdgeStrokeAttr()
      expect(lockedStrokeAttr || '').not.toMatch(
        /rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i
      )
      const lockedLabelColor = await readSampleLabelColor()
      expect(lockedLabelColor).not.toBeNull()
      expect(lockedLabelColor || '').not.toMatch(
        /rgb\(248,\s*250,\s*252\)|rgb\(255,\s*255,\s*255\)/i
      )
      const lockedSvgBackground = await readSvgBackground()
      expect(lockedSvgBackground || 'transparent').not.toMatch(
        /rgb\(255,\s*255,\s*255\)|rgb\(248,\s*250,\s*252\)/i
      )
    })
  }
})
