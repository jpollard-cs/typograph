import { Entity } from '../shared/Entity'
import { EntityId } from '../shared/EntityId' // We might need an EdgeId VO later, using string/generic for now or create one.

import type { JsonObject } from '../../../../core/types/json'
// Actually, let's stick to string ID for Edge for now or defined EdgeId if strictly following plan.
// Plan said "Refactor Edge to Entity". Let's treat ID as string wrapper or use generic ID.
// GraphDocument uses string for edge map keys.

// Match graphSchema
export interface EdgeStyle {
  dashed?: boolean
  animated?: boolean
  color?: string
  width?: number
  type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface EdgeData extends JsonObject {}

export class Edge extends Entity<EntityId> {
  // Using generic EntityId for now
  private _label?: string
  private _style?: EdgeStyle

  constructor(
    id: EntityId,
    public readonly source: string,
    public readonly target: string,
    label?: string,
    style?: EdgeStyle,
    public readonly data?: EdgeData,
    public readonly sourceHandle?: string,
    public readonly targetHandle?: string
  ) {
    super(id)
    this._label = label
    this._style = style
  }

  // Simplistic implementation for now, mirroring previous interface but as class
  // Will expand in future phases if Edges get behavior.

  get sourceId(): string {
    return this.source
  }
  get targetId(): string {
    return this.target
  }

  get label(): string | undefined {
    return this._label
  }

  get style(): EdgeStyle | undefined {
    return this._style
  }

  public updateLabel(label: string): void {
    this._label = label
  }

  public updateStyle(style: EdgeStyle): void {
    this._style = { ...this._style, ...style }
  }

  public clone(): Edge {
    return new Edge(
      this.id,
      this.source,
      this.target,
      this._label,
      this._style ? { ...this._style } : undefined,
      this.data,
      this.sourceHandle,
      this.targetHandle
    )
  }
}
