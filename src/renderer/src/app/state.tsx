import type { DesktopAPI } from '../../../shared/contracts/desktop'
import { createContext, useContext, useEffect, useState } from 'react'
import type { Job, Request, Task, Workspace } from '../../../shared/contracts/tasks'
import type { Route } from './library'

declare global {
  interface Window {
    superBio: DesktopAPI
  }
}
export const service = window.superBio
export const modifier = service.isMac ? '⌘' : 'Ctrl'
export const platformName = service.isMac ? 'macOS · Apple Silicon' : 'Windows x64'
export const commandKey = (event: KeyboardEvent) => event.ctrlKey || (service.isMac && event.metaKey)
export interface AppState extends Workspace {
  chatOpen: boolean
  toggleChat: (target?: boolean) => void
  route: Route
  go: (route: Route, replace?: boolean) => void
  selectJob: (job: Job) => void
  launch: (request: Request) => Promise<void>
  drafts: Partial<Record<Task, Request>>
  saveDraft: (request: Request) => void
  notice: (message: string, job?: Job) => void
  confirm: (title: string, body: string, accept: string, action: () => void) => void
}
export const AppContext = createContext<AppState | null>(null)
export function useApp() {
  return useContext(AppContext)!
}
export function useClock(active: boolean, ms = 150) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => set(Date.now()), ms)
    return () => clearInterval(id)
  }, [active, ms])
  return now
}
export function useEscape(onClose: () => void) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [onClose])
}
