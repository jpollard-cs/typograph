import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, describe, it, expect, vi } from 'vitest'

import { pluginRegistry } from '../../../../core/plugins/registry'
import { MAX_MARKDOWN_PREVIEW_CHARACTERS } from '../../../markdown/previewPolicy'
import * as markdownEnhancements from '../../../utils/markdownEnhancements'
import { DescriptionEditor, DEBOUNCE_DELAY, DEFAULT_DESCRIPTION_HEIGHT } from '../DescriptionEditor'

import type { TGraphDoc } from '../../../../core/graphSchema'
import type { ICodeBlockFormatterPlugin } from '../../../../core/plugins'

// Mock dependencies
vi.mock('prismjs', () => ({
  highlight: (code: string) => code,
  languages: { markdown: {} },
}))

vi.mock('prismjs/components/prism-markdown', () => ({}))
vi.mock('prismjs/components/prism-mermaid', () => ({}))
vi.mock('prismjs/themes/prism.css', () => ({}))

// Mock MermaidDiagram to verify props
const MockMermaidDiagram = vi.fn(({ code }) => <div data-testid="mermaid-preview">{code}</div>)
// Fix path: relative to __tests__/ is ../../../MermaidDiagram
vi.mock('../../../MermaidDiagram', () => ({
  MermaidDiagram: (props: any) => MockMermaidDiagram(props),
}))

// Mock Editor to expose underlying interactions
vi.mock('react-simple-code-editor', () => ({
  default: ({
    value,
    onValueChange,
    onFocus,
    onBlur,
    onKeyDown,
    onKeyUp,
    onClick,
    highlight,
    className,
    textareaClassName,
  }: any) => (
    <div data-testid="code-editor-root" className={className}>
      <textarea
        data-testid="code-editor"
        className={textareaClassName}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onClick={onClick}
      />
      <div data-testid="code-editor-highlight">
        {typeof highlight === 'function' ? highlight(value) : ''}
      </div>
    </div>
  ),
}))

const mockDoc: TGraphDoc = {
  kind: 'orchestrator.graph',
  title: 'Test Doc',
  theme: 'light',
  version: '1.0.0',
  snapshot: {
    nodes: [],
    edges: [],
  },
  events: [],
  configuration: {
    appearance: {
      mermaidTheme: 'default',
    },
  },
}

describe('DescriptionEditor', () => {
  beforeEach(() => {
    MockMermaidDiagram.mockClear()
  })

  it('copies all description content to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, 'clipboard')
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    try {
      render(<DescriptionEditor value="# Hello copy" onChange={() => {}} doc={mockDoc} />)

      fireEvent.click(screen.getByRole('button', { name: 'Copy all description content' }))

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith('# Hello copy')
        expect(
          screen.getByRole('button', { name: 'Copy all description content' })
        ).toHaveTextContent('Copied')
      })
    } finally {
      if (originalClipboard) {
        Object.defineProperty(window.navigator, 'clipboard', originalClipboard)
      } else {
        Reflect.deleteProperty(window.navigator, 'clipboard')
      }
    }
  })

  it('does not render preview split panes when preview mode is disabled', () => {
    const { container } = render(
      <DescriptionEditor value="Normal editor mode" onChange={() => {}} doc={mockDoc} />
    )

    expect(container.querySelector('.description-preview-split')).toBeNull()
    expect(container.querySelector('.description-preview-pane')).toBeNull()
    expect(container.querySelector('.description-preview-textarea')).toBeNull()
    expect(screen.getByTestId('code-editor')).toBeInTheDocument()
  })

  it('adds password-manager ignore hints to the description textarea', async () => {
    render(<DescriptionEditor value="Line 1" onChange={() => {}} doc={mockDoc} />)

    const textarea = screen.getByTestId('code-editor')
    await waitFor(() => {
      expect(textarea).toHaveAttribute('data-form-type', 'other')
      expect(textarea).toHaveAttribute('data-1p-ignore', 'true')
      expect(textarea).toHaveAttribute('data-op-ignore', 'true')
      expect(textarea).toHaveAttribute('data-lpignore', 'true')
      expect(textarea).toHaveAttribute('data-bwignore', 'true')
      expect(textarea).toHaveAttribute('aria-autocomplete', 'none')
    })
  })

  it('skips markdown preprocessing and enhancement work while preview mode is off', () => {
    const preprocessSpy = vi.spyOn(markdownEnhancements, 'preprocessMarkdownExtensions')
    const componentSpy = vi.spyOn(markdownEnhancements, 'createMarkdownEnhancementComponents')

    render(
      <DescriptionEditor value="# Heading" onChange={() => {}} doc={mockDoc} previewMode={false} />
    )

    expect(preprocessSpy).not.toHaveBeenCalled()
    expect(componentSpy).not.toHaveBeenCalled()
  })

  it('keeps oversized documents editable without invoking markdown preprocessing', () => {
    const preprocessSpy = vi.spyOn(markdownEnhancements, 'preprocessMarkdownExtensions')
    preprocessSpy.mockClear()
    const oversizedValue = 'x'.repeat(MAX_MARKDOWN_PREVIEW_CHARACTERS + 1)

    const { container } = render(
      <DescriptionEditor value={oversizedValue} onChange={() => {}} doc={mockDoc} previewMode />
    )

    expect(container.querySelector('.description-preview-textarea')).toHaveValue(oversizedValue)
    expect(screen.getByRole('status')).toHaveTextContent('Preview unavailable for this document')
    expect(screen.getByRole('status')).toHaveTextContent('100,001 characters')
    expect(preprocessSpy).not.toHaveBeenCalled()
    preprocessSpy.mockRestore()
  })

  it('switches to plain-text mode for very large documents', () => {
    const largeValue = `# Heading\n${'line\n'.repeat(1800)}`
    const { container } = render(
      <DescriptionEditor value={largeValue} onChange={() => {}} doc={mockDoc} />
    )

    const editorRoot = container.querySelector('.code-editor')
    expect(editorRoot).not.toBeNull()
    expect(editorRoot?.className).toContain('code-editor-plain-text')

    const highlight = container.querySelector('[data-testid="code-editor-highlight"]')
    if (highlight) {
      expect(highlight.textContent).toBe('')
    }
  })

  it('keeps the same focused editor surface for TOC-heavy preview docs while typing', async () => {
    const tocHeavyValue = [
      '# Heading',
      '',
      '[TOC]',
      '',
      ...Array.from({ length: 220 }, (_, idx) => `## Section ${idx + 1}`),
    ].join('\n')

    const { container } = render(
      <DescriptionEditor value={tocHeavyValue} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const editorRoot = screen.getByTestId('code-editor-root')
    const textarea = screen.getByTestId('code-editor')

    expect(editorRoot.className).not.toContain('code-editor-plain-text')

    act(() => textarea.focus())
    expect(document.activeElement).toBe(textarea)
    fireEvent.change(textarea, { target: { value: `${tocHeavyValue}\n` } })

    await waitFor(() => {
      const nextEditorRoot = container.querySelector('.code-editor')
      expect(nextEditorRoot).toBe(editorRoot)
      expect(nextEditorRoot?.className ?? '').not.toContain('code-editor-plain-text')
      expect(document.activeElement).toBe(textarea)
    })
  })

  it('debounces preview updates while typing in focused editor', async () => {
    const { container } = render(
      <DescriptionEditor
        value="initial preview text"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
      />
    )
    const textarea = screen.getByTestId('code-editor')
    const preview = container.querySelector('.description-markdown-preview')

    expect(preview?.textContent).toContain('initial preview text')

    fireEvent.focus(textarea)
    fireEvent.change(textarea, { target: { value: 'updated preview text' } })

    expect(preview?.textContent).toContain('initial preview text')

    await waitFor(() => {
      expect(preview?.textContent).toContain('updated preview text')
    })
  })

  it('updates mermaid preview when cursor moves between blocks', () => {
    const markdownContent = `
# Header

\`\`\`mermaid
graph TD
  A --> B
\`\`\`

Text between

\`\`\`mermaid
sequenceDiagram
  Alice->>Bob: Hello
\`\`\`
`

    render(<DescriptionEditor value={markdownContent} onChange={() => {}} doc={mockDoc} />)

    const textarea = screen.getByTestId('code-editor')

    if (!(textarea instanceof HTMLTextAreaElement)) {
      throw new Error('Element is not a textarea')
    }

    // 1. Simulate cursor in the first block
    const index1 = markdownContent.indexOf('graph TD')
    textarea.setSelectionRange(index1, index1)
    fireEvent.click(textarea)

    expect(MockMermaidDiagram).toHaveBeenLastCalledWith(
      expect.objectContaining({
        code: expect.stringContaining('graph TD'),
      })
    )

    // 2. Simulate cursor in the second block
    const index2 = markdownContent.indexOf('sequenceDiagram')
    textarea.setSelectionRange(index2, index2)
    fireEvent.click(textarea)

    expect(MockMermaidDiagram).toHaveBeenLastCalledWith(
      expect.objectContaining({
        code: expect.stringContaining('sequenceDiagram'),
      })
    )
  })

  it('does not show Mermaid Preview for ```mermaid nested inside another fence', () => {
    MockMermaidDiagram.mockClear()
    const markdownContent = [
      '```markdown',
      'Example:',
      '```mermaid',
      'graph TD',
      'A-->B',
      '```',
      '```',
    ].join('\n')

    const { container } = render(
      <DescriptionEditor value={markdownContent} onChange={() => {}} doc={mockDoc} />
    )

    expect(container.querySelector('.mermaid-preview-container')).toBeNull()
    expect(MockMermaidDiagram).not.toHaveBeenCalled()
  })

  it('highlights find matches in the editor highlight layer', () => {
    const { container } = render(
      <DescriptionEditor value={'alpha beta alpha\n'} onChange={() => {}} doc={mockDoc} />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Find and replace in description' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find' }), {
      target: { value: 'alpha' },
    })

    const highlight = container.querySelector('[data-testid="code-editor-highlight"]')
    expect(highlight?.innerHTML).toContain('description-find-mark')
    expect(highlight?.innerHTML).toContain('description-find-mark-current')
  })

  it('defaults to first block if cursor is outside any block', () => {
    const markdownContent = `
\`\`\`mermaid
graph TD
  A --> B
\`\`\`

Text outside
`
    render(<DescriptionEditor value={markdownContent} onChange={() => {}} doc={mockDoc} />)

    const textarea = screen.getByTestId('code-editor')

    if (!(textarea instanceof HTMLTextAreaElement)) {
      throw new Error('Element is not a textarea')
    }

    // Cursor at the very end
    textarea.setSelectionRange(markdownContent.length, markdownContent.length)
    fireEvent.click(textarea)

    // Should still show the first one as fallback
    expect(MockMermaidDiagram).toHaveBeenLastCalledWith(
      expect.objectContaining({
        code: expect.stringContaining('graph TD'),
      })
    )
  })

  it('debounces onChange calls to the parent component', () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    const markdownContent = 'Initial'

    render(<DescriptionEditor value={markdownContent} onChange={onChange} doc={mockDoc} />)
    const textarea = screen.getByTestId('code-editor')

    fireEvent.change(textarea, { target: { value: 'Updated' } })

    // Should update local value immediately (visible in textarea)
    expect(textarea).toHaveValue('Updated')

    // But parent onChange should be debounced
    expect(onChange).not.toHaveBeenCalled()

    // Fast-forward time
    vi.advanceTimersByTime(DEBOUNCE_DELAY)

    expect(onChange).toHaveBeenCalledWith('Updated')
    vi.useRealTimers()
  })

  it('updates its internal value from props only when not actively editing', () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    const { rerender } = render(
      <DescriptionEditor value="Initial" onChange={onChange} doc={mockDoc} />
    )
    const textarea = screen.getByTestId('code-editor')

    // 1. External update when NOT editing -> should update
    rerender(<DescriptionEditor value="External Update" onChange={onChange} doc={mockDoc} />)
    expect(textarea).toHaveValue('External Update')

    // 2. Start editing (sets isEditing = true)
    fireEvent.focus(textarea) // Trigger focus to set isEditing
    fireEvent.change(textarea, { target: { value: 'User Typing' } })
    expect(textarea).toHaveValue('User Typing') // Local update matches

    // 3. External update WHILE editing -> should be ignored locally
    rerender(<DescriptionEditor value="External Conflict" onChange={onChange} doc={mockDoc} />)
    expect(textarea).toHaveValue('User Typing') // Should NOT be 'External Conflict'

    // 4. Finish editing (blur the input)
    fireEvent.blur(textarea)
    // isEditing should now be false (onChange called immediately on blur)
    expect(onChange).toHaveBeenCalledWith('User Typing')

    // 5. External update AFTER editing -> should update again
    rerender(<DescriptionEditor value="New External" onChange={onChange} doc={mockDoc} />)
    expect(textarea).toHaveValue('New External')

    vi.useRealTimers()
  })

  it('renders split editor/preview layout in preview mode', () => {
    const { container } = render(
      <DescriptionEditor value="**Hello** preview" onChange={() => {}} doc={mockDoc} previewMode />
    )

    const splitContainer = container.querySelector('.description-preview-split')
    expect(splitContainer).not.toBeNull()
    expect(splitContainer).toHaveClass('editor-left')
    expect(splitContainer?.firstElementChild).toHaveClass('description-pane-editor')
    expect(splitContainer?.lastElementChild).toHaveClass('description-preview-pane')
    expect(container.querySelector('.description-preview-pane')).not.toBeNull()
    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  it('swaps the preview side without rebuilding either pane', () => {
    // The sides are swapped with flex `order` so that the panes keep their DOM identity. Reordering
    // the children instead rebuilds both subtrees, discarding caret, focus and scroll position.
    const { container, rerender } = render(
      <DescriptionEditor
        value="**Hello** preview"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
        previewEditorSide="left"
      />
    )

    const splitContainer = container.querySelector('.description-preview-split')
    const editorPane = container.querySelector('.description-pane-editor')
    const previewPane = container.querySelector('.description-preview-pane')
    const textarea = screen.getByTestId('code-editor')

    rerender(
      <DescriptionEditor
        value="**Hello** preview"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
        previewEditorSide="right"
      />
    )

    expect(splitContainer).toHaveClass('editor-right')
    expect(container.querySelector('.description-pane-editor')).toBe(editorPane)
    expect(container.querySelector('.description-preview-pane')).toBe(previewPane)
    expect(screen.getByTestId('code-editor')).toBe(textarea)

    // DOM order stays editor-first in both layouts; only the rendered order changes.
    expect(splitContainer?.firstElementChild).toHaveClass('description-pane-editor')
    expect(splitContainer?.lastElementChild).toHaveClass('description-preview-pane')
  })

  it('shows a format action for supported fenced code blocks in preview mode', async () => {
    const formatter: ICodeBlockFormatterPlugin = {
      id: 'test-json-formatter',
      label: 'Test JSON formatter',
      languages: ['json'],
      format: vi.fn((source: string) => {
        const parsed = JSON.parse(source) as Record<string, unknown>
        return Promise.resolve(JSON.stringify(parsed, null, 2))
      }),
    }

    const formatterSpy = vi
      .spyOn(pluginRegistry, 'findCodeBlockFormatterPlugin')
      .mockReturnValue(formatter)
    const onChange = vi.fn()
    const markdownContent = ['```json', '{"name":"typograph","v":1}', '```'].join('\n')

    render(
      <DescriptionEditor value={markdownContent} onChange={onChange} doc={mockDoc} previewMode />
    )

    const button = screen.getByRole('button', { name: 'Format json code block' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        ['```json', '{', '  "name": "typograph",', '  "v": 1', '}', '```'].join('\n')
      )
    })

    formatterSpy.mockRestore()
  })

  it('preserves multiline whitespace in preview after formatting a fenced code block', async () => {
    const formatter: ICodeBlockFormatterPlugin = {
      id: 'test-json-formatter-whitespace',
      label: 'Test JSON formatter whitespace',
      languages: ['json'],
      format: vi.fn((source: string) => {
        const parsed = JSON.parse(source) as Record<string, unknown>
        return Promise.resolve(JSON.stringify(parsed, null, 2))
      }),
    }

    const formatterSpy = vi
      .spyOn(pluginRegistry, 'findCodeBlockFormatterPlugin')
      .mockReturnValue(formatter)
    const markdownContent = ['```json', '{"name":"typograph","v":1}', '```'].join('\n')

    const { container } = render(
      <DescriptionEditor value={markdownContent} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const button = screen.getByRole('button', { name: 'Format json code block' })
    fireEvent.click(button)

    await waitFor(() => {
      const codeElement = container.querySelector('.description-preview-pane code.language-json')
      expect(codeElement).not.toBeNull()
      const textContent = codeElement?.textContent ?? ''
      expect(textContent).toContain('\n')
      expect(textContent).toContain('  "name": "typograph"')
      expect(textContent).toContain('  "v": 1')
    })

    formatterSpy.mockRestore()
  })

  it('renders plain markdown docs in preview mode instead of treating markdown separators as raw mermaid', () => {
    const markdownContent = [
      '# ADR-001',
      '',
      'This is regular markdown.',
      '',
      '## Section',
      '',
      '- item one',
      '- item two',
      '',
      '---',
      '',
      'After separator.',
    ].join('\n')

    const { container } = render(
      <DescriptionEditor value={markdownContent} onChange={() => {}} doc={mockDoc} previewMode />
    )

    expect(container.querySelector('.description-markdown-preview')).not.toBeNull()
    expect(screen.getByText('ADR-001')).toBeInTheDocument()
    expect(screen.getByText('After separator.')).toBeInTheDocument()
    expect(MockMermaidDiagram).not.toHaveBeenCalled()
  })

  it('supports swapping editor side in preview mode', () => {
    const { container } = render(
      <DescriptionEditor
        value="Preview side swap"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
        previewEditorSide="right"
      />
    )

    const splitContainer = container.querySelector('.description-preview-split')
    expect(splitContainer).not.toBeNull()
    expect(splitContainer).toHaveClass('editor-right')

    // The side is expressed with the class, which drives flex `order` in CSS. DOM order stays
    // editor-first in both layouts so that swapping sides never rebuilds a pane.
    expect(splitContainer?.firstElementChild).toHaveClass('description-pane-editor')
    expect(splitContainer?.lastElementChild).toHaveClass('description-preview-pane')
  })

  it('synchronizes live preview scroll with editor scroll in preview mode', async () => {
    const longText = Array.from({ length: 200 }, (_, idx) => `Line ${idx + 1}`).join('\n')
    const { container } = render(
      <DescriptionEditor value={longText} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const editorTextarea = container.querySelector(
      '.description-preview-textarea'
    ) as HTMLTextAreaElement
    const previewPane = container.querySelector('.description-preview-pane') as HTMLDivElement

    Object.defineProperty(editorTextarea, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(editorTextarea, 'clientHeight', { configurable: true, value: 500 })
    Object.defineProperty(editorTextarea, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 750,
    })

    Object.defineProperty(previewPane, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(previewPane, 'clientHeight', { configurable: true, value: 250 })
    Object.defineProperty(previewPane, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })

    fireEvent.scroll(editorTextarea)

    await waitFor(() => {
      expect(previewPane.scrollTop).toBeCloseTo(375, 0)
    })
  })

  it('aligns preview to cursor line when editor is focused but not scrollable', async () => {
    const longText = Array.from({ length: 120 }, (_, idx) => `Line ${idx + 1}`).join('\n')
    const { container } = render(
      <DescriptionEditor value={longText} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const editorTextarea = container.querySelector(
      '.description-preview-textarea'
    ) as HTMLTextAreaElement
    const previewPane = container.querySelector('.description-preview-pane') as HTMLDivElement

    // Editor has no overflow; preview still overflows.
    Object.defineProperty(editorTextarea, 'scrollHeight', { configurable: true, value: 500 })
    Object.defineProperty(editorTextarea, 'clientHeight', { configurable: true, value: 500 })
    Object.defineProperty(editorTextarea, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })

    Object.defineProperty(previewPane, 'scrollHeight', { configurable: true, value: 2400 })
    Object.defineProperty(previewPane, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(previewPane, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })

    const targetLine = 90
    const targetText = `Line ${targetLine}`
    const targetIndex = longText.indexOf(targetText)
    Object.defineProperty(editorTextarea, 'selectionStart', {
      configurable: true,
      writable: true,
      value: targetIndex,
    })
    Object.defineProperty(editorTextarea, 'selectionEnd', {
      configurable: true,
      writable: true,
      value: targetIndex,
    })

    fireEvent.focus(editorTextarea)
    fireEvent.select(editorTextarea)

    await waitFor(() => {
      expect(previewPane.scrollTop).toBeGreaterThan(0)
      expect(previewPane.scrollTop).toBeCloseTo(((targetLine - 1) / 119) * 1800, 0)
    })
  })

  it('applies explicit description panel height in preview mode', () => {
    const { container } = render(
      <DescriptionEditor
        value="Resizable panel"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
        height={420}
      />
    )

    const splitContainer = container.querySelector('.description-preview-split') as HTMLDivElement
    expect(splitContainer.style.height).toBe('420px')
  })

  it('fits description height to viewport in preview focus mode', async () => {
    const originalInnerHeight = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 })

    const { container, queryByRole } = render(
      <DescriptionEditor
        value="Focus mode"
        onChange={() => {}}
        doc={mockDoc}
        previewMode
        previewFocusMode
      />
    )

    const splitContainer = container.querySelector('.description-preview-split') as HTMLDivElement
    Object.defineProperty(splitContainer, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 0,
        y: 100,
        top: 100,
        left: 0,
        right: 800,
        bottom: 700,
        width: 800,
        height: 600,
        toJSON: () => ({}),
      }),
    })

    fireEvent(window, new Event('resize'))

    await waitFor(() => {
      expect(splitContainer.style.height).toBe('828px')
    })
    expect(queryByRole('separator', { name: /resize description panel/i })).toBeNull()

    Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalInnerHeight })
  })

  it('re-anchors the caret to the undone edit when the editor restores a stale selection', () => {
    // react-simple-code-editor stores the caret recorded when a history entry was created, so
    // undoing an edit made near the top of a document can restore a caret from an unrelated place.
    const original = 'alpha\n\nbravo\n\ncharlie\n\ndelta'
    const withBlankLine = 'alpha\n\n\nbravo\n\ncharlie\n\ndelta'
    const staleCaret = original.length

    render(
      <DescriptionEditor value={withBlankLine} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const textarea = screen.getByTestId<HTMLTextAreaElement>('code-editor')
    fireEvent.focus(textarea)
    textarea.setSelectionRange(7, 7)

    // Both modifiers are supplied so the chord matches whichever platform the suite runs on.
    fireEvent.keyDown(textarea, { keyCode: 90, ctrlKey: true, metaKey: true })

    // The editor applies the restored revision together with its stale recorded caret.
    fireEvent.change(textarea, {
      target: { value: original, selectionStart: staleCaret, selectionEnd: staleCaret },
    })

    expect(textarea.selectionStart).toBe(6)
    expect(textarea.selectionEnd).toBe(6)
  })

  it('leaves the caret untouched for edits that are not history navigation', () => {
    render(<DescriptionEditor value="alpha" onChange={() => {}} doc={mockDoc} previewMode />)

    const textarea = screen.getByTestId<HTMLTextAreaElement>('code-editor')
    fireEvent.focus(textarea)
    fireEvent.keyDown(textarea, { keyCode: 66, key: 'b' })
    fireEvent.change(textarea, {
      target: { value: 'alphab', selectionStart: 6, selectionEnd: 6 },
    })

    expect(textarea.selectionStart).toBe(6)
  })

  it('emits height changes when using keyboard resize controls', () => {
    const onHeightChange = vi.fn()
    const { container } = render(
      <DescriptionEditor
        value="Resize me"
        onChange={() => {}}
        doc={mockDoc}
        onHeightChange={onHeightChange}
      />
    )

    const resizeHandle = screen.getByRole('separator', { name: /resize description panel/i })
    fireEvent.keyDown(resizeHandle, { key: 'ArrowDown' })

    expect(onHeightChange).toHaveBeenCalledWith(DEFAULT_DESCRIPTION_HEIGHT + 24)
    const editorWrapper = container.querySelector('.editor-wrapper') as HTMLDivElement
    expect(editorWrapper.style.height).toBe(`${DEFAULT_DESCRIPTION_HEIGHT + 24}px`)
  })

  it('resizes description area via pointer drag', async () => {
    const onHeightChange = vi.fn()
    const { container } = render(
      <DescriptionEditor
        value="Drag resize"
        onChange={() => {}}
        doc={mockDoc}
        onHeightChange={onHeightChange}
      />
    )

    const resizeHandle = screen.getByRole('separator', { name: /resize description panel/i })

    fireEvent.pointerDown(resizeHandle, {
      pointerId: 1,
      clientY: 300,
      button: 0,
      pointerType: 'mouse',
    })
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientY: 340,
      pointerType: 'mouse',
    })
    fireEvent.pointerUp(window, {
      pointerId: 1,
      clientY: 340,
      pointerType: 'mouse',
    })

    await waitFor(() => {
      expect(onHeightChange).toHaveBeenCalledWith(DEFAULT_DESCRIPTION_HEIGHT + 40)
    })

    const editorWrapper = container.querySelector('.editor-wrapper') as HTMLDivElement
    expect(editorWrapper.style.height).toBe(`${DEFAULT_DESCRIPTION_HEIGHT + 40}px`)
  })

  it('supports find and replace from the description editor toolbar', async () => {
    const onChange = vi.fn()
    render(<DescriptionEditor value={'alpha beta alpha\n'} onChange={onChange} doc={mockDoc} />)

    fireEvent.click(screen.getByRole('button', { name: 'Find and replace in description' }))

    const findInput = screen.getByRole('searchbox', { name: 'Find' })
    fireEvent.change(findInput, { target: { value: 'alpha' } })
    expect(screen.getByText('1 of 2')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Next match' }))
    expect(screen.getByText('2 of 2')).toBeTruthy()
    await waitFor(() => {
      expect(findInput).toHaveFocus()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Show replace' }))
    const replaceInput = screen.getByRole('textbox', { name: 'Replace' })
    fireEvent.change(replaceInput, { target: { value: 'ALPHA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('ALPHA beta ALPHA\n')
    })
    await waitFor(() => {
      expect(replaceInput).toHaveFocus()
    })
  })

  it('supports regex find and replace from the description find bar', async () => {
    const onChange = vi.fn()
    render(<DescriptionEditor value={'a1 b22 c3\n'} onChange={onChange} doc={mockDoc} />)

    fireEvent.click(screen.getByRole('button', { name: 'Find and replace in description' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use regular expression' }))

    const findInput = screen.getByRole('searchbox', { name: 'Find' })
    fireEvent.change(findInput, { target: { value: String.raw`\d+` } })
    expect(screen.getByText('1 of 3')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Show replace' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Replace' }), {
      target: { value: '#' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('a# b# c#\n')
    })
  })

  it('does not yank preview back to a stale caret after preview-led scrolling', async () => {
    const longText = Array.from({ length: 200 }, (_, idx) => `Line ${idx + 1}`).join('\n')
    const { container } = render(
      <DescriptionEditor value={longText} onChange={() => {}} doc={mockDoc} previewMode />
    )

    const editorTextarea = container.querySelector(
      '.description-preview-textarea'
    ) as HTMLTextAreaElement
    const previewPane = container.querySelector('.description-preview-pane') as HTMLDivElement

    Object.defineProperty(editorTextarea, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(editorTextarea, 'clientHeight', { configurable: true, value: 500 })
    Object.defineProperty(editorTextarea, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })
    Object.defineProperty(editorTextarea, 'selectionStart', {
      configurable: true,
      writable: true,
      value: 0,
    })
    Object.defineProperty(editorTextarea, 'selectionEnd', {
      configurable: true,
      writable: true,
      value: 0,
    })

    Object.defineProperty(previewPane, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(previewPane, 'clientHeight', { configurable: true, value: 250 })
    Object.defineProperty(previewPane, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })

    previewPane.scrollTop = 600
    fireEvent.scroll(previewPane)

    await waitFor(() => {
      expect(editorTextarea.scrollTop).toBeGreaterThan(0)
    })

    const previewAfterScroll = previewPane.scrollTop
    const editorAfterScroll = editorTextarea.scrollTop

    // Simulate browser caret-reveal on focus pulling the editor back toward the caret.
    fireEvent.focus(editorTextarea)
    editorTextarea.scrollTop = 0
    fireEvent.scroll(editorTextarea)

    await waitFor(() => {
      expect(editorTextarea.scrollTop).toBeCloseTo(editorAfterScroll, 0)
      expect(previewPane.scrollTop).toBeCloseTo(previewAfterScroll, 0)
    })
  })
})
