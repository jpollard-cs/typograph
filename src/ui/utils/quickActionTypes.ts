export interface QuickActionNodeType {
  type: string
  label: string
  icon?: string
}

export const MAX_QUICK_ACTION_TYPES = 4

export function sanitizeQuickActionTypeIds(
  typeIds: string[] | undefined,
  nodeTypes: QuickActionNodeType[],
  maxCount: number = MAX_QUICK_ACTION_TYPES
): string[] {
  if (!Array.isArray(typeIds) || typeIds.length === 0) return []

  const validTypeIds = new Set(nodeTypes.map((typeDef) => typeDef.type))
  const unique: string[] = []

  for (const typeId of typeIds) {
    if (!validTypeIds.has(typeId) || unique.includes(typeId)) continue
    unique.push(typeId)
    if (unique.length >= maxCount) break
  }

  return unique
}

export function getQuickActionTypes(
  nodeTypes: QuickActionNodeType[],
  quickActionTypeIds?: string[],
  maxCount: number = MAX_QUICK_ACTION_TYPES
): QuickActionNodeType[] {
  const configuredTypeIds = sanitizeQuickActionTypeIds(quickActionTypeIds, nodeTypes, maxCount)

  if (configuredTypeIds.length === 0) {
    return nodeTypes.slice(0, maxCount)
  }

  const typeById = new Map(nodeTypes.map((typeDef) => [typeDef.type, typeDef]))
  return configuredTypeIds.map((typeId) => typeById.get(typeId)!).filter(Boolean)
}
