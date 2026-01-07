import { describe, it, expect } from 'vitest'

import { sanitizeForJson, isJsonValue, JsonValueSchema, JsonObjectSchema } from '../json'

describe('JSON Utilities', () => {
  describe('sanitizeForJson', () => {
    it('should preserve valid JSON primitives', () => {
      expect(sanitizeForJson('hello')).toBe('hello')
      expect(sanitizeForJson(123)).toBe(123)
      expect(sanitizeForJson(true)).toBe(true)
      expect(sanitizeForJson(null)).toBe(null)
    })

    it('should preserve valid JSON objects', () => {
      const input = { name: 'John', age: 30, active: true }
      const result = sanitizeForJson(input)
      expect(result).toEqual(input)
    })

    it('should preserve valid JSON arrays', () => {
      const input = [1, 'two', true, null]
      const result = sanitizeForJson(input)
      expect(result).toEqual(input)
    })

    it('should strip functions from objects', () => {
      const input = {
        name: 'John',
        greet: () => 'hello',
        age: 30,
      }
      const result = sanitizeForJson(input)
      expect(result).toEqual({ name: 'John', age: 30 })
      expect(result).not.toHaveProperty('greet')
    })

    it('should strip undefined values from objects', () => {
      const input = {
        name: 'John',
        middleName: undefined,
        age: 30,
      }
      const result = sanitizeForJson(input)
      expect(result).toEqual({ name: 'John', age: 30 })
      expect(result).not.toHaveProperty('middleName')
    })

    it('should strip symbols from objects', () => {
      const sym = Symbol('test')
      const input = {
        name: 'John',
        [sym]: 'symbolValue',
        age: 30,
      }
      const result = sanitizeForJson(input)
      expect(result).toEqual({ name: 'John', age: 30 })
    })

    it('should handle nested objects', () => {
      const input = {
        user: {
          name: 'John',
          callback: () => 'test',
          data: { value: 42 },
        },
      }
      const result = sanitizeForJson(input)
      expect(result).toEqual({
        user: {
          name: 'John',
          data: { value: 42 },
        },
      })
    })

    it('should throw on circular references', () => {
      const circular: any = { name: 'test' }
      circular.self = circular

      expect(() => sanitizeForJson(circular)).toThrow('not JSON-serializable')
    })

    it('should handle Date objects by converting to ISO string', () => {
      const date = new Date('2024-01-01T00:00:00.000Z')
      const input = { timestamp: date }
      const result = sanitizeForJson<{ timestamp: string }>(input)
      expect(result.timestamp).toBe('2024-01-01T00:00:00.000Z')
    })
  })

  describe('isJsonValue', () => {
    it('should return true for JSON primitives', () => {
      expect(isJsonValue('string')).toBe(true)
      expect(isJsonValue(123)).toBe(true)
      expect(isJsonValue(true)).toBe(true)
      expect(isJsonValue(false)).toBe(true)
      expect(isJsonValue(null)).toBe(true)
    })

    it('should return false for non-JSON primitives', () => {
      expect(isJsonValue(undefined)).toBe(false)
      expect(isJsonValue(() => {})).toBe(false)
      expect(isJsonValue(Symbol('test'))).toBe(false)
    })

    it('should return true for valid JSON arrays', () => {
      expect(isJsonValue([1, 2, 3])).toBe(true)
      expect(isJsonValue(['a', 'b', 'c'])).toBe(true)
      expect(isJsonValue([true, false, null])).toBe(true)
      expect(isJsonValue([])).toBe(true)
    })

    it('should return false for arrays with non-JSON values', () => {
      expect(isJsonValue([1, undefined, 3])).toBe(false)
      expect(isJsonValue([() => {}, 'test'])).toBe(false)
      expect(isJsonValue([Symbol('test')])).toBe(false)
    })

    it('should return true for valid JSON objects', () => {
      expect(isJsonValue({ name: 'John', age: 30 })).toBe(true)
      expect(isJsonValue({})).toBe(true)
      expect(isJsonValue({ nested: { value: 42 } })).toBe(true)
    })

    it('should return false for objects with non-JSON values', () => {
      expect(isJsonValue({ name: 'John', fn: () => {} })).toBe(false)
    })

    it('should return true for objects with undefined valus (omitted keys)', () => {
      expect(isJsonValue({ name: 'John', undef: undefined })).toBe(true)
    })

    it('should handle nested structures', () => {
      expect(
        isJsonValue({
          users: [
            { name: 'John', age: 30 },
            { name: 'Jane', age: 25 },
          ],
        })
      ).toBe(true)

      expect(
        isJsonValue({
          users: [
            { name: 'John', callback: () => {} },
            { name: 'Jane', age: 25 },
          ],
        })
      ).toBe(false)
    })
  })

  describe('JsonValueSchema (Zod)', () => {
    it('should validate JSON primitives', () => {
      expect(JsonValueSchema.parse('string')).toBe('string')
      expect(JsonValueSchema.parse(123)).toBe(123)
      expect(JsonValueSchema.parse(true)).toBe(true)
      expect(JsonValueSchema.parse(null)).toBe(null)
    })

    it('should validate JSON objects', () => {
      const obj = { name: 'John', age: 30 }
      expect(JsonValueSchema.parse(obj)).toEqual(obj)
    })

    it('should validate JSON arrays', () => {
      const arr = [1, 'two', true, null]
      expect(JsonValueSchema.parse(arr)).toEqual(arr)
    })

    it('should validate nested structures', () => {
      const nested = {
        users: [
          { name: 'John', age: 30 },
          { name: 'Jane', age: 25 },
        ],
      }
      expect(JsonValueSchema.parse(nested)).toEqual(nested)
    })
  })

  describe('JsonObjectSchema (Zod)', () => {
    it('should validate JSON objects', () => {
      const obj = { name: 'John', age: 30, active: true }
      expect(JsonObjectSchema.parse(obj)).toEqual(obj)
    })

    it('should validate empty objects', () => {
      expect(JsonObjectSchema.parse({})).toEqual({})
    })

    it('should validate nested objects', () => {
      const nested = { user: { name: 'John', data: { value: 42 } } }
      expect(JsonObjectSchema.parse(nested)).toEqual(nested)
    })

    it('should allow undefined values in objects', () => {
      const obj = { name: 'John', optional: undefined }
      expect(JsonObjectSchema.parse(obj)).toEqual(obj) // Zod preserves undefined in this schema
    })
  })
})
