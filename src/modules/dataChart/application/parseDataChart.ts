import { z } from 'zod'

import { failure, success, type UseCaseResult } from '../../../shared/application/result'
import {
  DATA_CHART_LIMITS,
  DATA_CHART_SCHEMA_VERSION,
  type DataChart,
  type DataChartParseFailure,
} from '../domain/dataChart'

const chartText = z.string().trim().min(1).max(160)
const chartDescription = z.string().trim().min(1).max(600)
const seriesId = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)

const dataChartSchema: z.ZodType<DataChart> = z.strictObject({
  version: z.literal(DATA_CHART_SCHEMA_VERSION),
  type: z.enum(['bar', 'line']),
  title: chartText,
  description: chartDescription,
  axes: z.strictObject({
    x: z.strictObject({ label: chartText }),
    y: z.strictObject({ label: chartText }),
  }),
  labels: z.array(chartText).min(1).max(DATA_CHART_LIMITS.labels),
  series: z
    .array(
      z.strictObject({
        id: seriesId,
        label: chartText,
        values: z.array(z.number().finite()).min(1).max(DATA_CHART_LIMITS.linePoints),
      })
    )
    .min(1)
    .max(DATA_CHART_LIMITS.series),
})

function locateJsonFailure({
  source,
  error,
}: {
  source: string
  error: SyntaxError
}): Pick<DataChartParseFailure & { code: 'invalid-json' }, 'line' | 'column'> {
  const positionMatch = /position\s+(\d+)/i.exec(error.message)
  if (!positionMatch) return {}

  const position = Number(positionMatch[1])
  if (!Number.isInteger(position) || position < 0) return {}

  const beforeFailure = source.slice(0, position)
  const lines = beforeFailure.split('\n')
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 }
}

function schemaPath(path: readonly PropertyKey[]): string | undefined {
  if (path.length === 0) return undefined
  return path
    .map((part) => (typeof part === 'number' ? `[${part}]` : String(part)))
    .join('.')
    .replace(/\.\[/g, '[')
}

export function parseDataChart({
  source,
}: {
  source: string
}): UseCaseResult<DataChart, DataChartParseFailure> {
  if (source.length > DATA_CHART_LIMITS.sourceCharacters) {
    return failure({
      code: 'source-too-large',
      actual: source.length,
      maximum: DATA_CHART_LIMITS.sourceCharacters,
      message: `The chart block contains ${source.length.toLocaleString()} characters; the limit is ${DATA_CHART_LIMITS.sourceCharacters.toLocaleString()}.`,
      hint: 'Remove unused fields or split the data into smaller charts.',
    })
  }

  let input: unknown
  try {
    input = JSON.parse(source) as unknown
  } catch (error) {
    const syntaxError = error instanceof SyntaxError ? error : new SyntaxError(String(error))
    return failure({
      code: 'invalid-json',
      ...locateJsonFailure({ source, error: syntaxError }),
      message: syntaxError.message,
      hint: 'Check commas, quotes, and closing brackets in this typograph-chart block.',
    })
  }

  const parsed = dataChartSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return failure({
      code: 'invalid-schema',
      path: schemaPath(issue?.path ?? []),
      message: issue?.message ?? 'The chart does not match the Typograph data-chart schema.',
      hint: `Use schema version ${DATA_CHART_SCHEMA_VERSION} with explicit title, description, axes, labels, and series fields.`,
    })
  }

  const seenSeriesIds = new Set<string>()
  for (const series of parsed.data.series) {
    if (seenSeriesIds.has(series.id)) {
      return failure({
        code: 'duplicate-series-id',
        seriesId: series.id,
        message: `Series ID "${series.id}" appears more than once.`,
        hint: 'Give every series a stable, unique ID.',
      })
    }
    seenSeriesIds.add(series.id)

    if (series.values.length !== parsed.data.labels.length) {
      return failure({
        code: 'series-length-mismatch',
        seriesId: series.id,
        actual: series.values.length,
        expected: parsed.data.labels.length,
        message: `Series "${series.id}" has ${series.values.length} values for ${parsed.data.labels.length} labels.`,
        hint: 'Provide one numeric value for every label in each series.',
      })
    }
  }

  const pointCount = parsed.data.labels.length * parsed.data.series.length
  const pointLimit =
    parsed.data.type === 'bar' ? DATA_CHART_LIMITS.barPoints : DATA_CHART_LIMITS.linePoints
  if (pointCount > pointLimit) {
    return failure({
      code: 'dataset-limit-exceeded',
      chartType: parsed.data.type,
      actual: pointCount,
      maximum: pointLimit,
      message: `This ${parsed.data.type} chart contains ${pointCount} points; the limit is ${pointLimit}.`,
      hint: 'Reduce the labels or series, or split the data into focused charts.',
    })
  }

  return success(parsed.data)
}
