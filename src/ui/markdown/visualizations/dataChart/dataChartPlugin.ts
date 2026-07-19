import { parseDataChart } from '../../../../modules/dataChart/application/parseDataChart'
import { defineMarkdownVisualizationPlugin } from '../contract'

export const dataChartPlugin = defineMarkdownVisualizationPlugin({
  id: 'typograph.data-chart',
  label: 'Data chart',
  languages: ['typograph-chart'],
  decode: ({ source }) => parseDataChart({ source }),
  loadRenderer: () => import('./DataChartVisualization'),
})
