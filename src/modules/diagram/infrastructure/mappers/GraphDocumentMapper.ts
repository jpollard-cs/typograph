import { GraphDocument } from '../../domain/models/GraphDocument';
import { Node } from '../../domain/models/Node';
import { Edge } from '../../domain/models/Edge';
import { GraphEvent } from '../../domain/models/GraphEvent';
import { TGraphDoc, TGraphNode, TGraphEdge, TGraphEvent, DEFAULT_DOC } from '../../../../core/graphSchema';

export class GraphDocumentMapper {
    static toDomain(dto: TGraphDoc): GraphDocument {
        const nodes = (dto.snapshot.nodes || []).map(n => Node.create({
            id: n.id,
            type: n.type,
            label: n.label,
            position: n.position,
            data: n.data
        }));

        const edges = (dto.snapshot.edges || []).map(e => Edge.create({
            id: e.id,
            source: e.source,
            target: e.target,
            label: e.label,
            style: e.style,
            data: e.data
        }));

        const events = (dto.events || []).map(ev => GraphEvent.create(
            ev.op as any,
            ev.payload,
            ev.actor
        ));

        return GraphDocument.restore({
            id: (dto.metadata as any)?.id || 'current', // TGraphDoc lacks strict ID
            title: dto.title,
            nodes,
            edges,
            events,
            cursor: (dto.events || []).length,
            userId: (dto.metadata as any)?.userId,
            theme: dto.theme,
            configuration: dto.configuration
        });
    }

    static toDTO(domain: GraphDocument): TGraphDoc {
        const nodes: TGraphNode[] = domain.nodes.map(n => ({
            id: n.id.toString(), // Convert VO to string
            type: n.type as any,
            label: n.label,
            position: n.position,
            data: n.data as any
        }));

        const edges: TGraphEdge[] = (domain as any)._edges ? Array.from((domain as any)._edges.values()).map((e: any) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            label: e.label,
            style: e.style,
            data: e.data
        })) : [];

        const events: TGraphEvent[] = (domain as any).events.map((ev: any) => ({
            id: ev.id,
            ts: ev.ts,
            actor: ev.actor,
            op: ev.op,
            payload: ev.payload
        }));

        return {
            ...DEFAULT_DOC,
            title: domain.title,
            theme: domain.theme as any,
            configuration: domain.configuration as any,
            snapshot: {
                nodes,
                edges
            },
            events,
            metadata: {
                id: domain.id.toString(),
                userId: domain.userId?.toString()
            }
        };
    }
}
