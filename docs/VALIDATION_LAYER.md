# Validation Layer

A plugin-friendly validation system for enforcing graph constraints with reactive updates.

## Overview

The validation layer provides:

- **Pluggable validators** - Register custom validation rules
- **Reactive validation** - Automatically validate on state changes
- **Pre-flight checks** - Validate before operations (e.g., prevent cycles)
- **Rich error context** - Node/edge IDs, i18n keys, severity levels

```mermaid
flowchart TB
    subgraph triggers ["Validation Triggers"]
        T1[State Change]
        T2[Pre-flight Check]
        T3[Manual Validate]
    end

    subgraph service ["ValidationService"]
        REG[Validator Registry]
        EXEC[Execute All]
        AGG[Aggregate Errors]
    end

    subgraph output ["Output"]
        ERR[ValidationError[]]
        UI[UI Components]
    end

    T1 --> EXEC
    T2 --> EXEC
    T3 --> EXEC
    REG --> EXEC
    EXEC --> AGG
    AGG --> ERR
    ERR --> UI
```

## ValidationError Structure

```typescript
interface ValidationError {
  code: string // Machine-readable: 'CYCLE_DETECTED'
  messageKey: string // i18n key: 'validation.graph.cycleDetected'
  params: Record<string, string> // Interpolation: { path: 'A → B → C' }
  severity: 'error' | 'warning'
  nodeIds?: string[] // Affected nodes
  edgeIds?: string[] // Affected edges
}
```

## Built-in Validators

### CycleValidator

Detects cycles when the graph is configured as a DAG.

```mermaid
flowchart LR
    subgraph valid ["Valid DAG"]
        A1[A] --> B1[B]
        B1 --> C1[C]
    end

    subgraph invalid ["Invalid: Cycle"]
        A2[A] --> B2[B]
        B2 --> C2[C]
        C2 -->|Creates Cycle| A2
    end

    style invalid fill:#fee
```

**Configuration:**

```typescript
constraints: {
  allowCycles: false // Enable DAG enforcement
}
```

**Pre-flight check:**

```typescript
import { wouldCreateCycle } from './validators'

if (wouldCreateCycle(state, sourceId, targetId)) {
  // Prevent the connection
}
```

### ConnectionTypeValidator

Enforces allowed connections between node types.

```mermaid
flowchart TB
    subgraph allowed ["Allowed Connections"]
        Agent1[Agent] -->|✓| Tool1[Tool]
        Agent2[Agent] -->|✓| Agent3[Agent]
    end

    subgraph blocked ["Blocked Connections"]
        Tool2[Tool] -->|✗| Agent4[Agent]
        Tool3[Tool] -->|✗| Tool4[Tool]
    end

    style blocked fill:#fee
```

**Configuration:**

```typescript
constraints: {
  allowedConnections: [
    { sourceType: 'agent', targetType: 'tool' },
    { sourceType: 'agent', targetType: 'agent' },
    { sourceType: 'service', targetType: 'queue' },
  ]
}
```

**Pre-flight check:**

```typescript
import { isConnectionAllowed } from './validators'

if (!isConnectionAllowed(constraints, sourceType, targetType)) {
  // Show error, prevent connection
}
```

### NestingDepthValidator

Limits the depth of parent-child node hierarchies.

```mermaid
flowchart TB
    subgraph valid ["Valid: Depth ≤ 2"]
        R1[Root<br/>depth: 0]
        L1_1[Child<br/>depth: 1]
        L2_1[Grandchild<br/>depth: 2]
        R1 --> L1_1
        L1_1 --> L2_1
    end

    subgraph invalid ["Invalid: Depth > 2"]
        R2[Root<br/>depth: 0]
        L1_2[Child<br/>depth: 1]
        L2_2[Grandchild<br/>depth: 2]
        L3_2[Great-grandchild<br/>depth: 3 ✗]
        R2 --> L1_2
        L1_2 --> L2_2
        L2_2 --> L3_2
    end

    style L3_2 fill:#fee
```

**Configuration:**

```typescript
constraints: {
  maxNestingDepth: 2 // Max 2 levels of nesting
}
```

**Pre-flight check:**

```typescript
import { wouldExceedNestingDepth } from './validators'

if (wouldExceedNestingDepth(state, parentId, maxDepth)) {
  // Prevent nesting
}
```

## Creating Custom Validators

### Validator Interface

```typescript
interface GraphValidator {
  name: string
  validate(state: GraphState): ValidationError[]
}
```

### Example: Required Connections Validator

```typescript
class RequiredConnectionsValidator implements GraphValidator {
  name = 'requiredConnections'

  constructor(
    private requirements: Array<{
      nodeType: string
      minOutgoing?: number
      minIncoming?: number
    }>
  ) {}

  validate(state: GraphState): ValidationError[] {
    const errors: ValidationError[] = []

    for (const req of this.requirements) {
      for (const [nodeId, node] of state.nodes) {
        if (node.type !== req.nodeType) continue

        const outgoing = countOutgoingEdges(state, nodeId)
        const incoming = countIncomingEdges(state, nodeId)

        if (req.minOutgoing && outgoing < req.minOutgoing) {
          errors.push({
            code: 'MISSING_OUTGOING_CONNECTIONS',
            messageKey: 'validation.connections.missingOutgoing',
            params: {
              nodeLabel: node.label,
              required: String(req.minOutgoing),
              actual: String(outgoing),
            },
            severity: 'warning',
            nodeIds: [nodeId],
          })
        }

        // Similar for incoming...
      }
    }

    return errors
  }
}
```

### Registering Custom Validators

```typescript
const validationService = new ValidationService()

// Built-in
validationService.register(new CycleValidator(() => constraints))
validationService.register(new ConnectionTypeValidator(() => constraints))

// Custom
validationService.register(
  new RequiredConnectionsValidator([
    { nodeType: 'agent', minOutgoing: 1 },
    { nodeType: 'tool', minIncoming: 1 },
  ])
)

// Plugin-provided
myPlugin.validators.forEach((v) => validationService.register(v))
```

## Reactive Validation Setup

```mermaid
sequenceDiagram
    participant Doc as GraphDocument
    participant Collab as ICollaborativeDocument
    participant VS as ValidationService
    participant UI as ValidationPanel

    Note over Doc: Initial setup
    Doc->>Collab: attachCollaborative()
    Doc->>VS: Register validators

    Note over Doc: On every change
    Collab->>Doc: onChange(stateChange)
    Doc->>VS: validate(state)
    VS-->>Doc: ValidationError[]
    Doc-->>UI: Update display

    alt Has Errors
        UI->>UI: Show error badges
        UI->>UI: Highlight nodes/edges
    else No Errors
        UI->>UI: Show "Valid" status
    end
```

### Implementation

```typescript
function useValidation(doc: GraphDocument, constraints: GraphConstraints) {
  const [errors, setErrors] = useState<ValidationError[]>([])

  useEffect(() => {
    const service = new ValidationService()
    service.register(new CycleValidator(() => constraints))
    service.register(new ConnectionTypeValidator(() => constraints))
    service.register(new NestingDepthValidator(() => constraints))

    const unsubscribe = doc.onChange(() => {
      if (doc.collaborative) {
        const state = doc.collaborative.getState()
        setErrors(service.validate(state))
      }
    })

    return unsubscribe
  }, [doc, constraints])

  return errors
}
```

## UI Components

### ValidationBadge

Shows error count on nodes/edges:

```tsx
<ValidationBadge errors={nodeErrors} onClick={() => showDetails(nodeId)} />
```

### ValidationPanel

Lists all errors with navigation:

```tsx
<ValidationPanel
  errors={allErrors}
  onNodeClick={(id) => focusNode(id)}
  onEdgeClick={(id) => selectEdge(id)}
/>
```

### ValidationStatus

Inline status indicator:

```tsx
<ValidationStatus errors={errors} onClick={() => openValidationPanel()} />
```

## Error Codes Reference

| Code                         | Validator      | Severity | Description                         |
| ---------------------------- | -------------- | -------- | ----------------------------------- |
| `CYCLE_DETECTED`             | Cycle          | Error    | Edge creates a cycle in DAG mode    |
| `INVALID_CONNECTION_TYPE`    | ConnectionType | Error    | Connection between disallowed types |
| `MAX_NESTING_DEPTH_EXCEEDED` | NestingDepth   | Error    | Node nesting too deep               |

## Best Practices

1. **Use pre-flight checks** - Validate before operations when possible
2. **Provide clear messages** - Include node labels, not just IDs
3. **Set appropriate severity** - Use warnings for suggestions, errors for violations
4. **Limit error count** - Cap cycle detection to avoid performance issues
5. **Handle validator errors** - Catch and log, don't crash the app

## Performance Considerations

- **Cycle detection**: O(V + E) per validation
- **Connection type**: O(E) per validation
- **Nesting depth**: O(V) with caching

For large graphs (1000+ nodes), consider:

- Debouncing validation calls
- Incremental validation on affected subgraphs
- Background validation with Web Workers
