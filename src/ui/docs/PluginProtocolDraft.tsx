import { ArrowRight, Ban, CheckCircle2, GitCommitHorizontal, ShieldCheck } from 'lucide-react'

export function PluginProtocolDraft() {
  return (
    <div className="plugin-protocol-draft">
      <div className="docs-note docs-note-warning" role="note">
        <strong>Design draft:</strong> This is the intended extension boundary, not functionality
        available in version 0.1. The current in-process plugin registry remains internal.
      </div>

      <div className="plugin-live-lane" role="group" aria-label="Proposed live plugin command flow">
        <div className="plugin-lane-heading">
          <strong>Live host session</strong>
          <span>installed, trusted, enabled, and authorized</span>
        </div>
        <div className="plugin-command-flow">
          <span>
            <strong>Plugin</strong> immutable projection
          </span>
          <ArrowRight aria-hidden="true" size={18} />
          <span>
            <strong>Typed command</strong> intent + capability + revision
          </span>
          <ArrowRight aria-hidden="true" size={18} />
          <span>
            <strong>Host use case</strong> authorize + validate invariants
          </span>
          <ArrowRight aria-hidden="true" size={18} />
          <span>
            <strong>Commit</strong> persist + domain events
          </span>
        </div>
      </div>

      <div className="plugin-hook-phases">
        <span>
          <ShieldCheck aria-hidden="true" size={18} />
          <span className="plugin-hook-copy">
            <code>validateCommand</code>
            <span>read-only advice or typed veto</span>
          </span>
        </span>
        <span>
          <GitCommitHorizontal aria-hidden="true" size={18} />
          <span className="plugin-hook-copy">
            <code>onEventsCommitted</code>
            <span>may request a new command</span>
          </span>
        </span>
        <span>
          <CheckCircle2 aria-hidden="true" size={18} />
          <span className="plugin-hook-copy">
            <code>onDocumentOpened</code>
            <span>trusted plugins only</span>
          </span>
        </span>
      </div>

      <div
        className="plugin-nonlive-lane"
        role="group"
        aria-label="Deterministic operations without plugin hooks"
      >
        <div className="plugin-lane-heading">
          <strong>Non-live deterministic mode</strong>
          <span>portable inputs stay data-only</span>
        </div>
        <div className="plugin-no-hook-flow">
          <code>diff</code>
          <code>merge</code>
          <code>validation</code>
          <code>journal replay</code>
          <code>preview</code>
          <strong>
            <Ban aria-hidden="true" size={18} />
            hooks disabled
          </strong>
        </div>
      </div>

      <div className="plugin-boundary-grid">
        <span>
          <strong>Host-owned state changes</strong> Plugins submit commands from immutable
          projections; host use cases own stores, entities, CRDT collections, and repositories.
        </span>
        <span>
          <strong>Expected rejection is data</strong> <code>accepted | rejected</code> exposes
          authorization, validation, conflict, and invariant failures.
        </span>
        <span>
          <strong>Declarative extension merging</strong> Closed data strategies describe atomic,
          recursive, keyed, ordered, or set semantics.
        </span>
        <span>
          <strong>Bounded hooks</strong> Capabilities, time, memory, concurrency, cancellation,
          causal depth, and idempotency are host-controlled.
        </span>
      </div>
    </div>
  )
}
