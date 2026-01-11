import { JsonObject, sanitizeForJson } from '../../../../core/types/json'
import { DomainError } from '../shared/DomainError'
import { Result } from '../shared/Result'

/**
 * NodeData Value Object.
 * Encapsulates metadata and styling for a node.
 * Immutable.
 */
export class NodeData {
  private constructor(
    public readonly description?: string,
    public readonly notes?: string,
    public readonly tags: ReadonlyArray<string> = [],
    public readonly bgColor?: string,
    public readonly bgOpacity?: number,
    public readonly textColor?: string,
    public readonly expanded?: boolean,
    public readonly customData: Readonly<JsonObject> = {}
  ) {}

  public static empty(): NodeData {
    return new NodeData()
  }

  public static create(props: {
    description?: string
    notes?: string
    tags?: string[]
    bgColor?: string
    bgOpacity?: number
    textColor?: string
    expanded?: boolean
    customData?: JsonObject
  }): Result<NodeData, DomainError> {
    return Result.ok(
      new NodeData(
        props.description,
        props.notes,
        props.tags ? [...props.tags] : [],
        props.bgColor,
        props.bgOpacity,
        props.textColor,
        props.expanded,
        props.customData ? { ...props.customData } : {}
      )
    )
  }

  public withDescription(description: string): NodeData {
    return new NodeData(
      description,
      this.notes,
      this.tags,
      this.bgColor,
      this.bgOpacity,
      this.textColor,
      this.expanded,
      this.customData
    )
  }

  // Adapt from raw object (for mapping from DTO/legacy)
  public static fromRaw(raw: unknown): NodeData {
    if (!raw || typeof raw !== 'object') return NodeData.empty()

    const input = raw as Record<string, unknown>

    // Extract known fields
    const knownFields = new Set([
      'description',
      'notes',
      'tags',
      'bgColor',
      'bgOpacity',
      'textColor',
      'expanded',
    ])
    const customFields: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(input)) {
      if (!knownFields.has(key)) {
        customFields[key] = value
      }
    }

    // Sanitize custom data to ensure JSON-serializable
    let safeCustomData: JsonObject = {}
    try {
      safeCustomData = sanitizeForJson<JsonObject>(customFields)
    } catch {
      // If sanitization fails (e.g., circular refs), use empty object
      safeCustomData = {}
    }

    return new NodeData(
      typeof input.description === 'string' ? input.description : undefined,
      typeof input.notes === 'string' ? input.notes : undefined,
      Array.isArray(input.tags) ? input.tags.filter((t): t is string => typeof t === 'string') : [],
      typeof input.bgColor === 'string' ? input.bgColor : undefined,
      typeof input.bgOpacity === 'number' ? input.bgOpacity : undefined,
      typeof input.textColor === 'string' ? input.textColor : undefined,
      typeof input.expanded === 'boolean' ? input.expanded : undefined,
      safeCustomData
    )
  }

  public toDTO(): JsonObject {
    const result: JsonObject = {
      tags: [...this.tags],
    }

    if (this.description !== undefined) result.description = this.description
    if (this.notes !== undefined) result.notes = this.notes
    if (this.bgColor !== undefined) result.bgColor = this.bgColor
    if (this.bgOpacity !== undefined) result.bgOpacity = this.bgOpacity
    if (this.textColor !== undefined) result.textColor = this.textColor
    if (this.expanded !== undefined) result.expanded = this.expanded

    // Merge custom data
    return {
      ...result,
      ...this.customData,
    }
  }
}
