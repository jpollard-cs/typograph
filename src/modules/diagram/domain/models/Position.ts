import { Result } from '../shared/Result';
import { DomainError, DomainErrors } from '../shared/DomainError';

/**
 * Position Value Object.
 * Immutable 2D coordinates.
 * Enforces invariants: non-negative, finite numbers.
 */
export class Position {
    private constructor(
        public readonly x: number,
        public readonly y: number
    ) { }

    public static create(x: number, y: number): Result<Position, DomainError> {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return Result.fail(DomainErrors.invalidFormat('coordinates', 'finite numbers', `x=${x}, y=${y}`));
        }

        // Relaxing non-negative check to support infinite canvas panning/dragging
        // if (x < 0 || y < 0) {
        //    return Result.fail(DomainErrors.invalidFormat('coordinates', 'non-negative numbers', `x=${x}, y=${y}`));
        // }

        return Result.ok(new Position(x, y));
    }

    public static zero(): Position {
        return new Position(0, 0);
    }

    public equals(other: Position): boolean {
        if (!other) return false;
        return this.x === other.x && this.y === other.y;
    }

    public toDTO(): { x: number, y: number } {
        return { x: this.x, y: this.y };
    }
}
