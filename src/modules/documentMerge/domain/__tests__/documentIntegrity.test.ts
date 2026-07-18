import { fixtureDocument, fixtureNode } from '../../__tests__/documentFixtures'
import { validateDocumentIntegrity } from '../documentIntegrity'

describe('validateDocumentIntegrity', () => {
  it('reports one violation for a containment cycle with multiple descendants', () => {
    const document = fixtureDocument([fixtureNode('a'), fixtureNode('b'), fixtureNode('child')], [])
    document.snapshot.nodes.find(({ id }) => id === 'a')!.parentId = 'b'
    document.snapshot.nodes.find(({ id }) => id === 'b')!.parentId = 'a'
    document.snapshot.nodes.find(({ id }) => id === 'child')!.parentId = 'a'

    expect(validateDocumentIntegrity(document)).toMatchObject([
      {
        code: 'containment-cycle',
        path: '/snapshot/nodes/a/parentId',
      },
    ])
  })

  it('calculates nesting depth for every node in a shared ancestor chain', () => {
    const document = fixtureDocument(
      [fixtureNode('root'), fixtureNode('parent'), fixtureNode('child')],
      []
    )
    document.configuration.constraints = { allowCycles: true, maxNestingDepth: 1 }
    document.snapshot.nodes.find(({ id }) => id === 'parent')!.parentId = 'root'
    document.snapshot.nodes.find(({ id }) => id === 'child')!.parentId = 'parent'

    expect(validateDocumentIntegrity(document)).toContainEqual({
      code: 'max-nesting-depth-exceeded',
      message: "Node 'child' has nesting depth 2; maximum is 1",
      path: '/snapshot/nodes/child/parentId',
    })
  })

  it('validates a long containment chain without recursive or quadratic traversal', () => {
    const nodes = Array.from({ length: 20_000 }, (_, index) => ({
      ...fixtureNode(`node-${String(index).padStart(5, '0')}`),
      ...(index === 0 ? {} : { parentId: `node-${String(index - 1).padStart(5, '0')}` }),
    }))
    const document = fixtureDocument(nodes, [])

    expect(validateDocumentIntegrity(document)).toEqual([])
  })
})
