import { generateId } from '../shared/IdGenerator';

export type EventOp =
    | 'add_node' | 'update_node' | 'remove_node' | 'move_node'
    | 'add_edge' | 'update_edge' | 'remove_edge'
    | 'set_title' | 'set_theme' | 'bulk_update_positions';

export class GraphEvent {
    constructor(
        public readonly id: string,
        public readonly ts: number,
        public readonly op: EventOp,
        public readonly payload: any,
        public readonly actor: string = 'user'
    ) { }

    static create(op: EventOp, payload: any, actor: string = 'user'): GraphEvent {
        return new GraphEvent(
            generateId('evt_'),
            Date.now(),
            op,
            payload,
            actor
        );
    }
}
