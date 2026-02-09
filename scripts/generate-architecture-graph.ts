import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

import * as ts from 'typescript'

// --- Configuration ---
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = path.join(PROJECT_ROOT, 'src')
const OUTPUT_FILE = path.join(PROJECT_ROOT, 'src', 'core', 'generated-architecture.json')

const EXCLUDED_DIRS = [
  '__tests__',
  'test',
  'tests',
  'types',
  'mocks',
  'fixtures',
  'integration',
  'e2e',
]
const EXCLUDED_FILES = ['.d.ts', '.test.ts', '.spec.ts', '.stories.tsx', '.test.tsx', '.spec.tsx']

// --- Typograph Schema Types ---
interface GraphNode {
  id: string
  type: string
  label: string
  position: { x: number; y: number }
  parentId?: string
  data: {
    description?: string
    tags?: string[]
    icon?: string
    style?: Record<string, unknown>
    [key: string]: unknown
  }
}

interface GraphEdge {
  id: string
  source: string
  target: string
  label?: string
  style?: {
    animated?: boolean
    color?: string
    type?: string
    arrowDirection?: string
    width?: number
    dashed?: boolean
  }
}

// --- Node Classifications ---
const NODE_STYLES: Record<
  string,
  { label: string; icon: string; bgColor: string; txtColor: string }
> = {
  repository: {
    label: 'Repository',
    icon: 'fa-solid fa-database',
    bgColor: '#e3f2fd',
    txtColor: '#0d47a1',
  }, // Blue
  service: {
    label: 'Service',
    icon: 'fa-solid fa-microchip',
    bgColor: '#f3e5f5',
    txtColor: '#4a148c',
  }, // Purple
  adapter: { label: 'Adapter', icon: 'fa-solid fa-plug', bgColor: '#e8f5e9', txtColor: '#1b5e20' }, // Green
  controller: {
    label: 'Controller',
    icon: 'fa-solid fa-gamepad',
    bgColor: '#fff3e0',
    txtColor: '#e65100',
  }, // Orange
  hook: { label: 'Hook', icon: 'fa-solid fa-bolt', bgColor: '#fffde7', txtColor: '#f57f17' }, // Yellow
  component: {
    label: 'Component',
    icon: 'fa-brands fa-react',
    bgColor: '#e0f7fa',
    txtColor: '#006064',
  }, // Cyan
  model: { label: 'Model', icon: 'fa-solid fa-cube', bgColor: '#fbe9e7', txtColor: '#bf360c' }, // Deep Orange
  utility: {
    label: 'Utility',
    icon: 'fa-solid fa-wrench',
    bgColor: '#f5f5f5',
    txtColor: '#616161',
  }, // Grey
  external: {
    label: 'Package',
    icon: 'fa-solid fa-box-open',
    bgColor: '#ECEFF1',
    txtColor: '#455A64',
  }, // Blue Grey
  schema: {
    label: 'Schema',
    icon: 'fa-solid fa-file-contract',
    bgColor: '#f1f8e9',
    txtColor: '#33691e',
  }, // Light Green
  context: {
    label: 'Context',
    icon: 'fa-solid fa-sitemap',
    bgColor: '#ede7f6',
    txtColor: '#311b92',
  }, // Deep Purple
}

// --- State ---
const nodes: GraphNode[] = []
const edges: GraphEdge[] = []
// Map<FilePath, Map<ExportName, NodeId>>
const fileExports = new Map<string, Map<string, string>>()
// Map<NodeId, GraphNode>
const nodeMap = new Map<string, GraphNode>()
// Set<PackageName>
const externalPackages = new Set<string>()

// --- Helpers ---

function getFileId(filePath: string): string {
  return path.relative(SRC_DIR, filePath).replace(/\\/g, '/')
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9-]/g, '_')
}

function getNodeType(name: string, filePath: string, _kind: ts.SyntaxKind): string {
  const _fileName = path.basename(filePath)
  const lowerName = name.toLowerCase()

  if (lowerName.endsWith('repository')) return 'repository'
  if (lowerName.endsWith('service')) return 'service'
  if (lowerName.endsWith('adapter')) return 'adapter'
  if (lowerName.endsWith('controller') || lowerName.endsWith('handler')) return 'controller'
  if (lowerName.startsWith('use')) return 'hook'
  if (lowerName.endsWith('context') || lowerName.endsWith('provider')) return 'context'
  if (lowerName.endsWith('schema') || lowerName.endsWith('dto')) return 'schema'

  // React Components
  if (path.extname(filePath) === '.tsx') {
    if (/^[A-Z]/.test(name)) return 'component' // PascalCase in TSX likely component
  }

  if (
    filePath.includes('/domain/') ||
    filePath.includes('/models/') ||
    lowerName.endsWith('entity') ||
    lowerName.endsWith('model')
  )
    return 'model'

  if (kind === ts.SyntaxKind.InterfaceDeclaration) return 'schema'

  return 'utility'
}

function resolveImportPath(currentFile: string, importPath: string): string | null {
  if (!importPath.startsWith('.')) return null // External

  const dir = path.dirname(currentFile)
  const resolved = path.resolve(dir, importPath)

  const extensions = ['.ts', '.tsx', '.d.ts', '/index.ts', '/index.tsx']

  // Exact match
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) return resolved

  // Extensions
  for (const ext of extensions) {
    if (fs.existsSync(resolved + ext)) return resolved + ext
  }

  return null
}

// --- Pass 1: Scan and Create Nodes ---
function scanFile(filePath: string) {
  const code = fs.readFileSync(filePath, 'utf-8')
  const sourceFile = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true)

  const exports = new Map<string, string>() // ExportName -> NodeId

  const visit = (node: ts.Node) => {
    // Look for exported Classes, Interfaces, Functions, Variables (consts)
    if (
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isVariableStatement(node)
    ) {
      // Check if exported
      const isExported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      const isDefault = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)

      if (!isExported && !isDefault) return // Skip internal details for now to reduce noise

      let name = ''
      const kind = node.kind

      if (ts.isVariableStatement(node)) {
        // Handle 'export const foo = ...'
        const decl = node.declarationList.declarations[0]
        if (ts.isIdentifier(decl.name)) {
          name = decl.name.text
        }
      } else if (node.name && ts.isIdentifier(node.name)) {
        name = node.name.text
      } else if (isDefault) {
        name = 'default'
        // Try to infer name from filename for default exports
        const base = path.basename(filePath, path.extname(filePath))
        if (base !== 'index') name = base
      }

      if (!name) return

      // Generate ID
      const fileId = getFileId(filePath)
      const rawId = `${fileId}__${name}` // Use double underscore for separator
      const nodeId = sanitizeId(rawId)

      // Determine Type
      const type = getNodeType(name, filePath, kind)
      // const style = NODE_STYLES[type] || NODE_STYLES['utility']; // Using defaults now

      const graphNode: GraphNode = {
        id: nodeId,
        type,
        label: name,
        position: { x: 0, y: 0 },
        data: {
          description: `Defined in ${path.basename(filePath)}`,
          // icon and style are now handled by configuration.nodeTypes
        },
      }

      nodes.push(graphNode)
      nodeMap.set(nodeId, graphNode)
      exports.set(name, nodeId)
      if (isDefault) exports.set('default', nodeId)
    }
  }

  ts.forEachChild(sourceFile, visit)
  fileExports.set(filePath, exports)
}

// --- Pass 2: Link Dependencies ---
function linkFile(filePath: string) {
  const code = fs.readFileSync(filePath, 'utf-8')
  const sourceFile = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true)

  const myExports = fileExports.get(filePath)
  if (!myExports) return // Should allow processing even if no exports? Well, typically we map structural units.

  // Get the "Main" node for this file if possible, or just link *from* the specific exported nodes.
  // Actually, accurate dependency graph means linking Node A (Class) -> Node B (Class).

  // We need to track scope. But simpler:
  // 1. Resolve imports to find "Symbols available in this file".
  // 2. Scan class Usage / Inheritance.

  // Map<LocalName, TargetNodeId>
  const importedSymbols = new Map<string, string>()

  // 1. Process Imports
  sourceFile.forEachChild((node) => {
    if (ts.isImportDeclaration(node)) {
      const moduleSpecifier = (node.moduleSpecifier as ts.StringLiteral).text

      // External Dependency
      if (!moduleSpecifier.startsWith('.')) {
        // Heuristic: Take first part of package 'react', '@xyflow/react'
        const parts = moduleSpecifier.split('/')
        const pkgName = moduleSpecifier.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]

        if (!['fs', 'path', 'os', 'util'].includes(pkgName)) {
          externalPackages.add(pkgName)

          // If we import { useState } from 'react', link specific usages later?
          // For now, simpler: Import = Dependency.
          // But we want to link FROM the code entity.

          if (node.importClause) {
            // Default import
            if (node.importClause.name) {
              importedSymbols.set(node.importClause.name.text, sanitizeId(`ext_${pkgName}`))
            }
            // Named imports
            if (
              node.importClause.namedBindings &&
              ts.isNamedImports(node.importClause.namedBindings)
            ) {
              node.importClause.namedBindings.elements.forEach((el) => {
                importedSymbols.set(el.name.text, sanitizeId(`ext_${pkgName}`))
              })
            }
          }
        }
        return
      }

      // Internal Dependency
      const targetPath = resolveImportPath(filePath, moduleSpecifier)
      if (!targetPath || !fileExports.has(targetPath)) return

      const targetExports = fileExports.get(targetPath)!

      if (node.importClause) {
        // import Default from './foo'
        if (node.importClause.name) {
          const localName = node.importClause.name.text
          // Try to resolve 'default' or inferred name
          // In Pass 1 we set 'default' key if it existed, or the name
          // If target has default export, map to it.
          if (targetExports.has('default')) {
            importedSymbols.set(localName, targetExports.get('default')!)
          } else if (targetExports.size === 1) {
            // Fallback: single export
            importedSymbols.set(localName, Array.from(targetExports.values())[0])
          }
        }

        // import { A, B as C } from './foo'
        if (node.importClause.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
          node.importClause.namedBindings.elements.forEach((el) => {
            const localName = el.name.text
            const exportName = (el.propertyName || el.name).text

            if (targetExports.has(exportName)) {
              importedSymbols.set(localName, targetExports.get(exportName)!)
            }
          })
        }

        // import * as Foo from './foo'
        if (
          node.importClause.namedBindings &&
          ts.isNamespaceImport(node.importClause.namedBindings)
        ) {
          const _nsName = node.importClause.namedBindings.name.text
          // This is harder. Usages will look like 'Foo.Bar'.
          // For now, map namespace to... maybe the first export? Or a file node?
          // Let's Skip strict NS tracking for MVP and just use loose matching or ignore.
        }
      }
    }
  })

  // 2. Scan Definitions for Usage
  // We want to link Class A -> Class B (via extends, implements, or properties)
  // We want to link Component A -> Component B (via JSX)

  // To do this strictly is parsing heavy.
  // Heuristic:
  // - Check 'extends' clause.
  // - Check 'implements' clause.
  // - Check Constructor params (DI).

  const visitNodeDeps = (node: ts.Node, parentId: string) => {
    // Inheritance
    if (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) {
      if (node.heritageClauses) {
        for (const clause of node.heritageClauses) {
          for (const type of clause.types) {
            if (ts.isIdentifier(type.expression)) {
              const name = type.expression.text
              if (importedSymbols.has(name)) {
                createEdge(
                  parentId,
                  importedSymbols.get(name)!,
                  clause.token === ts.SyntaxKind.ExtendsKeyword ? 'extends' : 'implements'
                )
              }
            }
          }
        }
      }
    }

    // Constructor Injection
    if (ts.isConstructorDeclaration(node)) {
      for (const param of node.parameters) {
        if (
          param.type &&
          ts.isTypeReferenceNode(param.type) &&
          ts.isIdentifier(param.type.typeName)
        ) {
          const typeName = param.type.typeName.text
          if (importedSymbols.has(typeName)) {
            createEdge(parentId, importedSymbols.get(typeName)!, 'injects')
          }
        }
      }
    }

    // JSX Usage (Components)
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      if (ts.isIdentifier(node.tagName)) {
        const tagName = node.tagName.text
        if (importedSymbols.has(tagName)) {
          createEdge(parentId, importedSymbols.get(tagName)!, 'renders')
        }
      }
    }

    // Property & Method Types (Interfaces & Classes)
    if (
      ts.isPropertySignature(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isMethodSignature(node) ||
      ts.isMethodDeclaration(node)
    ) {
      // Check Type Reference
      if (node.type && ts.isTypeReferenceNode(node.type) && ts.isIdentifier(node.type.typeName)) {
        const typeName = node.type.typeName.text
        if (importedSymbols.has(typeName)) {
          createEdge(parentId, importedSymbols.get(typeName)!, 'uses_type')
        }
      }

      // Check Method Parameters & Return Type
      if (ts.isMethodSignature(node) || ts.isMethodDeclaration(node)) {
        node.parameters.forEach((param) => {
          if (
            param.type &&
            ts.isTypeReferenceNode(param.type) &&
            ts.isIdentifier(param.type.typeName)
          ) {
            const typeName = param.type.typeName.text
            if (importedSymbols.has(typeName)) {
              createEdge(parentId, importedSymbols.get(typeName)!, 'uses_type')
            }
          }
        })
      }
    }

    // Instantiation (new Foo())
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const className = node.expression.text
      if (importedSymbols.has(className)) {
        createEdge(parentId, importedSymbols.get(className)!, 'constructs')
      }
    }

    // Function Calls (excluding hooks)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const funcName = node.expression.text
      // Exclude hooks to avoid noise, but capture other function calls (like factories, helpers)
      if (!funcName.startsWith('use') && importedSymbols.has(funcName)) {
        createEdge(parentId, importedSymbols.get(funcName)!, 'calls')
      }
    }

    ts.forEachChild(node, (n) => visitNodeDeps(n, parentId))
  }

  // Iterate exports in this file and visit their bodies
  myExports.forEach((_nodeId, _exportName) => {
    // Find the node in AST
    // We scan again? Or just scan whole file and map current scope?
    // Simpler: Scan whole file. If we are inside Node X (function/class), record dependencies for Node X.
    // Find the AST statement that corresponds to this export
    // ... This requires mapping AST nodes to our logical nodes.
    // Let's just do a naive single scan of the file top-level statements.
  })

  // Optimized Visit:
  sourceFile.forEachChild((localNode) => {
    let currentNodeId: string | null = null

    // Identify if this AST node corresponds to one of our graph nodes
    if (
      ts.isClassDeclaration(localNode) ||
      ts.isInterfaceDeclaration(localNode) ||
      ts.isFunctionDeclaration(localNode) ||
      ts.isVariableStatement(localNode)
    ) {
      // Logic to deduce name again...
      let name = ''
      if (ts.isVariableStatement(localNode)) {
        const decl = localNode.declarationList.declarations[0]
        if (ts.isIdentifier(decl.name)) name = decl.name.text
      } else if (localNode.name && ts.isIdentifier(localNode.name)) {
        name = localNode.name.text
      } else if (localNode.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) {
        // Try match default
        const base = path.basename(filePath, path.extname(filePath))
        if (base !== 'index') name = base
        else name = 'default'
      }

      if (name && myExports.has(name)) {
        currentNodeId = myExports.get(name)!
      } else if (
        myExports.has('default') &&
        localNode.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
      ) {
        currentNodeId = myExports.get('default')!
      }
    }

    if (currentNodeId) {
      visitNodeDeps(localNode, currentNodeId)
    }
  })
}

function createEdge(
  source: string,
  target: string,
  type:
    | 'extends'
    | 'implements'
    | 'injects'
    | 'renders'
    | 'uses_hook'
    | 'imports'
    | 'constructs'
    | 'calls'
    | 'uses_type'
) {
  if (source === target) return
  const id = sanitizeId(`${source}_${type}_${target}`)
  if (edges.some((e) => e.id === id)) return

  let color = '#b0bec5' // default grey
  const animated = false
  const label = type

  switch (type) {
    case 'extends':
      color = '#1565c0'
      break // Blue
    case 'implements':
      color = '#2e7d32'
      break // Green
    case 'injects':
      color = '#f9a825'
      break // Yellow
    case 'renders':
      color = '#00838f'
      break // Teal
    case 'uses_hook':
      color = '#ef6c00'
      break // Orange (kept in case we re-enable)
    case 'constructs':
      color = '#d84315'
      break // Deep Orange/Red
    case 'calls':
      color = '#757575'
      break // Grey
    case 'uses_type':
      color = '#bdbdbd'
      break // Light Grey
  }

  const dashed = type === 'uses_type'

  edges.push({
    id,
    source,
    target,
    label,
    style: {
      arrowDirection: 'to-target',
      color,
      animated,
      dashed,
      type: 'default',
    },
  })
}

// --- Main Execution ---

function recursiveScan(dir: string) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.includes(entry.name)) {
        recursiveScan(fullPath)
      }
    } else if (entry.isFile()) {
      if (EXCLUDED_FILES.some((ex) => entry.name.endsWith(ex))) continue
      if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        scanFile(fullPath)
      }
    }
  }
}

function recursiveLink(dir: string) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.includes(entry.name)) {
        recursiveLink(fullPath)
      }
    } else if (entry.isFile()) {
      if (EXCLUDED_FILES.some((ex) => entry.name.endsWith(ex))) continue
      if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        linkFile(fullPath)
      }
    }
  }
}

console.log('🏗️  Starting Architecture Analysis...')

// 1. Scan
recursiveScan(SRC_DIR)
console.log(`✅ Identified ${nodes.length} internal symbols.`)

// 2. Add External Nodes
// We do this lazily in Link pass usually, but here we collect them.
// Let's verify what externals were actually used after linking.
recursiveLink(SRC_DIR)

externalPackages.forEach((pkg) => {
  const nodeId = sanitizeId(`ext_${pkg}`)
  if (!nodeMap.has(nodeId)) {
    const extNode: GraphNode = {
      id: nodeId,
      type: 'external',
      label: pkg,
      position: { x: 0, y: 0 },
      data: {
        description: `External Package: ${pkg}`,
      },
    }
    nodes.push(extNode)
  }
})

console.log(`🔗 Generated ${edges.length} raw edges.`)

// 3. Export
const graphDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'Typograph Architecture',
  theme: 'pastel',
  snapshot: {
    nodes,
    edges,
  },
  configuration: {
    nodeTypes: Object.entries(NODE_STYLES).map(([type, style]) => ({
      type,
      label: style.label,
      icon: style.icon,
      style: {
        bgColor: style.bgColor,
        textColor: style.txtColor,
        shape: type === 'external' ? 'pill' : 'card',
      },
    })),
    layout: {
      algorithm: 'layered',
      direction: 'DOWN',
      nodeSpacing: 80,
      layerSpacing: 150,
    },
  },
}

fs.writeFileSync(OUTPUT_FILE, JSON.stringify(graphDoc, null, 2))
console.log(`🚀 Architecture graph saved to: ${OUTPUT_FILE}`)
