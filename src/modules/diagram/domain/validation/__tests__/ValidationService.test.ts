import { describe, it, expect, beforeEach } from 'vitest'

import { ValidationService } from '../ValidationService'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphValidator } from '../ValidationService'

describe('ValidationService', () => {
  let service: ValidationService

  beforeEach(() => {
    service = new ValidationService()
  })

  const createEmptyState = (): GraphState => ({
    nodes: new Map(),
    edges: new Map(),
    meta: { title: 'Test', theme: 'light' },
  })

  describe('register', () => {
    it('should register a validator', () => {
      const validator: GraphValidator = {
        name: 'test-validator',
        validate: () => [],
      }

      service.register(validator)

      expect(service.getValidatorNames()).toContain('test-validator')
    })

    it('should not register duplicate validators', () => {
      const validator: GraphValidator = {
        name: 'test-validator',
        validate: () => [],
      }

      service.register(validator)
      service.register(validator)

      expect(service.getValidatorNames().filter((n) => n === 'test-validator')).toHaveLength(1)
    })
  })

  describe('unregister', () => {
    it('should unregister a validator by name', () => {
      const validator: GraphValidator = {
        name: 'test-validator',
        validate: () => [],
      }

      service.register(validator)
      service.unregister('test-validator')

      expect(service.getValidatorNames()).not.toContain('test-validator')
    })

    it('should handle unregistering non-existent validator', () => {
      // Should not throw
      service.unregister('non-existent')
      expect(service.getValidatorNames()).toHaveLength(0)
    })
  })

  describe('validate', () => {
    it('should return empty array when no validators registered', () => {
      const errors = service.validate(createEmptyState())
      expect(errors).toEqual([])
    })

    it('should return errors from all validators', () => {
      const validator1: GraphValidator = {
        name: 'v1',
        validate: () => [
          {
            code: 'ERROR_1',
            messageKey: 'error.one',
            params: {},
            severity: 'error',
          },
        ],
      }

      const validator2: GraphValidator = {
        name: 'v2',
        validate: () => [
          {
            code: 'ERROR_2',
            messageKey: 'error.two',
            params: {},
            severity: 'warning',
          },
        ],
      }

      service.register(validator1)
      service.register(validator2)

      const errors = service.validate(createEmptyState())

      expect(errors).toHaveLength(2)
      expect(errors.map((e) => e.code)).toContain('ERROR_1')
      expect(errors.map((e) => e.code)).toContain('ERROR_2')
    })

    it('should handle validator that throws', () => {
      const goodValidator: GraphValidator = {
        name: 'good',
        validate: () => [
          {
            code: 'GOOD_ERROR',
            messageKey: 'good.error',
            params: {},
            severity: 'error',
          },
        ],
      }

      const badValidator: GraphValidator = {
        name: 'bad',
        validate: () => {
          throw new Error('Validator crashed')
        },
      }

      service.register(goodValidator)
      service.register(badValidator)

      // Should not throw, should return errors from good validator
      const errors = service.validate(createEmptyState())
      expect(errors).toHaveLength(1)
      expect(errors[0].code).toBe('GOOD_ERROR')
    })

    it('should pass state to validators', () => {
      let receivedState: GraphState | null = null

      const validator: GraphValidator = {
        name: 'state-checker',
        validate: (state) => {
          receivedState = state
          return []
        },
      }

      service.register(validator)

      const testState: GraphState = {
        nodes: new Map([
          ['n1', { id: 'n1', type: 'test', label: 'Test', position: { x: 0, y: 0 }, data: {} }],
        ]),
        edges: new Map(),
        meta: { title: 'Test State', theme: 'dark' },
      }

      service.validate(testState)

      expect(receivedState).toBe(testState)
    })
  })
})
