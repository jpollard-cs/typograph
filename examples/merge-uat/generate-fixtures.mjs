import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { format } from 'prettier'

const fixtureDirectory = dirname(fileURLToPath(import.meta.url))

const integrity = (character) => `sha256-${character.repeat(43)}=`

const description = (...lines) => `${lines.join('\n')}\n`

const node = ({ description: markdown, id, label, type, x, y, tags = [] }) => ({
  id,
  type,
  label,
  position: { x, y },
  data: { description: markdown, tags },
})

const edge = (id, source, target, label, style = {}) => ({
  id,
  source,
  target,
  label,
  style: { arrowDirection: 'to-target', type: 'smoothstep', ...style },
})

const baseDocument = {
  kind: 'typograph.document',
  schemaVersion: '2.0.0',
  createdWith: '0.1.0',
  minimumRuntimeVersion: '0.1.0',
  title: 'Northstar Commerce Fulfillment Platform',
  theme: 'neutral',
  snapshot: {
    nodes: [
      node({
        id: 'customer',
        type: 'actor',
        label: 'Customer',
        x: 0,
        y: 0,
        tags: ['persona', 'external'],
        description: description(
          '# Customer',
          '',
          'Browses products, places orders, tracks shipments, and requests returns.',
          '',
          '- Uses web and mobile clients',
          '- Receives transactional notifications'
        ),
      }),
      node({
        id: 'support-agent',
        type: 'actor',
        label: 'Support agent',
        x: 0,
        y: 220,
        tags: ['persona', 'internal'],
        description: description(
          '# Support agent',
          '',
          'Investigates customer and fulfillment issues through the web application.'
        ),
      }),
      node({
        id: 'web-app',
        type: 'client',
        label: 'Web storefront',
        x: 260,
        y: 0,
        tags: ['browser'],
        description: description(
          '# Web storefront',
          '',
          'Browser client for shopping and support workflows.',
          '',
          '```typescript',
          "type CheckoutState = 'basket' | 'payment' | 'confirmed'",
          '```'
        ),
      }),
      node({
        id: 'mobile-app',
        type: 'client',
        label: 'Mobile app',
        x: 260,
        y: 220,
        tags: ['ios', 'android'],
        description: description(
          '# Mobile app',
          '',
          'Native client optimized for repeat purchases and shipment tracking.'
        ),
      }),
      node({
        id: 'api-gateway',
        type: 'gateway',
        label: 'API gateway',
        x: 520,
        y: 110,
        tags: ['edge', 'security'],
        description: description(
          '# API gateway',
          '',
          'Terminates client sessions, applies request policy, and routes bounded APIs.',
          '',
          '```yaml',
          'rateLimit: 1200/minute',
          'requestTimeout: 8s',
          '```'
        ),
      }),
      node({
        id: 'identity-service',
        type: 'service',
        label: 'Identity service',
        x: 790,
        y: -180,
        tags: ['authentication'],
        description: description(
          '# Identity service',
          '',
          'Authenticates customers and support agents and issues scoped sessions.'
        ),
      }),
      node({
        id: 'catalog-service',
        type: 'service',
        label: 'Catalog service',
        x: 790,
        y: -20,
        tags: ['products'],
        description: description(
          '# Catalog service',
          '',
          'Serves product, price, and availability projections for browsing.'
        ),
      }),
      node({
        id: 'order-service',
        type: 'service',
        label: 'Order service',
        x: 790,
        y: 150,
        tags: ['checkout', 'aggregate'],
        description: description(
          '# Order service',
          '',
          'Owns checkout orchestration and the order aggregate from submission through fulfillment.',
          '',
          '## Operational contract',
          '',
          '- Persists an order before publishing domain events',
          '- Uses idempotency keys for checkout retries',
          '- Rejects inventory or payment races as typed outcomes',
          '',
          '## Delivery status',
          '',
          'Status: pilot',
          'Owner: Orders team',
          'Runbook: draft'
        ),
      }),
      node({
        id: 'payment-service',
        type: 'service',
        label: 'Payment service',
        x: 790,
        y: 320,
        tags: ['payments', 'pci'],
        description: description(
          '# Payment service',
          '',
          'Authorizes and captures payment while keeping card data outside the order boundary.'
        ),
      }),
      node({
        id: 'inventory-service',
        type: 'service',
        label: 'Inventory service',
        x: 790,
        y: 490,
        tags: ['stock'],
        description: description(
          '# Inventory service',
          '',
          'Reserves stock and releases expired reservations.'
        ),
      }),
      node({
        id: 'shipping-service',
        type: 'service',
        label: 'Shipping service',
        x: 790,
        y: 660,
        tags: ['fulfillment'],
        description: description(
          '# Shipping service',
          '',
          'Selects carriers, creates labels, and records tracking milestones.'
        ),
      }),
      node({
        id: 'notification-service',
        type: 'service',
        label: 'Notification service',
        x: 1060,
        y: 650,
        tags: ['email', 'push'],
        description: description(
          '# Notification service',
          '',
          'Turns committed fulfillment events into customer messages.'
        ),
      }),
      node({
        id: 'event-bus',
        type: 'queue',
        label: 'Commerce event bus',
        x: 1060,
        y: 240,
        tags: ['events'],
        description: description(
          '# Commerce event bus',
          '',
          'Carries immutable events between transaction boundaries.',
          '',
          '```mermaid',
          'flowchart LR',
          '  Order[Order committed] --> Bus[Event bus]',
          '  Bus --> Notify[Notify customer]',
          '  Bus --> Analyze[Update analytics]',
          '  Bus --> Audit[Record audit trail]',
          '```'
        ),
      }),
      node({
        id: 'order-worker',
        type: 'worker',
        label: 'Fulfillment worker',
        x: 1060,
        y: 400,
        tags: ['async'],
        description: description(
          '# Fulfillment worker',
          '',
          'Advances long-running order steps from durable events.'
        ),
      }),
      node({
        id: 'catalog-db',
        type: 'database',
        label: 'Catalog database',
        x: 1330,
        y: -20,
        tags: ['postgres'],
        description: description('# Catalog database', '', 'Stores products and price history.'),
      }),
      node({
        id: 'orders-db',
        type: 'database',
        label: 'Orders database',
        x: 1330,
        y: 150,
        tags: ['postgres'],
        description: description(
          '# Orders database',
          '',
          'Stores order aggregates and outbox rows.'
        ),
      }),
      node({
        id: 'payments-vault',
        type: 'database',
        label: 'Payment token vault',
        x: 1330,
        y: 320,
        tags: ['encrypted'],
        description: description(
          '# Payment token vault',
          '',
          'Stores provider tokens and audit evidence.'
        ),
      }),
      node({
        id: 'analytics-service',
        type: 'service',
        label: 'Analytics service',
        x: 1330,
        y: 490,
        tags: ['reporting'],
        description: description(
          '# Analytics service',
          '',
          'Builds bounded operational projections from committed events.',
          '',
          '```typograph-chart',
          '{',
          '  "version": "1.0",',
          '  "type": "line",',
          '  "title": "Orders processed",',
          '  "description": "Completed orders during merge-lab week.",',
          '  "axes": {',
          '    "x": { "label": "Day" },',
          '    "y": { "label": "Orders" }',
          '  },',
          '  "labels": ["Mon", "Tue", "Wed", "Thu", "Fri"],',
          '  "series": [',
          '    { "id": "completed", "label": "Completed", "values": [42, 55, 61, 73, 88] },',
          '    { "id": "delayed", "label": "Delayed", "values": [5, 4, 7, 3, 2] }',
          '  ]',
          '}',
          '```'
        ),
      }),
      node({
        id: 'audit-service',
        type: 'service',
        label: 'Audit service',
        x: 1330,
        y: 650,
        tags: ['compliance'],
        description: description(
          '# Audit service',
          '',
          'Records security and business events in an append-only trail.'
        ),
      }),
      node({
        id: 'legacy-reports',
        type: 'external',
        label: 'Legacy reports',
        x: 1590,
        y: 490,
        tags: ['legacy'],
        description: description(
          '# Legacy reports',
          '',
          'Receives a nightly analytics export while replacement dashboards are evaluated.',
          '',
          'Retirement target: Q4'
        ),
      }),
    ],
    edges: [
      edge('customer-web', 'customer', 'web-app', 'shops'),
      edge('customer-mobile', 'customer', 'mobile-app', 'shops'),
      edge('support-web', 'support-agent', 'web-app', 'supports'),
      edge('web-gateway', 'web-app', 'api-gateway', 'HTTPS'),
      edge('mobile-gateway', 'mobile-app', 'api-gateway', 'HTTPS'),
      edge('gateway-identity', 'api-gateway', 'identity-service', 'authenticates'),
      edge('gateway-catalog', 'api-gateway', 'catalog-service', 'browses'),
      edge('gateway-orders', 'api-gateway', 'order-service', 'checks out'),
      edge('orders-payments', 'order-service', 'payment-service', 'authorizes'),
      edge('orders-inventory', 'order-service', 'inventory-service', 'reserves'),
      edge('orders-shipping', 'order-service', 'shipping-service', 'fulfills'),
      edge('orders-events', 'order-service', 'event-bus', 'publishes', { dashed: true }),
      edge('catalog-storage', 'catalog-service', 'catalog-db', 'reads'),
      edge('orders-storage', 'order-service', 'orders-db', 'persists'),
      edge('payments-storage', 'payment-service', 'payments-vault', 'tokenizes'),
      edge('events-worker', 'event-bus', 'order-worker', 'dispatches'),
      edge('events-notifications', 'event-bus', 'notification-service', 'notifies'),
      edge('events-analytics', 'event-bus', 'analytics-service', 'projects'),
      edge('events-audit', 'event-bus', 'audit-service', 'records'),
      edge('worker-inventory', 'order-worker', 'inventory-service', 'reconciles'),
      edge('shipping-notifications', 'shipping-service', 'notification-service', 'updates'),
      edge('analytics-legacy', 'analytics-service', 'legacy-reports', 'nightly export', {
        dashed: true,
      }),
    ],
  },
  configuration: {
    quickActionTypes: ['actor', 'client', 'service', 'database'],
    nodeTypes: [
      {
        type: 'actor',
        label: 'Person',
        icon: 'fa-solid fa-user',
        style: { bgColor: '#fce7f3', textColor: '#9d174d', shape: 'pill' },
      },
      {
        type: 'client',
        label: 'Client',
        icon: 'fa-solid fa-mobile-screen',
        style: { bgColor: '#dbeafe', textColor: '#1e40af', shape: 'rounded' },
      },
      {
        type: 'gateway',
        label: 'Gateway',
        icon: 'fa-solid fa-shield-halved',
        style: { bgColor: '#fef3c7', textColor: '#92400e', shape: 'sharp' },
      },
      {
        type: 'service',
        label: 'Service',
        style: { bgColor: '#dcfce7', textColor: '#166534', shape: 'rounded' },
      },
      {
        type: 'queue',
        label: 'Event stream',
        icon: 'fa-solid fa-wave-square',
        style: { bgColor: '#ede9fe', textColor: '#6d28d9', shape: 'pill' },
      },
      {
        type: 'worker',
        label: 'Worker',
        icon: 'fa-solid fa-gears',
        style: { bgColor: '#cffafe', textColor: '#155e75', shape: 'card' },
      },
      {
        type: 'database',
        label: 'Data store',
        icon: 'fa-solid fa-database',
        style: { bgColor: '#e0e7ff', textColor: '#3730a3', shape: 'sharp' },
      },
      {
        type: 'external',
        label: 'External system',
        icon: 'fa-solid fa-arrow-up-right-from-square',
        style: { bgColor: '#f3f4f6', textColor: '#374151', shape: 'minimal' },
      },
    ],
    appearance: {
      background: 'dots',
      defaultNodeShape: 'rounded',
      defaultEdgeType: 'smoothstep',
      mermaidTheme: 'neutral',
    },
    layout: {
      algorithm: 'layered',
      direction: 'RIGHT',
      edgeRouting: 'ORTHOGONAL',
      nodeSpacing: 90,
      layerSpacing: 150,
      autoLayoutOnGroup: true,
    },
    constraints: { allowCycles: false, maxNestingDepth: 5 },
  },
  typeDependencies: [{ id: '@acme/platform-types', version: '1.0.0', integrity: integrity('A') }],
  templates: {
    'incident-response': {
      nodes: [
        node({
          id: 'detect',
          type: 'service',
          label: 'Detect',
          x: 0,
          y: 0,
          description: description('# Detect', '', 'Confirm the alert and establish impact.'),
        }),
        node({
          id: 'contain',
          type: 'service',
          label: 'Contain',
          x: 240,
          y: 0,
          description: description('# Contain', '', 'Limit customer impact and preserve evidence.'),
        }),
        node({
          id: 'recover',
          type: 'service',
          label: 'Recover',
          x: 480,
          y: 0,
          description: description('# Recover', '', 'Restore service and verify durable health.'),
        }),
      ],
      edges: [
        edge('detect-contain', 'detect', 'contain', 'triage'),
        edge('contain-recover', 'contain', 'recover', 'restore'),
      ],
    },
  },
  metadata: {
    owner: 'Commerce Platform',
    lifecycle: 'active',
    mergeLab: { purpose: 'CLI UAT', revision: 1 },
  },
  extensions: {
    'io.typograph.merge-lab': {
      review: {
        status: 'draft',
        reviewers: ['ada'],
        votes: { approved: 0, changesRequested: 0 },
      },
    },
  },
}

function cloneBase() {
  return structuredClone(baseDocument)
}

function findNode(document, id) {
  const found = document.snapshot.nodes.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`Missing fixture node '${id}'`)
  return found
}

function findEdge(document, id) {
  const found = document.snapshot.edges.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`Missing fixture edge '${id}'`)
  return found
}

function findNodeType(document, type) {
  const found = document.configuration.nodeTypes.find((candidate) => candidate.type === type)
  if (!found) throw new Error(`Missing fixture node type '${type}'`)
  return found
}

function removeNode(document, id) {
  document.snapshot.nodes = document.snapshot.nodes.filter((candidate) => candidate.id !== id)
  document.snapshot.edges = document.snapshot.edges.filter(
    (candidate) => candidate.source !== id && candidate.target !== id
  )
}

function setPositionFromBase(document, id, offset) {
  const base = findNode(baseDocument, id).position
  findNode(document, id).position = { x: base.x + offset.x, y: base.y + offset.y }
}

function compatibleAda() {
  const document = cloneBase()
  document.title = 'Northstar Commerce Fulfillment Platform - reliability pass'
  document.theme = 'pastel'
  findNode(document, 'api-gateway').label = 'Edge API gateway'
  findNode(document, 'order-service').data.description = findNode(
    document,
    'order-service'
  ).data.description.replace('# Order service', '# Order orchestration service')
  setPositionFromBase(document, 'catalog-service', { x: 30, y: -25 })
  setPositionFromBase(document, 'analytics-service', { x: 35, y: 15 })
  document.snapshot.nodes.push(
    node({
      id: 'fraud-screening',
      type: 'service',
      label: 'Fraud screening',
      x: 1060,
      y: 70,
      tags: ['risk'],
      description: description(
        '# Fraud screening',
        '',
        'Scores checkout intent through a bounded synchronous policy.'
      ),
    })
  )
  document.snapshot.edges.push(
    edge('orders-fraud', 'order-service', 'fraud-screening', 'screens'),
    edge('fraud-payments', 'fraud-screening', 'payment-service', 'approves'),
    edge('orders-analytics-ada', 'order-service', 'analytics-service', 'order metrics', {
      dashed: true,
    })
  )
  removeNode(document, 'legacy-reports')
  document.snapshot.edges = document.snapshot.edges.filter(({ id }) => id !== 'support-web')
  findNodeType(document, 'service').label = 'Application service'
  document.typeDependencies.push({
    id: '@acme/observability-types',
    version: '1.0.0',
    integrity: integrity('B'),
  })
  document.extensions['io.typograph.merge-lab'].review.status = 'ready'
  document.metadata.mergeLab.adaReview = 'reliability'
  document.templates['incident-response'].nodes.find(({ id }) => id === 'contain').label =
    'Contain impact'
  return document
}

function compatibleGrace() {
  const document = cloneBase()
  findNode(document, 'inventory-service').label = 'Inventory and reservations'
  findNode(document, 'order-service').data.description = findNode(
    document,
    'order-service'
  ).data.description.replace('Runbook: draft', 'Runbook: reviewed')
  setPositionFromBase(document, 'shipping-service', { x: -20, y: 35 })
  setPositionFromBase(document, 'notification-service', { x: 25, y: 30 })
  document.snapshot.nodes.push(
    node({
      id: 'returns-service',
      type: 'service',
      label: 'Returns service',
      x: 790,
      y: 820,
      tags: ['returns'],
      description: description(
        '# Returns service',
        '',
        'Coordinates return eligibility, labels, and refund intent.'
      ),
    })
  )
  document.snapshot.edges.push(
    edge('gateway-returns', 'api-gateway', 'returns-service', 'requests return'),
    edge('returns-orders', 'returns-service', 'order-service', 'references'),
    edge('orders-analytics-grace', 'order-service', 'analytics-service', 'order metrics', {
      dashed: true,
    })
  )
  document.snapshot.edges = document.snapshot.edges.filter(({ id }) => id !== 'customer-mobile')
  findNodeType(document, 'service').icon = 'fa-solid fa-cubes'
  document.typeDependencies.push({
    id: '@acme/security-types',
    version: '1.0.0',
    integrity: integrity('C'),
  })
  document.extensions['io.typograph.merge-lab'].review.votes.approved = 1
  document.metadata.mergeLab.graceReview = 'operability'
  document.templates['incident-response'].nodes.find(
    ({ id }) => id === 'recover'
  ).data.description = description(
    '# Recover',
    '',
    'Restore service, verify durable health, and schedule the learning review.'
  )
  document.snapshot.nodes.reverse()
  document.snapshot.edges.reverse()
  return document
}

const groupedLayoutIds = [
  'api-gateway',
  'identity-service',
  'catalog-service',
  'order-service',
  'payment-service',
  'inventory-service',
  'shipping-service',
]

function conflictingAda() {
  const document = compatibleAda()
  findNode(document, 'payment-service').label = 'Payments and risk'
  findNode(document, 'order-service').data.description = findNode(
    document,
    'order-service'
  ).data.description.replace('Status: pilot', 'Status: production')
  document.snapshot.nodes.push(
    node({
      id: 'checkout-policy',
      type: 'service',
      label: 'Checkout policy - Ada',
      x: 1040,
      y: -80,
      tags: ['policy'],
      description: description(
        '# Checkout policy',
        '',
        'Ada proposes a synchronous policy service.'
      ),
    })
  )
  findEdge(document, 'gateway-orders').target = 'payment-service'
  groupedLayoutIds.forEach((id) => setPositionFromBase(document, id, { x: 70, y: 45 }))
  document.configuration.quickActionTypes = ['gateway', 'service', 'queue', 'database']
  document.configuration.layout.direction = 'DOWN'
  document.typeDependencies = document.typeDependencies.map((dependency) =>
    dependency.id === '@acme/platform-types'
      ? { id: dependency.id, version: '1.1.0', integrity: integrity('D') }
      : dependency
  )
  document.extensions['io.typograph.merge-lab'].review.reviewers = ['ada', 'linus']
  document.snapshot.edges.push(
    edge('analytics-audit', 'analytics-service', 'audit-service', 'correlates')
  )
  return document
}

function conflictingGrace() {
  const document = compatibleGrace()
  findNode(document, 'payment-service').label = 'Payment orchestration'
  findNode(document, 'order-service').data.description = findNode(
    document,
    'order-service'
  ).data.description.replace('Status: pilot', 'Status: beta')
  document.snapshot.nodes.push(
    node({
      id: 'checkout-policy',
      type: 'worker',
      label: 'Checkout policy - Grace',
      x: 1080,
      y: -60,
      tags: ['policy', 'async'],
      description: description(
        '# Checkout policy',
        '',
        'Grace proposes an asynchronous policy worker.'
      ),
    })
  )
  findEdge(document, 'gateway-orders').source = 'web-app'
  groupedLayoutIds.forEach((id) => setPositionFromBase(document, id, { x: -45, y: 105 }))
  document.configuration.quickActionTypes = ['client', 'service', 'database', 'queue']
  document.configuration.layout.direction = 'LEFT'
  document.typeDependencies = document.typeDependencies.map((dependency) =>
    dependency.id === '@acme/platform-types'
      ? { id: dependency.id, version: '2.0.0', integrity: integrity('E') }
      : dependency
  )
  document.extensions['io.typograph.merge-lab'].review.reviewers = ['grace', 'ada']
  findNode(document, 'legacy-reports').data.description = description(
    '# Legacy reporting bridge',
    '',
    'Grace proposes retaining this integration for quarterly finance exports.',
    '',
    'Retirement target: next year'
  )
  document.snapshot.edges.push(
    edge('audit-analytics', 'audit-service', 'analytics-service', 'enriches'),
    edge('audit-legacy', 'audit-service', 'legacy-reports', 'quarterly export', { dashed: true })
  )
  return document
}

const fixtures = [
  ['base.typograph.json', baseDocument],
  ['automatic/offline-ada.typograph.json', compatibleAda()],
  ['automatic/offline-grace.typograph.json', compatibleGrace()],
  ['conflicts/offline-ada.typograph.json', conflictingAda()],
  ['conflicts/offline-grace.typograph.json', conflictingGrace()],
]

for (const [relativePath, document] of fixtures) {
  const outputPath = join(fixtureDirectory, relativePath)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, await format(JSON.stringify(document), { parser: 'json' }), 'utf8')
}

console.log(`Wrote ${fixtures.length} merge UAT fixtures`)
