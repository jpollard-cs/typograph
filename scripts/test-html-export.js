#!/usr/bin/env node

/**
 * Manual test for HTML export functionality
 * This creates a test diagram and exports it as HTML
 */

import { writeFileSync } from 'fs'

import { DEFAULT_CONFIG } from '../src/core/config.js'
import { HtmlExportPlugin } from '../src/core/plugins/exporters/htmlExporter.js'

const testDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'Test Interactive Export',
  theme: 'light',
  snapshot: {
    nodes: [
      {
        id: 'node1',
        type: 'service',
        label: 'User Service',
        position: { x: 100, y: 100 },
        data: {
          description: 'Handles user authentication and profile management',
        },
      },
      {
        id: 'node2',
        type: 'database',
        label: 'User DB',
        position: { x: 300, y: 100 },
        data: {},
      },
    ],
    edges: [
      {
        id: 'edge1',
        source: 'node1',
        target: 'node2',
        label: 'reads/writes',
      },
    ],
  },
  events: [
    {
      id: 'evt1',
      ts: Date.now(),
      actor: 'test',
      op: 'add_node',
      payload: {
        node: {
          id: 'node1',
          type: 'service',
          label: 'User Service',
          position: { x: 100, y: 100 },
          data: {
            description: 'Handles user authentication and profile management',
          },
        },
      },
    },
    {
      id: 'evt2',
      ts: Date.now(),
      actor: 'test',
      op: 'add_node',
      payload: {
        node: {
          id: 'node2',
          type: 'database',
          label: 'User DB',
          position: { x: 300, y: 100 },
          data: {},
        },
      },
    },
    {
      id: 'evt3',
      ts: Date.now(),
      actor: 'test',
      op: 'add_edge',
      payload: {
        edge: {
          id: 'edge1',
          source: 'node1',
          target: 'node2',
          label: 'reads/writes',
        },
      },
    },
  ],
}

async function testExport() {
  console.log('🧪 Testing HTML export...')

  const plugin = new HtmlExportPlugin()
  const html = await plugin.export(testDoc, DEFAULT_CONFIG)

  // Verify the HTML contains expected content
  const checks = [
    { name: 'Has DOCTYPE', test: html.includes('<!DOCTYPE html>') },
    { name: 'Has diagram title', test: html.includes('Test Interactive Export') },
    { name: 'Has node data', test: html.includes('User Service') },
    { name: 'Has edge data', test: html.includes('reads/writes') },
    { name: 'No placeholder left', test: !html.match(/__EMBEDDED_DIAGRAM__\s*:\s*null/) },
    { name: 'Has serialized data', test: html.includes('"kind":"orchestrator.graph"') },
  ]

  let allPassed = true
  for (const check of checks) {
    const status = check.test ? '✅' : '❌'
    console.log(`${status} ${check.name}`)
    if (!check.test) allPassed = false
  }

  if (allPassed) {
    const outputPath = '/tmp/test-export.html'
    writeFileSync(outputPath, html, 'utf-8')
    console.log('\n✅ All checks passed!')
    console.log(`📄 Test export saved to: ${outputPath}`)
    console.log(`📊 Export size: ${(html.length / 1024 / 1024).toFixed(2)} MB`)
    console.log('\n💡 To test manually:')
    console.log(`   1. Copy the file to your local machine`)
    console.log(`   2. Open it in a web browser`)
    console.log(`   3. Verify the diagram renders and is interactive`)
  } else {
    console.error('\n❌ Some checks failed!')
    process.exit(1)
  }
}

testExport().catch((err) => {
  console.error('❌ Test failed:', err)
  process.exit(1)
})
