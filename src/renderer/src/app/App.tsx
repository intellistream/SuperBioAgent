import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Info, LoaderCircle, X } from 'lucide-react'
import { type Job, type Request, type Task, type Workspace } from '../../../shared/contracts/tasks'
import { AppContext, commandKey, service, type AppState } from './state'
import { Sidebar, Toolbar, SearchPanel } from './Shell'
import { Dialog, IconButton } from '../shared/ui/elements'
import { info, type Route } from './library'
import { Home } from '../features/home/Home'
import { History } from '../features/history/History'
import { Catalog } from '../features/models/Catalog'
import { Settings } from '../features/settings/Preferences'
import { Guide } from '../features/help/Guide'
import { About } from '../features/about/About'
import { ModelProvider } from '../features/models/ModelFiles'
import { AssistantProvider, Assistant } from '../features/chat/Assistant'
import { TaskPage } from '../features/workspace/TaskPage'

function Screen({ route }: { route: Route }): ReactNode {
  switch (route.page) {
    case 'home':
      return <Home />
    case 'task':
      return <TaskPage route={route} />
    case 'history':
      return <History />
    case 'catalog':
      return <Catalog initial={route.query} />
    case 'settings':
      return <Settings />
    case 'about':
      return <About />
    case 'guide':
      return <Guide />
  }
}
type Confirmation = { title: string; body: string; accept: string; action: () => void }
export function App() {
  const [workspace, setWorkspace] = useState<Workspace>()
  const [osDark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => setDark(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const [stack, setStack] = useState<{ pages: Route[]; i: number }>({ pages: [{ page: 'home' }], i: 0 })
  const [chatOpen, setChatOpen] = useState(() => localStorage.getItem('assistant:open') === 'true')
  const toggleChat = useCallback((target?: boolean) => {
    setChatOpen((current) => target ?? !current)
  }, [])
  useEffect(() => {
    localStorage.setItem('assistant:open', String(chatOpen))
  }, [chatOpen])
  const [showSearch, search] = useState(false)
  const [toast, showToast] = useState<{ message: string; job?: Job }>()
  const [confirmation, ask] = useState<Confirmation>()
  const [error, report] = useState('')
  const main = useRef<HTMLElement>(null)
  const drafts = useRef<Partial<Record<Task, Request>>>({})
  const lastJobs = useRef<Job[]>([])
  const route = stack.pages[stack.i]
  const routeRef = useRef(route)
  routeRef.current = route
  const busy = useRef(false)
  const go = useCallback((r: Route, replace = false) => {
    setStack(({ pages, i }) => {
      if (JSON.stringify(r) === JSON.stringify(pages[i])) return { pages, i }
      const next = [...pages.slice(0, i + (replace ? 0 : 1)), r].slice(-60)
      return { pages: next, i: next.length - 1 }
    })
  }, [])
  const traverse = useCallback(
    (d: number) => setStack((s) => ({ ...s, i: Math.min(s.pages.length - 1, Math.max(0, s.i + d)) })),
    [],
  )
  const selectJob = useCallback(
    (job: Job) => go({ page: 'task', kind: job.request.kind, id: job.id }),
    [go],
  )
  const notice = useCallback((message: string, job?: Job) => showToast({ message, job }), [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => showToast(undefined), 4600)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    let stopped = false
    const offProgress = service.onProgress(({ id, progress, step }) => {
      if (stopped) return
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              jobs: prev.jobs.map((j) =>
                j.id === id && j.status === 'running' ? { ...j, progress, step } : j,
              ),
            }
          : prev,
      )
    })
    const listen = service.subscribe((data) => {
      for (const j of data.jobs) {
        if (j.status !== 'done' && j.status !== 'failed') continue
        const prev = lastJobs.current.find((p) => p.id === j.id)
        const current = routeRef.current
        if (prev && prev.status !== j.status && !(current.page === 'task' && current.id === j.id))
          notice(info[j.request.kind].name + (j.status === 'done' ? '已完成' : '未完成'), j)
      }
      lastJobs.current = data.jobs
      setWorkspace(data)
    })
    service
      .read()
      .then((data) => {
        if (!stopped) {
          lastJobs.current = data.jobs
          setWorkspace(data)
        }
      })
      .catch(() => report('未能打开工作区，请重新启动应用。'))
    return () => {
      stopped = true
      listen()
      offProgress()
    }
  }, [notice])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if (event.repeat || document.querySelector('dialog[open]')) return
      if (commandKey(event) && event.key.toLowerCase() === 'j') {
        event.preventDefault()
        toggleChat()
        return
      }
      if (commandKey(event) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        search(true)
      }
      if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        // Option + arrow moves or selects words in macOS editors.
        const target = event.target
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))
        )
          return
        event.preventDefault()
        traverse(event.key === 'ArrowLeft' ? -1 : 1)
        return
      }
      if (commandKey(event) && event.key === '\\' && workspace)
        void service.configure({ collapsed: !workspace.settings.collapsed })
    }
    const rejected = (event: PromiseRejectionEvent) => {
      event.preventDefault()
      notice('操作未完成，请检查本地权限或重试。')
      console.error(event.reason)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('unhandledrejection', rejected)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('unhandledrejection', rejected)
    }
  }, [traverse, workspace?.settings.collapsed, notice, toggleChat])
  useEffect(() => {
    main.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [route])
  const launch = useCallback(
    async (request: Request) => {
      if (busy.current) return
      busy.current = true
      try {
        const id = await service.submit(request)
        go({ page: 'task', kind: request.kind, id })
      } catch (e) {
        notice(
          String(e).includes('模型文件不可用')
            ? '模型文件已变更或移除，请重新选择。'
            : String(e).includes('队列已满')
              ? '任务队列已满，请稍后再试'
              : '无法提交任务，请检查输入后重试。',
        )
      } finally {
        busy.current = false
      }
    },
    [go, notice],
  )
  if (!workspace) return <div className="loading">{error || <LoaderCircle className="spin" />}</div>
  const { settings, diskWarning } = workspace
  const context: AppState = {
    ...workspace,
    chatOpen,
    toggleChat,
    route,
    go,
    launch,
    selectJob,
    notice,
    drafts: drafts.current,
    saveDraft: (request) => {
      drafts.current[request.kind] = request
    },
    confirm: (title, body, accept, action) => ask({ title, body, accept, action }),
  }
  return (
    <AppContext.Provider value={context}>
      <ModelProvider>
        <AssistantProvider>
          <div
            className={
              'app' + (settings.collapsed ? ' collapsed' : '') + (settings.reduceMotion ? ' reduced' : '')
            }
            data-theme={settings.theme === 'system' ? (osDark ? 'dark' : 'light') : settings.theme}
          >
            <Sidebar />
            <div className="shell">
              <Toolbar
                openSearch={() => search(true)}
                back={stack.i > 0 ? () => traverse(-1) : undefined}
                forward={stack.i < stack.pages.length - 1 ? () => traverse(1) : undefined}
              />
              {diskWarning && (
                <button className="warning-banner" onClick={() => go({ page: 'settings' })}>
                  <Info size={15} />
                  {diskWarning}
                </button>
              )}
              <div className="work-area">
                <main ref={main}>
                  <div key={JSON.stringify(route)} className="content">
                    <Screen route={route} />
                  </div>
                </main>
                <Assistant />
              </div>
            </div>
            {showSearch && <SearchPanel onClose={() => search(false)} />}
            {confirmation && (
              <Dialog title={confirmation.title} onClose={() => ask(undefined)}>
                <p>{confirmation.body}</p>
                <div className="actions">
                  <button className="btn" onClick={() => ask(undefined)}>
                    返回
                  </button>
                  <button
                    className="btn danger-fill"
                    onClick={() => {
                      confirmation.action()
                      ask(undefined)
                    }}
                  >
                    {confirmation.accept}
                  </button>
                </div>
              </Dialog>
            )}
            {toast && (
              <div role="status" className="toast">
                <Info size={17} />
                {toast.message}
                {toast.job && (
                  <button
                    onClick={() => {
                      selectJob(toast.job!)
                      showToast(undefined)
                    }}
                  >
                    查看 <ChevronRight size={13} />
                  </button>
                )}
                <IconButton label="关闭提示" icon={X} size={15} onClick={() => showToast(undefined)} />
              </div>
            )}
          </div>
        </AssistantProvider>
      </ModelProvider>
    </AppContext.Provider>
  )
}
