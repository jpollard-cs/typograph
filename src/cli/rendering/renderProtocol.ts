import {
  MERMAID_PNG_SCALE_MAX,
  MERMAID_PNG_SCALE_MIN,
  MERMAID_PNG_THEMES,
} from './domain/mermaidPng'

import type { MermaidPngBackground, TMermaidTheme } from './domain/mermaidPng'
import type { MermaidErrorCode, MermaidErrorDiagnostic } from '../../core/mermaid/errorDiagnostics'

export interface MermaidRenderJob {
  readonly background: MermaidPngBackground
  readonly scale: number
  readonly source: string
  readonly theme: TMermaidTheme
}

export type MermaidBrowserRenderFailure =
  | {
      readonly code: 'mermaid-invalid'
      readonly diagnostic: MermaidErrorDiagnostic
      readonly message: string
    }
  | {
      readonly code: 'elk-layout-unavailable' | 'image-too-large' | 'rasterization-failed'
      readonly message: string
    }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isTheme(value: unknown): value is TMermaidTheme {
  return typeof value === 'string' && (MERMAID_PNG_THEMES as readonly string[]).includes(value)
}

function isBackground(value: unknown): value is MermaidPngBackground {
  return value === 'transparent' || (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength
}

function isOptionalBoundedString(value: unknown, maxLength: number): value is string | undefined {
  return value === undefined || isBoundedString(value, maxLength)
}

function isOptionalPositiveInteger(value: unknown): value is number | undefined {
  return (
    value === undefined || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
  )
}

export function parseMermaidRenderJob(value: unknown): MermaidRenderJob | null {
  if (!isRecord(value)) return null
  if (!isBackground(value.background) || !isTheme(value.theme)) return null
  if (
    !Number.isSafeInteger(value.scale) ||
    (value.scale as number) < MERMAID_PNG_SCALE_MIN ||
    (value.scale as number) > MERMAID_PNG_SCALE_MAX
  ) {
    return null
  }
  if (typeof value.source !== 'string' || !value.source.trim() || value.source.length > 2_000_000) {
    return null
  }
  return {
    background: value.background,
    scale: value.scale as number,
    source: value.source,
    theme: value.theme,
  }
}

const MERMAID_ERROR_CODES: readonly MermaidErrorCode[] = [
  'unknown-diagram-type',
  'parse-unexpected-token',
  'parse-lexical',
  'parse-unterminated-string',
  'parse-generic',
  'render-generic',
  'unknown',
]

function parseMermaidDiagnostic(value: unknown): MermaidErrorDiagnostic | null {
  if (!isRecord(value) || !MERMAID_ERROR_CODES.includes(value.code as MermaidErrorCode)) return null
  if (
    !isBoundedString(value.title, 512) ||
    !isBoundedString(value.message, 16_384) ||
    !isBoundedString(value.rawMessage, 32_768) ||
    !isOptionalBoundedString(value.hint, 8_192) ||
    !isOptionalBoundedString(value.actualToken, 512) ||
    !isOptionalBoundedString(value.sourceExcerpt, 16_384) ||
    !isOptionalPositiveInteger(value.line) ||
    !isOptionalPositiveInteger(value.column)
  ) {
    return null
  }

  if (
    value.expectedTokens !== undefined &&
    (!Array.isArray(value.expectedTokens) ||
      value.expectedTokens.length > 64 ||
      !value.expectedTokens.every((token) => isBoundedString(token, 512)))
  ) {
    return null
  }

  if (!isRecord(value.i18n) || !isRecord(value.i18n.params)) return null
  if (
    !isBoundedString(value.i18n.locale, 32) ||
    !isBoundedString(value.i18n.titleKey, 256) ||
    !isBoundedString(value.i18n.messageKey, 256) ||
    !isOptionalBoundedString(value.i18n.hintKey, 256)
  ) {
    return null
  }

  const parameterEntries = Object.entries(value.i18n.params)
  if (
    parameterEntries.length > 32 ||
    parameterEntries.some(
      ([key, parameter]) =>
        !isBoundedString(key, 128) ||
        !(
          (typeof parameter === 'string' && parameter.length <= 8_192) ||
          (typeof parameter === 'number' && Number.isFinite(parameter))
        )
    )
  ) {
    return null
  }

  return {
    actualToken: value.actualToken,
    code: value.code as MermaidErrorCode,
    column: value.column,
    expectedTokens: value.expectedTokens,
    hint: value.hint,
    i18n: {
      hintKey: value.i18n.hintKey,
      locale: value.i18n.locale,
      messageKey: value.i18n.messageKey,
      params: Object.fromEntries(parameterEntries) as Record<string, string | number>,
      titleKey: value.i18n.titleKey,
    },
    line: value.line,
    message: value.message,
    rawMessage: value.rawMessage,
    sourceExcerpt: value.sourceExcerpt,
    title: value.title,
  }
}

export function parseMermaidBrowserRenderFailure(
  value: unknown
): MermaidBrowserRenderFailure | null {
  if (!isRecord(value) || !isBoundedString(value.message, 32_768)) {
    return null
  }
  if (value.code === 'mermaid-invalid') {
    const diagnostic = parseMermaidDiagnostic(value.diagnostic)
    return diagnostic ? { code: value.code, diagnostic, message: value.message } : null
  }
  if (
    value.code === 'elk-layout-unavailable' ||
    value.code === 'image-too-large' ||
    value.code === 'rasterization-failed'
  ) {
    return { code: value.code, message: value.message }
  }
  return null
}
