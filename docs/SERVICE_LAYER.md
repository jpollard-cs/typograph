# Service Layer Architecture

## Overview

The service layer provides clean separation between UI and domain logic:

```
┌─────────────────────────────────────────────────────────┐
│                     UI Components                        │
│  (App.tsx, RightPanel, TopMenu, etc.)                  │
│  - Only imports DTOs (TGraphDoc, TGraphNode, etc.)     │
│  - Uses DiagramService via useDiagramService hook       │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                  Application Service                     │
│  (DiagramService)                                       │
│  - Accepts & returns DTOs                               │
│  - Manages domain objects internally                    │
│  - Handles DTO ↔ Domain conversion                      │
│  - Notifies subscribers of changes                      │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                    Domain Layer                          │
│  (GraphDocument, Node, Edge, etc.)                      │
│  - Business logic                                        │
│  - Domain events                                         │
│  - Validation rules                                      │
└─────────────────────────────────────────────────────────┘
```

## Key Components

### DiagramService

**Location:** `src/modules/diagram/application/services/DiagramService.ts`

The central facade for all diagram operations:

```typescript
class DiagramService {
  // Subscription API
  subscribe(callback: () => void): () => void
  getVersion(): number

  // Document operations (DTOs in/out)
  getDocument(): TGraphDoc
  getNodes(): TGraphNode[]
  getEdges(): TGraphEdge[]
  updateNode(id: string, patch: Partial<TGraphNode>): void
  updateEdge(id: string, patch: Partial<TGraphEdge>): void

  // Domain-specific operations
  isAcyclic(): boolean
  getCycles(): string[][]
  getStronglyConnectedComponents(): string[][]
  wouldCreateCycle(source: string, target: string): boolean

  // Internal: domain object management
  private document: GraphDocument
  private notify(): void
}
```

**Key Features:**

- **Observable**: Subscribers are notified on every change
- **Type-safe boundaries**: DTOs at the API surface, domain objects internal
- **Version tracking**: Monotonic version counter for React optimization
- **Single source of truth**: One service instance per application

### useDiagramService Hook

**Location:** `src/ui/hooks/useDiagramService.ts`

React hook that subscribes to service changes:

```typescript
function useDiagramService(service: DiagramService): DiagramService {
  // Automatically re-renders when service notifies changes
  // Returns the service instance for calling methods
}
```

**Usage:**

```typescript
function MyComponent() {
  const service = useDiagramService(diagramService)

  // These trigger re-renders when data changes
  const title = service.getTitle()
  const nodes = service.getNodes()

  // These mutations notify subscribers
  const updateTitle = (newTitle: string) => {
    service.updateTitle(newTitle)
    // Component automatically re-renders
  }

  return <div>{title}: {nodes.length} nodes</div>
}
```

### Container

**Location:** `src/modules/diagram/infrastructure/container.ts`

Dependency injection container:

```typescript
class Container {
  getGraphRepository(): IGraphRepository
  getDiagramService(): DiagramService | null
  setDiagramService(service: DiagramService): void
}
```

## Migration Guide

### Before (Bad Pattern)

```typescript
// UI Component directly importing domain objects ❌
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { GraphDocumentMapper } from '../../infrastructure/mappers/GraphDocumentMapper'

function MyComponent({ doc }: { doc: GraphDocument }) {
  // Mixed DTO/domain types
  const dto = GraphDocumentMapper.toDTO(doc)

  // UI knows about domain implementation
  const cycles = doc.cycles
}
```

### After (Good Pattern)

```typescript
// UI Component only imports DTOs and service ✅
import { useDiagramService } from '../hooks/useDiagramService'
import type { TGraphDoc } from '../../core/graphSchema'

function MyComponent({ service }: { service: DiagramService }) {
  const svc = useDiagramService(service)

  // Work with DTOs
  const doc: TGraphDoc = svc.getDocument()
  const nodes = svc.getNodes()

  // Domain operations via service methods
  const cycles = svc.getCycles()
  const isAcyclic = svc.isAcyclic()

  // Mutations notify subscribers automatically
  const handleUpdate = () => {
    svc.updateTitle('New Title')
    // Component re-renders automatically
  }
}
```

## Rules

### UI Layer MUST:

- ✅ Use `DiagramService` for all diagram operations
- ✅ Work with DTOs (`TGraphDoc`, `TGraphNode`, `TGraphEdge`)
- ✅ Use `useDiagramService` hook for subscriptions
- ✅ Call service methods for mutations

### UI Layer MUST NOT:

- ❌ Import `GraphDocument` or other domain models
- ❌ Import `GraphDocumentMapper`
- ❌ Call domain methods directly
- ❌ Perform DTO ↔ Domain conversions

### Service Layer MUST:

- ✅ Accept and return DTOs at API boundaries
- ✅ Convert DTOs to domain objects internally
- ✅ Notify subscribers after mutations
- ✅ Expose domain-specific operations as methods

### Service Layer MUST NOT:

- ❌ Return domain objects (except `getDomainDocument()` for special cases)
- ❌ Expose domain implementation details

## Benefits

1. **Clear boundaries**: UI doesn't know about domain implementation
2. **Easy testing**: Mock `DiagramService` instead of entire domain layer
3. **Change propagation**: Automatic re-renders via subscriptions
4. **Type safety**: DTOs enforce contracts at layer boundaries
5. **Single responsibility**: Each layer has one job
6. **Migration path**: Can gradually refactor existing code

## Next Steps

1. Update `useGraphDocument` to use `DiagramService`
2. Update `App.tsx` to initialize service on mount
3. Update all components to consume service instead of domain objects
4. Remove direct domain imports from UI layer
5. Add service layer tests

## Special Cases

### CycleDetectionPanel

Some components need access to domain-specific functionality (like cycle detection).

**Current approach:**

```typescript
// Pass domain object for special operations
<CycleDetectionPanel doc={domainDoc} />
```

**Better approach:**

```typescript
// Service exposes domain operations
const service = useDiagramService(diagramService)
const cycles = service.getCycles()
const isAcyclic = service.isAcyclic()
```

All domain operations should be exposed as service methods to avoid leaking domain objects.
