export type MermaidErrorCode =
  | 'unknown-diagram-type'
  | 'parse-unexpected-token'
  | 'parse-lexical'
  | 'parse-unterminated-string'
  | 'parse-generic'
  | 'render-generic'
  | 'unknown'

type MermaidErrorTemplate = {
  title: string
  message: string
  hint?: string
  titleKey: string
  messageKey: string
  hintKey?: string
}

type MermaidErrorLocalePack = Record<MermaidErrorCode, MermaidErrorTemplate>

const MERMAID_ERROR_TEMPLATES: Record<string, MermaidErrorLocalePack> = {
  en: {
    'unknown-diagram-type': {
      title: 'Unknown Mermaid diagram type',
      message:
        'Mermaid could not detect a valid diagram type. Start the block with `flowchart`, `graph`, `sequenceDiagram`, or another supported keyword.',
      hint: 'Example: `flowchart LR` on the first line.',
      titleKey: 'mermaid.errors.unknownDiagramType.title',
      messageKey: 'mermaid.errors.unknownDiagramType.message',
      hintKey: 'mermaid.errors.unknownDiagramType.hint',
    },
    'parse-unexpected-token': {
      title: 'Unexpected Mermaid token',
      message:
        'Mermaid found syntax it could not parse in this block. Check the reported line and token details.',
      hint: 'Look for a missing arrow, bracket, or keyword near the highlighted line.',
      titleKey: 'mermaid.errors.unexpectedToken.title',
      messageKey: 'mermaid.errors.unexpectedToken.message',
      hintKey: 'mermaid.errors.unexpectedToken.hint',
    },
    'parse-lexical': {
      title: 'Mermaid lexical error',
      message:
        'Mermaid encountered an invalid character sequence. This often means malformed punctuation or unsupported symbols.',
      hint: 'Check quotes, brackets, and special characters near the highlighted line.',
      titleKey: 'mermaid.errors.lexical.title',
      messageKey: 'mermaid.errors.lexical.message',
      hintKey: 'mermaid.errors.lexical.hint',
    },
    'parse-unterminated-string': {
      title: 'Unterminated Mermaid string',
      message: 'A quoted string appears to be missing its closing quote.',
      hint: 'Ensure every opening quote has a matching closing quote.',
      titleKey: 'mermaid.errors.unterminatedString.title',
      messageKey: 'mermaid.errors.unterminatedString.message',
      hintKey: 'mermaid.errors.unterminatedString.hint',
    },
    'parse-generic': {
      title: 'Mermaid syntax error',
      message: 'This Mermaid block has invalid syntax and could not be rendered.',
      hint: 'Use Mermaid docs as reference and correct the statement near the highlighted line.',
      titleKey: 'mermaid.errors.parseGeneric.title',
      messageKey: 'mermaid.errors.parseGeneric.message',
      hintKey: 'mermaid.errors.parseGeneric.hint',
    },
    'render-generic': {
      title: 'Mermaid render error',
      message:
        'The diagram could not be rendered even though parsing completed. The chart may use an unsupported feature for this context.',
      hint: 'Simplify the diagram and reintroduce statements incrementally.',
      titleKey: 'mermaid.errors.renderGeneric.title',
      messageKey: 'mermaid.errors.renderGeneric.message',
      hintKey: 'mermaid.errors.renderGeneric.hint',
    },
    unknown: {
      title: 'Mermaid error',
      message: 'Mermaid failed to parse or render this block.',
      hint: 'Review the highlighted area and parser details.',
      titleKey: 'mermaid.errors.unknown.title',
      messageKey: 'mermaid.errors.unknown.message',
      hintKey: 'mermaid.errors.unknown.hint',
    },
  },
}

const TOKEN_LABELS: Record<string, string> = {
  EOF: 'end of diagram',
  NEWLINE: 'new line',
  SPACE: 'space',
  COMMA: 'comma (,)',
  COLON: 'colon (:)',
  SEMI: 'semicolon (;)',
  LPAREN: 'opening parenthesis (()',
  RPAREN: 'closing parenthesis ())',
  LBRACKET: 'opening bracket ([)',
  RBRACKET: 'closing bracket (])',
  LCURLY: 'opening brace ({)',
  RCURLY: 'closing brace (})',
  ARROW: 'arrow (-->, --- or ==> depending on diagram type)',
  STRING: 'quoted string',
  ALPHA: 'text identifier',
  SQE: 'closing bracket (])',
  DOUBLECIRCLEEND: 'double-circle close ()))',
  PE: 'closing parenthesis ())',
  STADIUMEND: 'stadium-shape close (])',
  SUBROUTINEEND: 'subroutine close (]])',
  PIPE: 'pipe (|)',
  CYLINDEREND: 'cylinder close (])',
  DIAMOND_STOP: 'closing brace (})',
  TAGEND: 'closing angle bracket (>)',
  TAGSTART: 'opening angle bracket (<)',
  UNICODE_TEXT: 'text',
  TEXT: 'text',
}

export interface MermaidErrorDiagnostic {
  code: MermaidErrorCode
  title: string
  message: string
  hint?: string
  rawMessage: string
  line?: number
  column?: number
  expectedTokens?: string[]
  actualToken?: string
  sourceExcerpt?: string
  i18n: {
    locale: string
    titleKey: string
    messageKey: string
    hintKey?: string
    params: Record<string, string | number>
  }
}

function getLocaleTemplates(locale: string): MermaidErrorLocalePack {
  return MERMAID_ERROR_TEMPLATES[locale] ?? MERMAID_ERROR_TEMPLATES.en
}

function coerceErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

function extractLineAndColumn(raw: string): { line?: number; column?: number } {
  const lineColumnPatterns = [
    /line\s+(\d+)\s*[,:-]?\s*column\s+(\d+)/i,
    /line\s+(\d+)\s*[,:-]?\s*col(?:umn)?\s+(\d+)/i,
    /at\s+line\s+(\d+)\s*[,:-]?\s*column\s+(\d+)/i,
    /line\s+(\d+)/i,
    /at\s+line\s+(\d+)/i,
  ]

  for (const pattern of lineColumnPatterns) {
    const match = raw.match(pattern)
    if (!match) continue
    const line = Number.parseInt(match[1], 10)
    const column = match[2] ? Number.parseInt(match[2], 10) : undefined
    return {
      line: Number.isFinite(line) ? line : undefined,
      column: Number.isFinite(column) ? column : undefined,
    }
  }

  return {}
}

function normalizeToken(token: string): string {
  return token.trim().replace(/^[`'"]+|[`'"]+$/g, '')
}

function prettifyToken(token: string): string {
  const normalized = normalizeToken(token)
  if (!normalized) return token
  return TOKEN_LABELS[normalized] ?? normalized
}

function extractExpectedAndActualTokens(raw: string): {
  expectedTokens?: string[]
  actualToken?: string
} {
  const expectingMatch = raw.match(/Expecting\s+(.+?)(?:,?\s+got|$)/i)
  const gotMatch = raw.match(/got\s+['"]?([^'"\n]+)['"]?/i)

  const expectedTokens = expectingMatch
    ? expectingMatch[1]
        .split(',')
        .map((token) => prettifyToken(token))
        .filter(Boolean)
    : undefined

  const actualToken = gotMatch ? prettifyToken(gotMatch[1]) : undefined
  return { expectedTokens, actualToken }
}

function buildSourceExcerpt(source: string, line?: number): string | undefined {
  if (!line || !Number.isFinite(line)) return undefined
  const lines = source.split('\n')
  if (lines.length === 0) return undefined
  const clampedLine = Math.max(1, Math.min(lines.length, line))
  const from = Math.max(1, clampedLine - 1)
  const to = Math.min(lines.length, clampedLine + 1)

  const width = String(to).length
  const snippet: string[] = []
  for (let i = from; i <= to; i += 1) {
    const marker = i === clampedLine ? '>' : ' '
    const lineNo = String(i).padStart(width, ' ')
    snippet.push(`${marker} ${lineNo} | ${lines[i - 1]}`)
  }
  return snippet.join('\n')
}

function inferErrorCode(raw: string): MermaidErrorCode {
  const lower = raw.toLowerCase()
  if (lower.includes('no diagram type detected')) return 'unknown-diagram-type'
  if (lower.includes('unterminated string')) return 'parse-unterminated-string'
  if (lower.includes('lexical error')) return 'parse-lexical'
  if (lower.includes('parse error')) return 'parse-unexpected-token'
  if (lower.includes('render')) return 'render-generic'
  if (lower.includes('syntax')) return 'parse-generic'
  return 'unknown'
}

function enrichMessage(
  template: MermaidErrorTemplate,
  code: MermaidErrorCode,
  expectedTokens?: string[],
  actualToken?: string
): string {
  if (code !== 'parse-unexpected-token') return template.message
  if (expectedTokens && expectedTokens.length > 4) return template.message

  const details: string[] = []
  if (expectedTokens && expectedTokens.length > 0) {
    details.push(`Expected: ${expectedTokens.join(', ')}.`)
  }
  if (actualToken) {
    details.push(`Found: ${actualToken}.`)
  }
  if (details.length === 0) return template.message
  return `${template.message} ${details.join(' ')}`
}

export function buildMermaidErrorDiagnostic(
  error: unknown,
  source: string,
  locale = 'en'
): MermaidErrorDiagnostic {
  const rawMessage = coerceErrorMessage(error)
  const code = inferErrorCode(rawMessage)
  const templates = getLocaleTemplates(locale)
  const template = templates[code] ?? templates.unknown
  const { line, column } = extractLineAndColumn(rawMessage)
  const { expectedTokens, actualToken } = extractExpectedAndActualTokens(rawMessage)
  const sourceExcerpt = buildSourceExcerpt(source, line)
  const message = enrichMessage(template, code, expectedTokens, actualToken)

  const params: Record<string, string | number> = {}
  if (line !== undefined) params.line = line
  if (column !== undefined) params.column = column
  if (actualToken) params.actualToken = actualToken
  if (expectedTokens && expectedTokens.length > 0) {
    params.expectedTokens = expectedTokens.join(', ')
  }

  return {
    code,
    title: template.title,
    message,
    hint: template.hint,
    rawMessage,
    line,
    column,
    expectedTokens,
    actualToken,
    sourceExcerpt,
    i18n: {
      locale,
      titleKey: template.titleKey,
      messageKey: template.messageKey,
      hintKey: template.hintKey,
      params,
    },
  }
}
