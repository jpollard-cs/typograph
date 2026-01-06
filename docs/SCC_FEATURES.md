# Strongly Connected Components: Features & Applications

## Overview

Strongly Connected Components (SCCs) are maximal sets of nodes where every node can reach every other node. They're incredibly powerful for understanding graph structure and enabling advanced features.

## Test Coverage ✅

Comprehensive test suite in `StronglyConnectedComponents.test.ts`:

- ✅ Acyclic graphs (no SCCs)
- ✅ Simple cycles (2-node SCC)
- ✅ Multiple SCCs in complex graphs
- ✅ Self-loops (1-node SCC)
- ✅ Large SCCs (agent loops with 4+ nodes)
- ✅ Disconnected components

## What SCCs Tell Us

### 1. **Feedback Loops / Circular Dependencies**

Any SCC with >1 node represents a feedback loop:

```
LLM → Tool → Reflection → LLM
```

All nodes can reach each other = **tight feedback loop**

### 2. **Tightly Coupled Components**

Nodes in an SCC are inherently coupled - changes propagate through the entire component:

```
Service A ↔ Service B ↔ Service C
```

If A changes, B and C are affected (and vice versa).

### 3. **Critical Subsystems**

Large SCCs indicate critical subsystems that work together as a unit:

```
Auth Service (SCC of 5 nodes):
├─ Login
├─ Logout
├─ Refresh
├─ Session
└─ Validator
```

## Features Enabled by SCCs

### ✅ **Currently Implemented**

#### 1. Cycle Detection & Visualization

- Show all SCCs in CycleDetectionPanel
- Identify feedback loops
- Understand graph topology

### 🚀 **Ready to Implement**

#### 2. **Graph Condensation** (Meta-Graph View)

Collapse each SCC into a single "super-node":

```
Before:                    After:
A → B → A                 [SCC1] → [SCC2] → E
B → C                        ↓
C → D → C                    F
D → E
E → F
```

**Benefits:**

- Simplify complex graphs
- See high-level structure
- Always results in a DAG!
- Easier to understand dependencies

**Implementation:**

```typescript
// In GraphDocument
get condensedGraph(): { nodes: string[][], edges: [number, number][] } {
  const sccs = this.stronglyConnectedComponents
  // Build meta-graph where each SCC is a node
  // Edges connect SCCs if any internal node connects
}
```

#### 3. **Community Detection** (Clustering)

SCCs represent tightly coupled communities:

```
[Frontend Team SCC]     [Backend Team SCC]
- UI Components         - API Services
- State Management      - Database
- Routing              - Auth
```

**Use cases:**

- Team boundaries
- Microservice groups
- Module organization

**Implementation:**

```typescript
interface Community {
  id: string
  name: string
  nodes: string[]
  isSCC: boolean // Is this a strongly connected component?
}

get communities(): Community[] {
  return this.stronglyConnectedComponents.map((scc, i) => ({
    id: `community-${i}`,
    name: `Component ${i + 1}`,
    nodes: scc,
    isSCC: true
  }))
}
```

#### 4. **Cycle Breaking Recommendations** (DAG Mode)

When user enables DAG mode, suggest which edges to remove:

```
Current (has cycles):
A → B → C → A

Suggested removals to make DAG:
❌ Remove: C → A  (breaks cycle, minimal impact)
✅ Result: A → B → C (now a DAG)
```

**Algorithm:**

1. Find all SCCs
2. For each SCC, find "feedback edges" (edges that create cycles)
3. Recommend removing edges with minimal disruption
4. Show preview of resulting DAG

**Implementation:**

```typescript
interface CycleBreakSuggestion {
  edge: Edge
  impact: number // How many paths affected
  reason: string
}

get cycleBreakSuggestions(): CycleBreakSuggestion[] {
  const sccs = this.stronglyConnectedComponents
  const suggestions: CycleBreakSuggestion[] = []

  for (const scc of sccs) {
    // Find "back edges" that create cycles
    const backEdges = this.findBackEdges(scc)

    backEdges.forEach(edge => {
      suggestions.push({
        edge,
        impact: this.calculateImpact(edge),
        reason: `Breaking this edge will separate ${scc.length} nodes into a DAG`
      })
    })
  }

  return suggestions.sort((a, b) => a.impact - b.impact) // Least impact first
}
```

#### 5. **Reachability Analysis**

For any two nodes, determine if they're in the same SCC:

```typescript
// Can A reach B and B reach A?
get nodeReachability(): Map<string, Set<string>> {
  const reachability = new Map()

  for (const scc of this.stronglyConnectedComponents) {
    // All nodes in SCC can reach each other
    for (const nodeA of scc) {
      if (!reachability.has(nodeA)) {
        reachability.set(nodeA, new Set())
      }
      for (const nodeB of scc) {
        if (nodeA !== nodeB) {
          reachability.get(nodeA).add(nodeB)
        }
      }
    }
  }

  return reachability
}
```

**Use cases:**

- "Can changes in A affect B?"
- "Are these services coupled?"
- Impact analysis

#### 6. **Flow Analysis** (Data/Control Flow)

SCCs help understand flow patterns:

```
Data Source → [Processing SCC] → Data Sink
              ↑              ↓
              └── Feedback ──┘
```

**Features:**

- Identify data sources (no incoming edges from outside SCC)
- Identify data sinks (no outgoing edges to outside SCC)
- Visualize flow direction
- Optimize data pipelines

#### 7. **Critical Path / Bottleneck Detection**

Large SCCs can be bottlenecks:

```
Before:                  After optimization:
[Huge SCC with          Break into smaller components
 20 nodes]              or extract shared services
```

**Metrics:**

- SCC size (larger = more coupling)
- SCC depth (nested SCCs)
- Edge density within SCC

#### 8. **Dependency Layer Visualization**

Arrange graph in layers based on SCC structure:

```
Layer 0: Source nodes (no incoming edges)
Layer 1: Nodes depending only on Layer 0
Layer 2: SCCs depending on Layer 0-1
Layer 3: Nodes depending on SCCs
```

**Benefits:**

- Clear visual hierarchy
- Understand dependency flow
- Identify architectural layers

#### 9. **Refactoring Suggestions**

Based on SCCs:

```
⚠️  SCC with 10+ nodes detected
💡 Consider:
   - Extract shared functionality
   - Break into smaller services
   - Add interface boundaries
   - Reduce coupling
```

#### 10. **Test Dependency Analysis**

In test/build dependency graphs:

```
[Core SCC]      [Feature A]     [Feature B]
- Utils         - Tests         - Tests
- Models        - Mocks         - Mocks
- Services
```

**Use cases:**

- Which tests depend on which components?
- Can tests run in parallel? (no SCCs = parallelizable)
- Test isolation analysis

### 🎯 **Advanced Features**

#### 11. **Temporal Analysis** (Track Changes Over Time)

```typescript
interface SCCHistory {
  timestamp: number
  sccs: string[][]
  changes: {
    added: string[][]
    removed: string[][]
    modified: string[][]
  }
}

// Track how coupling changes over time
get sccHistory(): SCCHistory[] {
  // Analyze event history to see how SCCs evolved
}
```

#### 12. **Interactive SCC Exploration**

UI features:

- Click SCC to highlight all nodes in component
- Collapse SCC into single node
- Expand SCC to see internal structure
- Show external dependencies of SCC
- Diff between SCCs

#### 13. **AI-Powered Insights**

Use SCCs with LLM analysis:

```typescript
interface GraphInsight {
  type: 'coupling' | 'feedback-loop' | 'bottleneck' | 'refactor'
  sccs: string[][]
  description: string
  recommendation: string
}

// Feed SCC structure to LLM for analysis
async function analyzeArchitecture(): Promise<GraphInsight[]> {
  const sccs = doc.stronglyConnectedComponents
  const prompt = `Analyze these strongly connected components: ${JSON.stringify(sccs)}`
  // LLM provides architectural insights
}
```

## Implementation Priority

### Phase 1 (Quick Wins) ⚡

1. ✅ Basic SCC detection (done)
2. ✅ Display in UI (done)
3. 🔨 Graph condensation (meta-graph view)
4. 🔨 Interactive highlighting (click to highlight SCC)

### Phase 2 (High Value) 🎯

5. 🔨 Cycle breaking recommendations (DAG mode)
6. 🔨 Community detection / clustering
7. 🔨 Reachability analysis

### Phase 3 (Advanced) 🚀

8. 🔨 Dependency layer visualization
9. 🔨 Refactoring suggestions
10. 🔨 Temporal analysis

### Phase 4 (AI-Enhanced) 🤖

11. 🔨 AI-powered architectural insights
12. 🔨 Automated refactoring proposals

## API Examples

### Get All SCCs

```typescript
const sccs = doc.stronglyConnectedComponents
console.log(`Found ${sccs.length} strongly connected components`)
```

### Check if Nodes are in Same SCC

```typescript
function areNodesInSameSCC(nodeA: string, nodeB: string): boolean {
  return doc.stronglyConnectedComponents.some((scc) => scc.includes(nodeA) && scc.includes(nodeB))
}
```

### Find Largest SCC (Most Coupled Component)

```typescript
const largestSCC = doc.stronglyConnectedComponents.sort((a, b) => b.length - a.length)[0]
console.log(`Largest component has ${largestSCC.length} nodes`)
```

### Suggest Edges to Remove for DAG

```typescript
function suggestEdgeRemovals(): Edge[] {
  const sccs = doc.stronglyConnectedComponents
  const suggestions: Edge[] = []

  for (const scc of sccs) {
    // Find all edges within this SCC
    const internalEdges = doc.edges.filter((e) => scc.includes(e.source) && scc.includes(e.target))

    // Suggest removing one edge to break cycle
    if (internalEdges.length > 0) {
      suggestions.push(internalEdges[0]) // Simple heuristic
    }
  }

  return suggestions
}
```

## Performance Considerations

### Tarjan's Algorithm Complexity

- **Time:** O(V + E) - Linear in graph size
- **Space:** O(V) - Stack depth
- **Fast enough** for interactive use on graphs up to 1000+ nodes

### Caching Strategy

```typescript
private _sccCache: string[][] | null = null
private _sccVersion: number = -1

get stronglyConnectedComponents(): string[][] {
  if (this._sccCache && this._sccVersion === this.version) {
    return this._sccCache
  }

  this._sccCache = this.findStronglyConnectedComponents()
  this._sccVersion = this.version
  return this._sccCache
}
```

## Conclusion

SCCs are **incredibly powerful** for:

- ✅ Understanding graph structure
- ✅ Identifying tightly coupled components
- ✅ Detecting feedback loops
- ✅ Simplifying complex graphs (condensation)
- ✅ Recommending refactorings
- ✅ Enabling DAG mode (cycle breaking)
- ✅ Community detection
- ✅ Dependency analysis

The foundation is **already implemented and tested** - now we can build amazing features on top of it! 🚀
