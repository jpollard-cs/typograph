# Collaboration Architecture

This document describes the CRDT-based collaboration architecture using Yjs, the validation layer, and how they integrate with the existing domain model.

## Overview

The collaboration system follows clean architecture principles with technology-agnostic domain interfaces and Yjs as an infrastructure implementation detail.

```mermaid
flowchart TB
    subgraph presentation ["Presentation Layer"]
        UI[React Components]
        Hooks[React Hooks]
    end

    subgraph application ["Application Layer"]
        DS[DiagramService]
        CDS[CollaborativeDiagramService<br/>Optional wrapper]
    end

    subgraph domain ["Domain Layer"]
        GD[GraphDocument]
        IGR[IGraphStateRepository<br/>Interface]
        VS[ValidationService]
        Validators[Validators]
    end

    subgraph infrastructure ["Infrastructure Layer"]
        YJS[YjsGraphRepository]
        IDB[(IndexedDB)]
        WS[WebSocket Provider<br/>Future]
    end

    UI --> Hooks
    Hooks --> DS
    DS --> GD
    GD --> IGR
    GD --> VS
    VS --> Validators
    IGR -.->|implements| YJS
    YJS --> IDB
    YJS -.-> WS

    style IGR stroke-dasharray: 5 5
    style WS stroke-dasharray: 5 5
    style CDS stroke-dasharray: 5 5
```

## Core Concepts

### 1. Graph State Repository Interface

The `IGraphStateRepository` interface defines the contract for any CRDT-based storage backend:

```mermaid
classDiagram
    class IGraphStateRepository {
        <<interface>>
        +initialize(documentId) Promise
        +dispose()
        +getSnapshot() GraphSnapshot
        +getMetadata() GraphMetadata
        +getNode(id) TGraphNode
        +getEdge(id) TGraphEdge
        +hasNode(id) boolean
        +hasEdge(id) boolean
        +saveNode(node)
        +removeNode(id)
        +saveEdge(edge)
        +removeEdge(id)
        +updateMetadata(patch)
        +batch(operations)
        +getUndoRedoManager() IUndoRedoManager
        +onChange(listener) Unsubscribe
        +exportJSON() Object
        +exportBinary() Uint8Array
        +importBinary(data)
    }

    class IUndoRedoManager {
        <<interface>>
        +canUndo() boolean
        +canRedo() boolean
        +undo()
        +redo()
        +markBoundary()
        +clear()
    }

    class YjsGraphRepository {
        -ydoc: Y.Doc
        -yNodes: Y.Map
        -yEdges: Y.Map
        -yMeta: Y.Map
        -persistence: IndexeddbPersistence
        -undoManager: Y.UndoManager
    }

    IGraphStateRepository <|.. YjsGraphRepository
    IGraphStateRepository --> IUndoRedoManager
    YjsGraphRepository --> YjsUndoRedoAdapter
    IUndoRedoManager <|.. YjsUndoRedoAdapter
```

### 2. GraphDocument Integration

`GraphDocument` can operate in two modes:

```mermaid
stateDiagram-v2
    [*] --> LegacyMode: create()
    LegacyMode --> RepositoryMode: attachRepository()
    RepositoryMode --> LegacyMode: detachRepository()

    state LegacyMode {
        [*] --> LocalMaps
        LocalMaps: State in Map&lt;string, Node&gt;
        LocalMaps: Event-sourced undo/redo
        LocalMaps: Domain events recorded
    }

    state RepositoryMode {
        [*] --> CRDTBackend
        CRDTBackend: State in IGraphStateRepository
        CRDTBackend: Repository UndoManager
        CRDTBackend: Auto-sync & merge
        CRDTBackend: IndexedDB persistence
    }
```

### 3. Data Flow

```mermaid
sequenceDiagram
    participant UI as React UI
    participant GD as GraphDocument
    participant Repo as IGraphStateRepository
    participant YJS as Yjs Y.Doc
    participant IDB as IndexedDB

    UI->>GD: addNode(node)

    alt Repository Mode
        GD->>GD: nodeToDTO(node) + Zod validate
        GD->>Repo: saveNode(dto)
        Repo->>YJS: yNodes.set(id, data)
        YJS->>YJS: Generate CRDT update
        YJS->>IDB: Persist update
        YJS-->>Repo: Observe event
        Repo-->>GD: onChange callback
        GD->>GD: syncFromRepository()
        GD-->>UI: State updated
    else Legacy Mode
        GD->>GD: Apply via EventRegistry
        GD->>GD: Record domain event
        GD-->>UI: State updated
    end

    Note over GD: Domain events emitted<br/>for plugins in both modes
```

## Validation Layer

### Architecture

```mermaid
flowchart LR
    subgraph validators ["Built-in Validators"]
        CV[CycleValidator]
        CTV[ConnectionTypeValidator]
        NDV[NestingDepthValidator]
    end

    subgraph plugins ["Plugin Validators"]
        PV1[Custom Validator 1]
        PV2[Custom Validator 2]
    end

    VS[ValidationService]
    GS[GraphState]
    VE[ValidationErrors]

    GS --> VS
    VS --> CV
    VS --> CTV
    VS --> NDV
    VS --> PV1
    VS --> PV2
    CV --> VE
    CTV --> VE
    NDV --> VE
    PV1 --> VE
    PV2 --> VE
```

### Validation Types

| Type                      | When          | Purpose                                       |
| ------------------------- | ------------- | --------------------------------------------- |
| **Structural (Zod)**      | Before write  | Prevent invalid data structures (type safety) |
| **Business (Pre-flight)** | Before action | Prevent invalid operations (e.g., cycles)     |
| **Reactive**              | After change  | Detect "soft" invalid states for UI feedback  |

### Reactive Validation Flow

```mermaid
sequenceDiagram
    participant Repo as IGraphStateRepository
    participant GD as GraphDocument
    participant VS as ValidationService
    participant UI as Validation UI

    Note over Repo: State change occurs
    Repo->>GD: onChange(stateChange)
    GD->>GD: syncFromRepository()
    GD->>VS: validate(getState())
    VS->>VS: Run all validators
    VS-->>GD: ValidationError[]
    GD-->>UI: Update error indicators

    Note over UI: Show badges/panels
```

### Validator Types

| Validator                 | Purpose                                | Constraint Key              |
| ------------------------- | -------------------------------------- | --------------------------- |
| `CycleValidator`          | Detects cycles when DAG mode enabled   | `allowCycles: false`        |
| `ConnectionTypeValidator` | Enforces allowed node type connections | `allowedConnections: [...]` |
| `NestingDepthValidator`   | Limits parent-child hierarchy depth    | `maxNestingDepth: N`        |

## Undo/Redo Architecture

### Yjs UndoManager

```mermaid
flowchart TB
    subgraph user ["User Actions"]
        A1[Add Node]
        A2[Move Node]
        A3[Edit Label]
        A4[Paste 50 Nodes]
    end

    subgraph tracking ["Origin Tracking"]
        O1["origin: 'local'"]
        O2["origin: 'remote'"]
    end

    subgraph undo ["UndoManager"]
        US[Undo Stack]
        RS[Redo Stack]
        CT[captureTimeout: 500ms]
    end

    A1 --> O1
    A2 --> O1
    A3 --> O1
    A4 -->|markBoundary| O1

    O1 --> US
    O2 -.->|ignored| US

    US -->|undo| RS
    RS -->|redo| US

    CT -.->|condenses| US
```

### Condensation Rules

1. **Time-based**: Changes within `captureTimeout` (500ms default) are grouped
2. **Boundaries**: `markBoundary()` forces a new undo group (e.g., after paste)
3. **Origin filtering**: Only local changes are tracked; remote changes are excluded

## Persistence Strategy

```mermaid
flowchart TB
    subgraph local ["Local (Offline-First)"]
        YJS[Yjs Y.Doc]
        IDB[(IndexedDB<br/>y-indexeddb)]
    end

    subgraph export ["Export Formats"]
        BIN[Binary<br/>Uint8Array]
        JSON[JSON<br/>Human-readable]
        HTML[Static HTML<br/>No Yjs runtime]
    end

    subgraph future ["Future: Cloud Sync"]
        S3[(S3/R2<br/>Snapshots)]
        WSS[WebSocket<br/>Real-time]
    end

    YJS <--> IDB
    YJS --> BIN
    YJS --> JSON
    JSON --> HTML

    YJS -.-> S3
    YJS -.-> WSS

    style S3 stroke-dasharray: 5 5
    style WSS stroke-dasharray: 5 5
```

## Migration Path

### From Legacy to Repository Mode

```mermaid
sequenceDiagram
    participant Old as Legacy GraphDocument
    participant New as New GraphDocument
    participant Repo as YjsGraphRepository

    Note over Old: Existing localStorage data

    Old->>New: Load via GraphDocumentMapper
    New->>New: (starts in legacy mode)

    Note over Repo: Create repository backend
    create participant Repo
    Repo->>Repo: initialize(documentId)
    New->>Repo: attachRepository(repo, {skipInitialSync: true})
    New->>Repo: pushToRepository()

    Note over Repo: Migration complete<br/>Undo stack cleared

    Repo->>Repo: undoManager.clear()
```

## File Structure

```
src/modules/diagram/
├── domain/
│   ├── repositories/
│   │   ├── IGraphRepository.ts          # Document-level save/load
│   │   ├── IGraphStateRepository.ts     # Real-time state operations
│   │   └── index.ts
│   ├── validation/
│   │   ├── ValidationService.ts         # Core service
│   │   ├── validators/
│   │   │   ├── CycleValidator.ts
│   │   │   ├── ConnectionTypeValidator.ts
│   │   │   ├── NestingDepthValidator.ts
│   │   │   └── index.ts
│   │   └── index.ts
│   └── models/
│       └── GraphDocument.ts             # Enhanced with repository support
├── application/
│   └── services/
│       ├── DiagramService.ts            # Main application service
│       └── CollaborativeDiagramService.ts # Optional: cleaner separation
├── infrastructure/
│   ├── yjs/
│   │   ├── YjsGraphRepository.ts        # CRDT implementation
│   │   └── index.ts
│   └── mappers/
│       └── GraphDocumentMapper.ts       # DTO ↔ Domain conversion
```

## Usage Examples

### Basic Repository Setup

```typescript
import { GraphDocument } from './domain/models/GraphDocument'
import { YjsGraphRepository } from './infrastructure/yjs'

// Create document
const doc = GraphDocument.create({ title: 'My Diagram' }).getValue()

// Create and initialize repository
const repo = new YjsGraphRepository()
await repo.initialize('diagram-123')

// Attach repository - enables CRDT persistence
doc.attachRepository(repo)

// Now all operations are CRDT-backed
doc.addNode(myNode) // Syncs to Yjs, persists to IndexedDB

// Undo/redo works via repository
doc.undo()
doc.redo()

// Listen for changes (including remote updates)
doc.onRepositoryChange((change) => {
  console.log('Change from:', change.origin) // 'local' | 'remote' | 'undo' | 'redo'
})
```

### Migrating Existing Data

```typescript
// Create fresh document with existing data
const doc = GraphDocument.restore({
  id: 'existing-id',
  title: 'Migrated Diagram',
  nodes: existingNodes,
  edges: existingEdges,
  events: [],
  cursor: 0,
}).getValue()

// Create repository
const repo = new YjsGraphRepository()
await repo.initialize('existing-id')

// Attach with skipInitialSync to preserve local data
doc.attachRepository(repo, { skipInitialSync: true })

// Push local state to repository
doc.pushToRepository()

// Done! Local state is now in CRDT
```

### Setting Up Validation

```typescript
import { ValidationService, CycleValidator } from './domain/validation'

const validationService = new ValidationService()

// Register validators with constraint provider
validationService.register(new CycleValidator(() => doc.constraints))

// Validate on repository changes
doc.onRepositoryChange(() => {
  const state = {
    nodes: doc.nodes.map((n) => nodeToDTO(n)),
    edges: doc.edges.map((e) => edgeToDTO(e)),
  }
  const errors = validationService.validate(state)
  updateUI(errors)
})
```

### Pre-flight Validation

```typescript
import { wouldCreateCycle } from './domain/validation/validators'

function onConnect(source: string, target: string) {
  // Check if edge would create cycle
  if (!doc.constraints.allowCycles && doc.wouldCreateCycle(source, target)) {
    showError('This connection would create a cycle')
    return
  }

  doc.addEdge(createEdge(source, target))
}
```

## Alternative: CollaborativeDiagramService

For those who prefer keeping `GraphDocument` completely pure (no repository awareness), we provide `CollaborativeDiagramService`:

```typescript
import { CollaborativeDiagramService } from './application/services'

// Create pure domain document
const doc = GraphDocument.create({ title: 'My Diagram' }).getValue()

// Wrap with collaborative service
const service = new CollaborativeDiagramService(doc)

// Connect to repository (service handles coordination)
await service.connect(repo)

// Use service for operations
service.addNode({ ... })
service.undo()

// Service coordinates between domain and repository
```

This keeps `GraphDocument` as a pure domain model with no infrastructure dependencies.

## Future Enhancements

1. **Real-time sync**: Add `y-websocket` or `y-partykit` provider
2. **Presence/cursors**: Show other users' selections
3. **Conflict UI**: Visual indicators when merges occur
4. **Server validation**: Same validators, Node.js runtime
5. **Selective sync**: Sync subgraphs independently
