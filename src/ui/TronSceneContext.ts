import { createContext, useContext } from 'react'

export interface ScanlinePosition {
  z: number
  screenY: number
}

type Listener = (pos: ScanlinePosition) => void

export class ScanlineStore {
  private listeners: Set<Listener> = new Set()
  private current: ScanlinePosition = { z: 0, screenY: 0 }

  get() {
    return this.current
  }

  set(pos: ScanlinePosition) {
    this.current = pos
    this.listeners.forEach((l) => l(pos))
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}

export const ScanlineContext = createContext<ScanlineStore | null>(null)

export function useScanlineStore(): ScanlineStore | null {
  return useContext(ScanlineContext)
}
