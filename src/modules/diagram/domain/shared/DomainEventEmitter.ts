import { GraphEvent } from '../models/GraphEvent'; // Adapting to existing event type for now

/**
 * Helper class to manage domain events via composition.
 * Avoids inheritance complexity (e.g., mixins) for entities that emit events.
 */
export class DomainEventEmitter {
    private _events: GraphEvent[] = [];

    get events(): ReadonlyArray<GraphEvent> {
        return this._events;
    }

    public add(event: GraphEvent): void {
        this._events.push(event);
    }

    public pull(): GraphEvent[] {
        const events = [...this._events];
        this._events = [];
        return events;
    }

    public clear(): void {
        this._events = [];
    }

    public hasEvents(): boolean {
        return this._events.length > 0;
    }
}
