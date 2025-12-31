export class Result<T, E = string> {
    private constructor(
        private readonly _isSuccess: boolean,
        private readonly _error?: E,
        private readonly _value?: T
    ) { }

    static ok<U, E = never>(value?: U): Result<U, E> {
        return new Result<U, E>(true, undefined, value);
    }

    static fail<U, E = string>(error: E): Result<U, E> {
        return new Result<U, E>(false, error);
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

    getError(): E {
        if (this._isSuccess) {
            throw new Error('Cannot get error from successful result');
        }
        return this._error!;
    }

    map<U>(fn: (value: T) => U): Result<U, E> {
        if (this.isFailure()) {
            return Result.fail(this._error!);
        }
        return Result.ok(fn(this._value!));
    }
}
