import { useCallback } from 'react'

import { useGraphDocument } from './hooks/useGraphDocument'
import styles from './styles/graph-constraints.module.css'
import { DEFAULT_CONSTRAINTS } from '../modules/diagram/domain/models/GraphDocument'

/**
 * GraphConstraintsPanel - Configure graph structure constraints
 */
export function GraphConstraintsPanel() {
  const { doc, updateConfiguration } = useGraphDocument()

  const constraints = doc?.constraints || DEFAULT_CONSTRAINTS

  const handleToggle = useCallback(
    (key: keyof typeof constraints) => {
      if (!doc) return

      updateConfiguration({
        constraints: {
          ...constraints,
          [key]: !constraints[key],
        },
      })
    },
    [doc, constraints, updateConfiguration]
  )

  const handleMaxNestingChange = useCallback(
    (value: number) => {
      if (!doc) return

      updateConfiguration({
        constraints: {
          ...constraints,
          maxNestingDepth: value,
        },
      })
    },
    [doc, constraints, updateConfiguration]
  )

  if (!doc) return null

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h3 className={styles.title}>Graph Constraints</h3>
        <p className={styles.subtitle}>Control graph structure and behavior</p>
      </div>

      <div className={styles.content}>
        {/* Allow Cycles */}
        <div className={styles.setting}>
          <div className={styles['setting-main']}>
            <label className={styles.label} htmlFor="allow-cycles">
              <input
                type="checkbox"
                id="allow-cycles"
                className={styles.checkbox}
                checked={constraints.allowCycles ?? true}
                onChange={() => handleToggle('allowCycles')}
              />
              <span className={styles['label-text']}>Allow Cycles</span>
            </label>
            <p className={styles.description}>
              Permits feedback loops and bidirectional relationships. Disable to enforce DAG
              (Directed Acyclic Graph) structure.
            </p>
          </div>
          {!constraints.allowCycles && (
            <div className={styles.badge}>
              <span className={styles['badge-content']}>DAG Mode</span>
            </div>
          )}
        </div>

        {/* Require Strongly Connected */}
        <div className={styles.setting}>
          <div className={styles['setting-main']}>
            <label className={styles.label} htmlFor="require-scc">
              <input
                type="checkbox"
                id="require-scc"
                className={styles.checkbox}
                checked={constraints.requireStronglyConnected ?? false}
                onChange={() => handleToggle('requireStronglyConnected')}
              />
              <span className={styles['label-text']}>Require Strongly Connected</span>
            </label>
            <p className={styles.description}>
              Requires all nodes to be in one strongly connected component (every node can reach
              every other node).
            </p>
          </div>
        </div>

        {/* Max Nesting Depth */}
        <div className={styles.setting}>
          <div className={styles['setting-main']}>
            <label className={styles.label} htmlFor="max-nesting">
              <span className={styles['label-text']}>Max Subgraph Nesting</span>
            </label>
            <p className={styles.description}>
              Maximum depth of nested subgraphs (parent-child hierarchy).
            </p>
          </div>
          <div className={styles['input-group']}>
            <input
              type="number"
              id="max-nesting"
              className={styles['number-input']}
              min={1}
              max={10}
              value={constraints.maxNestingDepth ?? 5}
              onChange={(e) => handleMaxNestingChange(parseInt(e.target.value, 10))}
            />
            <span className={styles['input-suffix']}>levels</span>
          </div>
        </div>

        {/* Info Box */}
        <div className={styles.info}>
          <div className={styles['info-title']}>💡 When to use constraints</div>
          <ul className={styles['info-list']}>
            <li>
              <strong>DAG Mode:</strong> Dependency graphs, build systems, task workflows
            </li>
            <li>
              <strong>Allow Cycles:</strong> Agent loops, state machines, feedback systems
            </li>
            <li>
              <strong>Strongly Connected:</strong> Communication networks, peer-to-peer systems
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
