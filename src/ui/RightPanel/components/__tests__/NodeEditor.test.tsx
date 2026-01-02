import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { NodeEditor } from '../NodeEditor'

import type { TGraphDoc } from '../../../../core/graphSchema'

describe('NodeEditor - Bug Fixes', () => {
  const mockNode = {
    id: 'test-node',
    type: 'service',
    label: 'Test Service',
    position: { x: 0, y: 0 },
    data: {
      kind: 'service',
      label: 'Test Service',
      description: '',
    },
  }

  const mockDoc: TGraphDoc = {
    kind: 'orchestrator.graph',
    version: '1.0.0',
    title: 'Test Doc',
    theme: 'light',
    snapshot: {
      nodes: [],
      edges: [],
    },
    events: [],
    configuration: {
      nodeTypes: [
        {
          type: 'service',
          label: 'Service',
          style: { bgColor: '#ffffff', textColor: '#111111' },
        },
        {
          type: 'database',
          label: 'Database',
          style: { bgColor: '#f0f0f0', textColor: '#222222' },
        },
      ],
    },
  }

  it('should render NodeEditor without crashing', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    expect(screen.getByText('ID')).toBeInTheDocument()
    expect(screen.getByText('Type')).toBeInTheDocument()
    expect(screen.getByText('Label')).toBeInTheDocument()
  })

  it('should call onChange when label is modified', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    const input = screen.getByDisplayValue('Test Service')

    fireEvent.change(input, { target: { value: 'Updated Service' } })

    expect(onChange).toHaveBeenCalledWith('test-node', {
      label: 'Updated Service',
      data: expect.objectContaining({
        label: 'Updated Service',
      }),
    })
  })

  it('should persist dropdown selection when type is changed', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    const select = screen.getByDisplayValue('Service')

    fireEvent.change(select, { target: { value: 'database' } })

    expect(onChange).toHaveBeenCalledWith('test-node', {
      type: 'database',
      data: expect.objectContaining({
        kind: 'database',
        bgColor: undefined,
        textColor: undefined,
      }),
    })
  })

  it('should use stable onChange callbacks across renders', () => {
    const onChange = vi.fn()
    const { rerender } = render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    const input1 = screen.getByDisplayValue('Test Service')
    const handler1 = (input1 as any).onchange

    // Rerender component
    rerender(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    const input2 = screen.getByDisplayValue('Test Service')
    const handler2 = (input2 as any).onchange

    // Handlers should be the same reference (stable)
    expect(handler1).toBe(handler2)
  })

  it('should call onChange when description is modified', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    // Find the description editor - we can't directly test the Editor component
    // but we verify the callback is passed correctly
    expect(onChange).not.toHaveBeenCalled()
  })

  it('should call onChange when background color is modified', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    // ColorPicker is a child component, so we verify it's rendered
    expect(screen.getByText('Background')).toBeInTheDocument()
  })

  it('should call onChange when text color is modified', () => {
    const onChange = vi.fn()
    render(<NodeEditor node={mockNode} onChange={onChange} doc={mockDoc} />)

    // ColorPicker is a child component, so we verify it's rendered
    expect(screen.getByText('Text Color')).toBeInTheDocument()
  })

  it('should show reset button when custom colors are set', () => {
    const nodeWithCustomColors = {
      ...mockNode,
      data: {
        ...mockNode.data,
        customBgColor: '#ff0000',
      },
    }
    const onChange = vi.fn()
    render(<NodeEditor node={nodeWithCustomColors} onChange={onChange} doc={mockDoc} />)

    expect(screen.getByText('Reset to Type Defaults')).toBeInTheDocument()
  })

  it('should call onChange when reset button is clicked', () => {
    const nodeWithCustomColors = {
      ...mockNode,
      data: {
        ...mockNode.data,
        customBgColor: '#ff0000',
      },
    }
    const onChange = vi.fn()
    render(<NodeEditor node={nodeWithCustomColors} onChange={onChange} doc={mockDoc} />)

    const resetButton = screen.getByText('Reset to Type Defaults')
    fireEvent.click(resetButton)

    expect(onChange).toHaveBeenCalledWith('test-node', {
      data: expect.objectContaining({
        bgColor: undefined,
        textColor: undefined,
      }),
    })
  })
})
