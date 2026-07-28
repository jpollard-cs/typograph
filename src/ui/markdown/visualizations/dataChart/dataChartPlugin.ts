import { parseDataChart } from '../../../../modules/dataChart/application/parseDataChart'
import { defineMarkdownVisualizationPlugin } from '../contract'
import { dataChartExportImage } from './dataChartExportImage'

export const dataChartPlugin = defineMarkdownVisualizationPlugin({
  id: 'typograph.data-chart',
  label: 'Data chart',
  languages: ['typograph-chart'],
  decode: ({ source }) => parseDataChart({ source }),
  loadRenderer: () => import('./DataChartVisualization'),
  exportImage: dataChartExportImage,
})
