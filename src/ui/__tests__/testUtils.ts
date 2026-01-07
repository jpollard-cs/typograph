import { AppNode } from '../../types/reactflow'

export const createStrictMockNode = (overrides: Partial<AppNode> = {}): AppNode => {
  return {
    id: '1',
    position: { x: 0, y: 0 },
    data: {
      label: 'Test Node',
      kind: 'box',
    },
    type: 'box',
    selected: false,
    dragging: false,
    zIndex: 0,
    isConnectable: true,
    ...overrides,
  } as AppNode
}
