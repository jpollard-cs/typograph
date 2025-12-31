import { describe, it, expect } from 'vitest';
import { Result } from '../Result';

describe('Result', () => {
    it('should create success result', () => {
        const res = Result.ok(123);
        expect(res.isSuccess()).toBe(true);
        expect(res.isFailure()).toBe(false);
        expect(res.getValue()).toBe(123);
    });

    it('should create failure result', () => {
        const res = Result.fail('error');
        expect(res.isSuccess()).toBe(false);
        expect(res.isFailure()).toBe(true);
        expect(res.getError()).toBe('error');
    });

    it('should throw when accessing value of failure', () => {
        const res = Result.fail<number>('error');
        expect(() => res.getValue()).toThrow();
    });

    it('should throw when accessing error of success', () => {
        const res = Result.ok(123);
        expect(() => res.getError()).toThrow();
    });
});
