import { createDocumentJsonSchema } from '../jsonSchema'

describe('document JSON Schema', () => {
  it('publishes the canonical identity and schema-major constraint', () => {
    const schema = createDocumentJsonSchema()
    expect(schema.$id).toBe('https://typograph.dev/schema/typograph-document.json')
    expect(schema).toMatchObject({
      properties: {
        kind: { const: 'typograph.document' },
        schemaVersion: {
          allOf: expect.arrayContaining([expect.objectContaining({ pattern: '^2\\.' })]),
        },
      },
      required: expect.arrayContaining([
        'kind',
        'schemaVersion',
        'createdWith',
        'snapshot',
        'configuration',
        'extensions',
      ]),
    })
  })
})
