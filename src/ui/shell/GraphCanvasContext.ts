import { createContext, useContext } from 'react'

export const GraphSelectionCountContext = createContext<number | null>(null)

export function useGraphSelectionCount(): number | null {
  return useContext(GraphSelectionCountContext)
}
