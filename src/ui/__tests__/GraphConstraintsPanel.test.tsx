import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { GraphConstraintsPanel } from '../GraphConstraintsPanel'

describe('GraphConstraintsPanel', () => {
  it('updates configuration through props without mounting useGraphDocument', async () => {
    const user = userEvent.setup()
    const created = GraphDocument.create({ title: 'Constraints' })
    expect(created.isSuccess()).toBe(true)
    const doc = created.getValue()
    const onUpdateConfiguration = vi.fn().mockReturnValue(true)

    render(<GraphConstraintsPanel doc={doc} onUpdateConfiguration={onUpdateConfiguration} />)

    await user.click(screen.getByLabelText(/Allow Cycles/i))

    expect(onUpdateConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        constraints: expect.objectContaining({ allowCycles: false }),
      })
    )
  })
})
