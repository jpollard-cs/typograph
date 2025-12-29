#!/usr/bin/env node
import { Command } from 'commander'
import { loadConfig } from '../core/config'
import { GraphDoc } from '../core/graphSchema'
import { pluginRegistry } from '../core/plugins'
import * as fs from 'fs/promises'
import * as path from 'path'

const program = new Command()

program
    .name('typograph')
    .description('CLI for Typograph architectural diagrams')
    .version('0.1.0')

program.command('init')
    .description('Initialize a new typograph.json config')
    .action(async () => {
        const target = path.join(process.cwd(), 'typograph.json')
        try {
            await fs.access(target)
            console.log('typograph.json already exists')
        } catch {
            const defaultConfig = {
                nodeTypes: [
                    { type: 'service', label: 'Service', style: { bgColor: '#e3f2fd', textColor: '#0d47a1' } },
                    { type: 'db', label: 'Database', style: { bgColor: '#fbe9e7', textColor: '#bf360c' } }
                ]
            }
            await fs.writeFile(target, JSON.stringify(defaultConfig, null, 2))
            console.log('Created typograph.json')
        }
    })

program.command('new <filename>')
    .description('Create a new diagram file')
    .action(async (filename) => {
        const target = path.resolve(process.cwd(), filename)
        if (!target.endsWith('.json')) {
            console.error('Filename must end with .json')
            return
        }
        try {
            await fs.access(target)
            console.error('File already exists')
        } catch {
            const doc = {
                kind: 'orchestrator.graph',
                version: '1.0.0',
                title: 'New Diagram',
                theme: 'neutral',
                snapshot: { nodes: [], edges: [] },
                events: []
            }
            await fs.writeFile(target, JSON.stringify(doc, null, 2))
            console.log(`Created ${filename}`)
        }
    })

program.command('export <filename>')
    .description('Export a diagram to various formats')
    .option('-o, --output <output>', 'Output filename')
    .option('-f, --format <format>', 'Export format (json, html, snapshot)', 'html')
    .action(async (filename, options) => {
        try {
            const content = await fs.readFile(filename, 'utf-8')
            const doc = JSON.parse(content)
            // Validate basic structure
            if (doc.kind !== 'orchestrator.graph') {
                console.error('Invalid diagram file')
                return
            }

            const config = await loadConfig()
            
            // Get the export plugin for the specified format
            const exportPlugin = pluginRegistry.getExportPlugin(options.format)
            if (!exportPlugin) {
                console.error(`Export format '${options.format}' not supported`)
                console.log('Available formats:', pluginRegistry.getAllExportPlugins().map(p => p.format).join(', '))
                process.exit(1)
            }

            const output = options.output || filename.replace('.json', exportPlugin.extension)
            const exported = await exportPlugin.export(doc, config)
            
            await fs.writeFile(output, exported)
            console.log(`Exported to ${output}`)
        } catch (e) {
            console.error('Export failed:', e)
        }
    })

program.parse()
