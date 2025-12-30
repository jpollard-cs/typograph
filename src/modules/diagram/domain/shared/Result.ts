export class Result<T> {
    private constructor(
        private readonly _isSuccess: boolean,
        private readonly _error?: string,
        private readonly _value?: T
    ) { }

    static ok<U>(value?: U): Result<U> {
        return new Result<U>(true, undefined, value);
    }

    static fail<U>(error: string): Result<U> {
        return new Result<U>(false, error);
    }

    isSuccess(): boolean {
        return this._isSuccess;
    }

    isFailure(): boolean {
        return !this._isSuccess;
    }

    getValue(): T {
        if (!this._isSuccess) {
            throw new Error('Cannot get value from failed result');
        }
        return this._value!;
    }

    getError(): string {
        if (this._isSuccess) {
            throw new Error('Cannot get error from successful result');
        }
        return this._error!;
    }

    map<U>(fn: (value: T) => U): Result<U> {
        if (this.isFailure()) {
            return Result.fail(this._error!);
        }
        return Result.ok(fn(this._value!));
    }
}
