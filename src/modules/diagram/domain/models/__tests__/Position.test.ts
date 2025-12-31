import { Position } from '../Position';

describe('Position Value Object', () => {
    it('should create a valid position', () => {
        const result = Position.create(100, 200);
        expect(result.isSuccess()).toBe(true);
        const pos = result.getValue();
        expect(pos.x).toBe(100);
        expect(pos.y).toBe(200);
    });

    it('should fail if coordinates are infinite', () => {
        const result = Position.create(Infinity, 100);
        expect(result.isFailure()).toBe(true);
    });

    it('should check equality correctly', () => {
        const p1 = Position.create(10, 20).getValue();
        const p2 = Position.create(10, 20).getValue();
        const p3 = Position.create(30, 40).getValue();

        expect(p1.equals(p2)).toBe(true);
        expect(p1.equals(p3)).toBe(false);
    });
});
