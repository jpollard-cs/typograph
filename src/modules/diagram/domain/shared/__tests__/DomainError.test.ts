import { describe, it, expect } from 'vitest'
import { DomainErrors } from '../DomainError'

describe('DomainErrors', () => {
    describe('emptyField', () => {
        it('should create a ValidationError with the correct type and field', () => {
            const error = DomainErrors.emptyField('username')

            expect(error).toEqual({
                type: 'validation/empty-field',
                field: 'username'
            })
        })
    })

    describe('tooLong', () => {
        it('should create a ValidationError with the correct type, field, maxLength, and actualLength', () => {
            const error = DomainErrors.tooLong('title', 100, 150)

            expect(error).toEqual({
                type: 'validation/too-long',
                field: 'title',
                maxLength: 100,
                actualLength: 150
            })
        })
    })

    describe('nodeNotFound', () => {
        it('should create a NotFoundError with the correct type and nodeId', () => {
            const error = DomainErrors.nodeNotFound('node-123')

            expect(error).toEqual({
                type: 'not-found/node',
                nodeId: 'node-123'
            })
        })
    })

    describe('nodeAlreadyExists', () => {
        it('should create a ConflictError with the correct type and nodeId', () => {
            const error = DomainErrors.nodeAlreadyExists('node-456')

            expect(error).toEqual({
                type: 'conflict/node-already-exists',
                nodeId: 'node-456'
            })
        })
    })

    describe('cannotDeleteConnectedNode', () => {
        it('should create an InvariantViolationError with the correct type, nodeId, and edgeCount', () => {
            const error = DomainErrors.cannotDeleteConnectedNode('node-789', 5)

            expect(error).toEqual({
                type: 'invariant/cannot-delete-connected-node',
                nodeId: 'node-789',
                edgeCount: 5
            })
        })
    })

    describe('invalidFormat', () => {
        it('should create a ValidationError with the correct type, field, format, and value', () => {
            const error = DomainErrors.invalidFormat('GraphId', 'non-empty string', '(empty)')

            expect(error).toEqual({
                type: 'validation/invalid-format',
                field: 'GraphId',
                format: 'non-empty string',
                value: '(empty)'
            })
        })
    })

    describe('edgeAlreadyExists', () => {
        it('should create a ConflictError with the correct type and edgeId', () => {
            const error = DomainErrors.edgeAlreadyExists('edge-123')

            expect(error).toEqual({
                type: 'conflict/edge-already-exists',
                edgeId: 'edge-123'
            })
        })
    })
})
