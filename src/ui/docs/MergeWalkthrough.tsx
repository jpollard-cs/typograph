import {
  ArrowDown,
  ArrowRight,
  CircleCheck,
  CircleX,
  FileJson2,
  FilePlus2,
  LockKeyhole,
  PlugZap,
  ShieldCheck,
  Shuffle,
  TriangleAlert,
} from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

type MergeChapterId = 'cli' | 'envelope' | 'identity' | 'merge' | 'outcomes'
type MergeTone = 'mint' | 'rose' | 'sky' | 'violet'

interface MergeChapter {
  readonly detail: string
  readonly id: MergeChapterId
  readonly label: string
  readonly title: string
}

const mergeChapters = [
  {
    id: 'envelope',
    label: 'Envelope',
    title: 'Portable document envelope',
    detail: 'A versioned data envelope surrounds one validated graph aggregate.',
  },
  {
    id: 'identity',
    label: 'Identity',
    title: 'Stable identity and value boundaries',
    detail: 'IDs identify entities; atomic boundaries prevent invented hybrid values.',
  },
  {
    id: 'merge',
    label: 'Merge',
    title: 'Three-way semantic merge',
    detail: 'Base, ours, and theirs combine by meaning rather than array position.',
  },
  {
    id: 'outcomes',
    label: 'Outcomes',
    title: 'Typed outcomes and review',
    detail: 'Results are typed as merged, needs-review, or rejected.',
  },
  {
    id: 'cli',
    label: 'CLI',
    title: 'CLI and review evidence',
    detail: 'Create-only artifacts and exact-byte digests make automation reviewable.',
  },
] as const satisfies readonly MergeChapter[]

function EnvelopeScene() {
  return (
    <div className="merge-envelope" role="group" aria-label="Typograph document schema tree">
      <div className="merge-root merge-enter-1">
        <FileJson2 aria-hidden="true" size={19} />
        <code>typograph.document</code>
        <span>data only</span>
      </div>
      <div className="merge-schema-branches">
        <div className="merge-schema-branch merge-tone-violet merge-enter-2">
          <strong>Compatibility envelope</strong>
          <code>kind: &quot;typograph.document&quot;</code>
          <code>schemaVersion: &quot;2.x&quot;</code>
          <code>createdWith: SemVer</code>
          <code>minimumRuntimeVersion?: SemVer</code>
          <code>title?, theme?</code>
        </div>
        <div className="merge-schema-branch merge-tone-mint merge-enter-3">
          <strong>Graph aggregate</strong>
          <code>snapshot.nodes[]</code>
          <code>snapshot.edges[]</code>
          <code>templates?: Record&lt;string, GraphState&gt;</code>
          <code>configuration</code>
          <span>References and containment invariants apply.</span>
        </div>
        <div className="merge-schema-branch merge-tone-sky merge-enter-4">
          <strong>Supporting data</strong>
          <code>typeDependencies?</code>
          <code>metadata?</code>
          <code>extensions: Record&lt;ExtensionId, JsonValue&gt;</code>
          <span>Compatible unknown fields round-trip.</span>
        </div>
      </div>
      <div className="merge-rule-strip merge-enter-5">
        <span>
          <strong>Source-control ancestry</strong>
          Ancestry is supplied out of band, normally through source control.
        </span>
        <span>
          <strong>Canonical serialization</strong>
          UTF-8, sorted object keys, two spaces, final newline.
        </span>
      </div>
    </div>
  )
}

function EntityList({
  label,
  nodes,
}: {
  readonly label: string
  readonly nodes: ReadonlyArray<readonly [string, string, MergeTone]>
}) {
  return (
    <div className="merge-entity-list">
      <strong>{label}</strong>
      {nodes.map(([id, nodeLabel, tone]) => (
        <div className={`merge-entity merge-tone-${tone}`} key={id}>
          <code>{id}</code>
          <span>{nodeLabel}</span>
        </div>
      ))}
    </div>
  )
}

function IdentityScene() {
  return (
    <div>
      <div
        className="merge-identity-demo"
        role="group"
        aria-label="Nodes paired by stable ID after reordering"
      >
        <div className="merge-enter-1">
          <EntityList
            label="Before"
            nodes={[
              ['api', 'API', 'violet'],
              ['queue', 'Queue', 'mint'],
              ['worker', 'Worker', 'sky'],
            ]}
          />
        </div>
        <div className="merge-identity-rule merge-enter-2">
          <Shuffle aria-hidden="true" size={22} />
          <strong>Pair by ID</strong>
          <span>Stable through reordering</span>
        </div>
        <div className="merge-enter-3">
          <EntityList
            label="After"
            nodes={[
              ['worker', 'Worker', 'sky'],
              ['api', 'Public API', 'violet'],
              ['queue', 'Queue', 'mint'],
            ]}
          />
        </div>
      </div>
      <div className="docs-table-scroll merge-enter-4">
        <table className="merge-boundary-table">
          <thead>
            <tr>
              <th scope="col">Path</th>
              <th scope="col">Identity</th>
              <th scope="col">Merge boundary</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>nodes / edges</code>
              </td>
              <td>
                <code>id</code>
              </td>
              <td>Independent fields recurse</td>
            </tr>
            <tr>
              <td>
                <code>nodeTypes</code>
              </td>
              <td>
                <code>type</code>
              </td>
              <td>Definition fields recurse</td>
            </tr>
            <tr>
              <td>
                <code>typeDependencies</code>
              </td>
              <td>
                <code>id</code>
              </td>
              <td>Whole lock is atomic</td>
            </tr>
            <tr>
              <td>
                <code>node.position</code>
              </td>
              <td>owned by node</td>
              <td>
                <code>{'{x, y}'}</code> is atomic
              </td>
            </tr>
            <tr>
              <td>
                <code>edge endpoints</code>
              </td>
              <td>owned by edge</td>
              <td>Endpoint tuple is atomic</td>
            </tr>
            <tr>
              <td>
                <code>quickActionTypes</code>
              </td>
              <td>none</td>
              <td>Order is semantic</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="merge-rule-strip merge-enter-5">
        <span>
          <strong>Identity survives edits</strong> Renaming, moving, or reordering keeps the same
          node paired by ID.
        </span>
        <span>
          <strong>Similar nodes stay separate</strong> Each distinct ID remains distinct even when
          values and connections match.
        </span>
      </div>
    </div>
  )
}

function MergeDocumentNode({
  children,
  className = '',
  label,
}: {
  readonly children: ReactNode
  readonly className?: string
  readonly label: string
}) {
  return (
    <div className={`merge-document-node ${className}`}>
      <strong>{label}</strong>
      {children}
    </div>
  )
}

function MergeScene() {
  return (
    <div>
      <div
        className="merge-three-way"
        role="group"
        aria-label="Base branches into ours and theirs before producing a candidate"
      >
        <div className="merge-enter-1">
          <MergeDocumentNode label="base">
            <code>api.label = &quot;API&quot;</code>
            <code>theme = &quot;neutral&quot;</code>
          </MergeDocumentNode>
        </div>
        <ArrowRight className="merge-flow-arrow merge-enter-2" aria-hidden="true" />
        <div className="merge-branch-pair">
          <div className="merge-enter-2">
            <MergeDocumentNode label="ours" className="merge-tone-sky">
              <code>api.label = &quot;Public API&quot;</code>
              <span>theme unchanged</span>
            </MergeDocumentNode>
          </div>
          <div className="merge-enter-3">
            <MergeDocumentNode label="theirs" className="merge-tone-rose">
              <code>theme = &quot;pastel&quot;</code>
              <span>label unchanged</span>
            </MergeDocumentNode>
          </div>
        </div>
        <ArrowRight className="merge-flow-arrow merge-enter-4" aria-hidden="true" />
        <div className="merge-enter-4">
          <MergeDocumentNode label="validated candidate" className="merge-candidate">
            <code>api.label = &quot;Public API&quot;</code>
            <code>theme = &quot;pastel&quot;</code>
          </MergeDocumentNode>
        </div>
      </div>

      <div className="merge-policy-grid merge-enter-5">
        <span>
          <code>ours == theirs</code>
          <strong>take either</strong>
        </span>
        <span>
          <code>ours == base</code>
          <strong>take theirs</strong>
        </span>
        <span>
          <code>theirs == base</code>
          <strong>take ours</strong>
        </span>
        <span>
          <code>both changed</code>
          <strong>path rule or conflict</strong>
        </span>
      </div>

      <div className="merge-collaboration-lanes merge-enter-6">
        <span>
          <strong>Online collaboration</strong> CRDT/Yjs convergence already in the local format and
          runtime; hosted multi-user sessions are not productized yet.
        </span>
        <span>
          <strong>Offline/source control</strong> Three-way semantic merge over materialized
          snapshots and stable IDs, with Git as the file carrier.
        </span>
      </div>
      <p className="merge-footnote merge-enter-6">
        Domain-event journals may improve explanations only when replay from base reproduces the
        branch digest exactly.
      </p>
    </div>
  )
}

function Outcome({
  children,
  icon,
  status,
  tone,
}: {
  readonly children: ReactNode
  readonly icon: ReactNode
  readonly status: string
  readonly tone: MergeTone
}) {
  return (
    <div className={`merge-outcome merge-tone-${tone}`}>
      <div>
        {icon}
        <code>{status}</code>
      </div>
      {children}
    </div>
  )
}

function OutcomesScene() {
  return (
    <div>
      <div className="merge-validation-gate merge-enter-1">
        <ShieldCheck aria-hidden="true" size={20} />
        <strong>Validate base, ours, and theirs</strong>
        <span>schema + references + containment + cycle constraints + limits</span>
      </div>
      <div className="merge-down-arrow merge-enter-2">
        <ArrowDown aria-hidden="true" />
      </div>
      <div className="merge-outcome-grid">
        <div className="merge-enter-3">
          <Outcome status="merged" tone="mint" icon={<CircleCheck aria-hidden="true" size={19} />}>
            <span>validated document</span>
            <span>notices</span>
            <strong>eligible to write</strong>
          </Outcome>
        </div>
        <div className="merge-enter-4">
          <Outcome
            status="needs-review"
            tone="violet"
            icon={<TriangleAlert aria-hidden="true" size={19} />}
          >
            <span>schema-valid preview</span>
            <span>typed conflicts + notices</span>
            <strong>review report only</strong>
          </Outcome>
        </div>
        <div className="merge-enter-5">
          <Outcome status="rejected" tone="rose" icon={<CircleX aria-hidden="true" size={19} />}>
            <span>boundary or aggregate errors</span>
            <span>actionable paths</span>
            <strong>requires correction</strong>
          </Outcome>
        </div>
      </div>
      <div className="merge-conflict-grid merge-enter-6">
        <span>
          <code>value</code> divergent scalar or delete-edit
        </span>
        <span>
          <code>entity</code> same ID added differently
        </span>
        <span>
          <code>topology</code> endpoint tuple diverged
        </span>
        <span>
          <code>layout</code> grouped position changes
        </span>
        <span>
          <code>ordered-array</code> both lists changed
        </span>
        <span>
          <code>invariant</code> combined aggregate is invalid
        </span>
      </div>
      <div className="merge-rule-strip merge-enter-6">
        <span>
          <strong>Deterministic preview</strong> Unresolved conflicts show ours without accepting
          it.
        </span>
        <span>
          <strong>Explicit resolution</strong> Choose a branch, custom value, recomputed layout, or
          manual correction where supported.
        </span>
      </div>
    </div>
  )
}

function CliScene() {
  return (
    <div>
      <div className="merge-cli-grid">
        <div className="merge-cli-command merge-enter-1">
          <strong>
            <code>typograph diff before after</code>
          </strong>
          <span>Semantic JSON Pointer paths use virtual entity IDs.</span>
          <div>
            <code>0 identical</code>
            <code>1 different*</code>
            <code>2 rejected</code>
          </div>
          <small>
            * with <code>--check</code>; ordinary differences otherwise exit 0.
          </small>
        </div>
        <div className="merge-cli-command merge-enter-2">
          <strong>
            <code>typograph merge --base --ours --theirs</code>
          </strong>
          <span>Choose one explicit use case.</span>
          <div>
            <code>--check</code>
            <code>--output new.json</code>
          </div>
          <small>Existing output stays untouched.</small>
        </div>
      </div>

      <div className="merge-report merge-enter-3">
        <div className="merge-report-heading">
          <FileJson2 aria-hidden="true" size={19} />
          <strong>
            <code>typograph.merge-report</code>
          </strong>
          <span>conflicts only</span>
        </div>
        <div className="merge-report-grid">
          <span>
            <strong>Envelope</strong>
            <code>schemaVersion: &quot;1.0.0&quot;</code>
            <code>createdWith: SemVer</code>
          </span>
          <span>
            <strong>Exact input evidence</strong>
            <code>base: {'{ filePath, sha256 }'}</code>
            <code>ours / theirs</code>
          </span>
          <span>
            <strong>Review data</strong>
            <code>candidate</code>
            <code>conflicts[] + notices[]</code>
          </span>
        </div>
      </div>

      <div className="merge-security-strip merge-enter-4">
        <span>
          <LockKeyhole aria-hidden="true" size={17} />
          raw-byte SHA-256 binding
        </span>
        <span>
          <FilePlus2 aria-hidden="true" size={17} />
          create-only atomic artifacts
        </span>
        <span>
          <ShieldCheck aria-hidden="true" size={17} />
          bounded candidate complexity
        </span>
        <span>
          <PlugZap aria-hidden="true" size={17} />
          plugin-free execution
        </span>
      </div>
    </div>
  )
}

function MergeChapterScene({ chapterId }: { readonly chapterId: MergeChapterId }) {
  switch (chapterId) {
    case 'envelope':
      return <EnvelopeScene />
    case 'identity':
      return <IdentityScene />
    case 'merge':
      return <MergeScene />
    case 'outcomes':
      return <OutcomesScene />
    case 'cli':
      return <CliScene />
  }
}

export function MergeWalkthrough() {
  const [activeId, setActiveId] = useState<MergeChapterId>('envelope')
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIndex = mergeChapters.findIndex((chapter) => chapter.id === activeId)
  if (activeIndex < 0) throw new Error(`Merge walkthrough invariant failed for '${activeId}'`)
  const activeChapter = mergeChapters[activeIndex]
  if (!activeChapter)
    throw new Error(`Merge walkthrough index invariant failed for '${activeIndex}'`)

  const selectChapter = (index: number, focus: boolean) => {
    const normalizedIndex = (index + mergeChapters.length) % mergeChapters.length
    const chapter = mergeChapters[normalizedIndex]
    if (!chapter)
      throw new Error(`Merge walkthrough index invariant failed for '${normalizedIndex}'`)
    setActiveId(chapter.id)
    if (focus) requestAnimationFrame(() => tabRefs.current[normalizedIndex]?.focus())
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      selectChapter(index - 1, true)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      selectChapter(index + 1, true)
    } else if (event.key === 'Home') {
      event.preventDefault()
      selectChapter(0, true)
    } else if (event.key === 'End') {
      event.preventDefault()
      selectChapter(mergeChapters.length - 1, true)
    }
  }

  return (
    <div className="merge-walkthrough">
      <div
        className="merge-walkthrough-tabs"
        role="tablist"
        aria-label="Merge walkthrough chapters"
      >
        {mergeChapters.map((chapter, index) => (
          <button
            key={chapter.id}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            id={`merge-tab-${chapter.id}`}
            type="button"
            role="tab"
            aria-controls={`merge-panel-${chapter.id}`}
            aria-selected={chapter.id === activeId}
            tabIndex={chapter.id === activeId ? 0 : -1}
            onClick={() => selectChapter(index, false)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            {chapter.label}
          </button>
        ))}
      </div>

      <div className="merge-walkthrough-progress" aria-hidden="true">
        <span style={{ width: `${((activeIndex + 1) / mergeChapters.length) * 100}%` }} />
      </div>

      <div className="merge-walkthrough-stage">
        <div
          key={activeChapter.id}
          className="merge-walkthrough-scene"
          id={`merge-panel-${activeChapter.id}`}
          role="tabpanel"
          aria-labelledby={`merge-tab-${activeChapter.id}`}
        >
          <MergeChapterScene chapterId={activeChapter.id} />
        </div>
      </div>

      <div className="merge-walkthrough-caption" aria-live="polite" aria-atomic="true">
        <strong>{activeChapter.title}</strong>
        <span>{activeChapter.detail}</span>
      </div>
    </div>
  )
}
