import { dataChartPlugin } from './dataChart/dataChartPlugin'
import { createMarkdownVisualizationRegistry } from './registry'

const created = createMarkdownVisualizationRegistry({ plugins: [dataChartPlugin] })

if (!created.ok) {
  throw new Error(`Invalid built-in Markdown visualization registry: ${created.error.message}`)
}

export const markdownVisualizationRegistry = created.value
