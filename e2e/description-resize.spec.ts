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

    await expect.poll(async () => codeEditor.evaluate((el) => el.scrollTop)).toBeGreaterThan(40)
    await expect.poll(async () => textarea.evaluate((el) => el.scrollTop)).toBeLessThan(5)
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

    await codeEditor.evaluate((el) => {
      el.scrollTop = 0
    })
    await textarea.evaluate((el) => {
      el.setSelectionRange(0, 0)
      el.scrollTop = 0
    })
    await textarea.hover()
    await page.mouse.wheel(0, 1000)

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const codeEditorEl = document.querySelector('.code-editor') as HTMLElement | null
          const textareaEl = document.querySelector(
            '.code-editor-textarea'
          ) as HTMLTextAreaElement | null
          return {
            codeEditorScrollTop: codeEditorEl?.scrollTop ?? 0,
            textareaScrollTop: textareaEl?.scrollTop ?? 0,
            textareaSelectionStart: textareaEl?.selectionStart ?? null,
          }
        })
      )
      .toMatchObject({
        codeEditorScrollTop: expect.any(Number),
        textareaScrollTop: expect.any(Number),
        textareaSelectionStart: expect.any(Number),
      })

    const syncState = await page.evaluate(() => {
      const codeEditorEl = document.querySelector('.code-editor') as HTMLElement | null
      const textareaEl = document.querySelector(
        '.code-editor-textarea'
      ) as HTMLTextAreaElement | null
      return {
        codeEditorScrollTop: codeEditorEl?.scrollTop ?? 0,
        textareaScrollTop: textareaEl?.scrollTop ?? 0,
        textareaSelectionStart: textareaEl?.selectionStart ?? null,
      }
    })

    expect(syncState.codeEditorScrollTop).toBeGreaterThan(80)
    expect(syncState.textareaScrollTop).toBeLessThan(5)
    expect(syncState.textareaSelectionStart).toBe(0)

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
      .poll(async () => codeEditor.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(160)

    const rightPanel = page.locator('.right-panel')
    const panelScrollBefore = await rightPanel.evaluate((el) => el.scrollTop)

    await codeEditor.evaluate((el) => {
      el.scrollTop = 0
    })
    await textarea.evaluate((el) => {
      el.setSelectionRange(0, 0)
      el.scrollTop = 0
    })
    await codeEditor.hover()
    await page.mouse.wheel(0, 1000)

    await expect.poll(async () => codeEditor.evaluate((el) => el.scrollTop)).toBeGreaterThan(80)
    await expect.poll(async () => textarea.evaluate((el) => el.selectionStart ?? 0)).toBe(0)

    const panelScrollAfter = await rightPanel.evaluate((el) => el.scrollTop)
    expect(Math.abs(panelScrollAfter - panelScrollBefore)).toBeLessThan(16)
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
  })

  test('mermaid fullscreen lock resets pan and zoom state', async ({ page }) => {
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
    await expect(dialog.locator('.mermaid-canvas svg').first()).toBeVisible()

    const unlockZoomControls = dialog.getByRole('button', {
      name: /unlock mermaid zoom controls/i,
    })
    await unlockZoomControls.focus()
    await unlockZoomControls.press('Enter')
    await expect(dialog.getByRole('button', { name: /lock mermaid zoom controls/i })).toBeVisible()
    const zoomIn = dialog.getByRole('button', { name: /zoom in mermaid diagram/i })
    await expect(zoomIn).toBeVisible()
    await zoomIn.click()
    await zoomIn.click()

    const viewport = dialog.locator('.mermaid-viewport').first()
    const canvas = dialog.locator('.mermaid-canvas-transform').first()
    await expect(viewport).toBeVisible()
    await expect(canvas).toHaveAttribute('style', /scale\(1\.5\)/)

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

    const lockZoomControls = dialog.getByRole('button', { name: /lock mermaid zoom controls/i })
    await lockZoomControls.focus()
    await lockZoomControls.press('Enter')
    await expect(
      dialog.getByRole('button', { name: /unlock mermaid zoom controls/i })
    ).toBeVisible()
    await expect(canvas).toHaveAttribute('style', /translate\(0px, 0px\) scale\(1\)/)

    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
  })

  for (const theme of ['dark', 'tron'] as const) {
    test(`mermaid fullscreen zoom lock preserves readable styles in ${theme} theme`, async ({
      page,
    }) => {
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

      const openFullscreenButton = page
        .locator('.description-preview-pane .mermaid-rendered')
        .getByLabel('Open mermaid fullscreen preview')
        .first()
      await expect(openFullscreenButton).toBeVisible()
      await openFullscreenButton.click()

      const dialog = page.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
      await expect(dialog).toBeVisible()
      await expect(dialog.locator('.mermaid-canvas svg').first()).toBeVisible()

      const readEdgeStroke = async () =>
        dialog
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => {
            const edge = svg.querySelector(
              '.edgePath path, .flowchart-link, .messageLine0, .messageLine1, .relation'
            ) as SVGElement | null
            return edge ? getComputedStyle(edge).stroke : null
          })

      const readEdgeStrokeAttr = async () =>
        dialog
          .locator('.mermaid-canvas svg')
          .first()
          .evaluate((svg) => {
            const edge = svg.querySelector(
              '.edgePath path, .flowchart-link, .messageLine0, .messageLine1, .relation'
            ) as SVGElement | null
            return edge?.getAttribute('stroke') || null
          })

      const readSampleLabelColor = async () =>
        dialog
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
        dialog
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

      const unlockZoomControls = dialog.getByRole('button', {
        name: /unlock mermaid zoom controls/i,
      })
      await unlockZoomControls.focus()
      await unlockZoomControls.press('Enter')
      await expect(
        dialog.getByRole('button', { name: /lock mermaid zoom controls/i })
      ).toBeVisible()
      const zoomIn = dialog.getByRole('button', { name: /zoom in mermaid diagram/i })
      await expect(zoomIn).toBeVisible()
      await zoomIn.click()
      await zoomIn.click()

      const lockZoomControls = dialog.getByRole('button', {
        name: /lock mermaid zoom controls/i,
      })
      await lockZoomControls.focus()
      await lockZoomControls.press('Enter')
      await expect(
        dialog.getByRole('button', { name: /unlock mermaid zoom controls/i })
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

      await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toBeHidden()
    })
  }
})
