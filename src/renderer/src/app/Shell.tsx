import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  BookOpen,
  Info,
  MessagesSquare,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  History,
  LayoutGrid,
  Monitor,
  PanelLeft,
  Palette,
  Search,
  Settings,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { modelTitle } from '../../../shared/models/manifest'
import { useModels } from '../features/models/ModelFiles'
import logo from '../assets/logo.svg'
import { isActive, tasks, themes } from '../../../shared/contracts/tasks'
import { appPages, info, pageName, themeNames, type Route } from './library'
import { modifier, service, useApp, useEscape } from './state'
import { IconButton, TaskIcon, Dialog } from '../shared/ui/elements'
import catalog from '../features/models/catalog.json'

function NavItem({ to, icon: Icon, count = 0 }: { to: Route; icon?: LucideIcon; count?: number }) {
  const { route, go } = useApp()
  const current =
    to.page === route.page && (to.page !== 'task' || (route.page === 'task' && to.kind === route.kind))
  const name = pageName(to)
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      className="nav-item"
      aria-current={current ? 'page' : undefined}
      onClick={() => go(to)}
    >
      {to.page === 'task' ? <TaskIcon kind={to.kind} /> : Icon && <Icon size={18} />}
      <span className="nav-label">{name}</span>
      {count > 0 && <span className="count">{count}</span>}
    </button>
  )
}
export function Sidebar() {
  const { jobs } = useApp()
  const active = jobs.filter((j) => isActive(j.status))
  return (
    <aside className="sidebar" aria-label="侧边栏">
      <div className="brand">
        <img alt="" src={logo} />
        <strong>SuperBioAgent</strong>
      </div>
      <nav>
        <NavItem to={{ page: 'home' }} icon={LayoutGrid} />
        <NavItem to={{ page: 'history' }} icon={History} count={active.length} />
        <NavItem to={{ page: 'catalog' }} icon={Boxes} />
        <div className="nav-group">分析工具</div>
        {tasks.map((kind) => (
          <NavItem
            key={kind}
            to={{ page: 'task', kind }}
            count={active.filter((j) => j.request.kind === kind).length}
          />
        ))}
      </nav>
      <footer className="sidebar-footer">
        <NavItem to={{ page: 'guide' }} icon={CircleHelp} />
        <NavItem to={{ page: 'settings' }} icon={Settings} />
        <NavItem to={{ page: 'about' }} icon={Info} />
      </footer>
    </aside>
  )
}
export function ThemeChoice({ close }: { close?: () => void }) {
  const { settings } = useApp()
  return (
    <div className={close ? 'theme-options' : 'theme-list'} role="group" aria-label="外观主题">
      {themes.map((theme) => (
        <button
          key={theme}
          type="button"
          aria-pressed={theme === settings.theme}
          onClick={() => {
            void service.configure({ theme })
            close?.()
          }}
        >
          <span className={'swatch ' + theme}>{theme === 'system' && <Monitor size={15} />}</span>
          <span>{themeNames[theme]}</span>
          {theme === settings.theme && <Check size={16} />}
        </button>
      ))}
    </div>
  )
}
export function Toolbar({
  back,
  forward,
  openSearch,
}: {
  back?: () => void
  forward?: () => void
  openSearch: () => void
}) {
  const { settings, route, go, chatOpen, toggleChat } = useApp()
  const [popover, show] = useState(false)
  useEscape(() => show(false))
  return (
    <header className="toolbar">
      <IconButton
        icon={PanelLeft}
        label={settings.collapsed ? '展开侧边栏' : '收起侧边栏'}
        onClick={() => service.configure({ collapsed: !settings.collapsed })}
      />
      <div className="toolbar-separator" />
      <IconButton icon={ChevronLeft} label="后退" disabled={!back} onClick={back} />
      <IconButton icon={ChevronRight} label="前进" disabled={!forward} onClick={forward} />
      <div className="crumb">
        {route.page === 'task' && (
          <>
            <button onClick={() => go({ page: 'home' })}>工作台</button>
            <ChevronRight size={13} />
          </>
        )}
        <strong>{pageName(route)}</strong>
      </div>
      <span className="toolbar-gap" />
      <button type="button" className="search-trigger" onClick={openSearch}>
        <Search size={15} />
        <span>搜索任务或模型</span>
        <kbd>{modifier} K</kbd>
      </button>
      <div className="theme-anchor">
        <IconButton
          icon={Palette}
          size={19}
          label="切换主题"
          aria-expanded={popover}
          onClick={() => show(!popover)}
        />
        {popover && (
          <>
            <div className="scrim" onClick={() => show(false)} />
            <div className="theme-pop layer">
              <div className="overline">外观主题</div>
              <ThemeChoice close={() => show(false)} />
            </div>
          </>
        )}
      </div>
      <button
        className="assistant-toggle"
        aria-label="AI 助手"
        title={'AI 助手  ' + modifier + ' + J'}
        aria-expanded={chatOpen}
        onClick={() => toggleChat()}
      >
        <MessagesSquare size={17} />
        <span>AI 助手</span>
      </button>
      {!service.isMac && <div className="system-controls" />}
    </header>
  )
}
export function SearchPanel({ onClose }: { onClose: () => void }) {
  const { go, jobs } = useApp()
  const { library } = useModels()
  const [query, set] = useState('')
  const [index, highlight] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    input.current?.focus()
  }, [])
  const q = query.trim().toLowerCase()
  const match = (text: string) => text.toLowerCase().includes(q)
  const items: { label: string; meta: string; icon: LucideIcon; route: Route; color?: string }[] = []
  for (const kind of tasks) {
    const t = info[kind]
    if (match([t.name, t.sub, t.en].join(' ')))
      items.push({ label: t.name, meta: t.en, icon: t.icon, route: { page: 'task', kind }, color: t.color })
  }
  for (const m of library.items) {
    if (q && m.origin !== 'bundled' && match(m.name + ' ' + m.filename))
      items.push({
        label: m.name,
        meta: '本地模型',
        icon: Boxes,
        route: { page: 'catalog', query: m.name },
      })
  }
  for (const m of catalog.models)
    if (q && match(m.name))
      items.push({
        label: m.name,
        meta: '模型库',
        icon: Boxes,
        route: { page: 'catalog', query: m.name },
      })
  const pages = {
    home: LayoutGrid,
    history: History,
    catalog: Boxes,
    guide: BookOpen,
    about: Info,
    settings: SlidersHorizontal,
  }
  for (const page of Object.keys(pages) as (keyof typeof pages)[]) {
    if (match(appPages[page]))
      items.push({ label: appPages[page], meta: '页面', icon: pages[page], route: { page } })
  }
  if (q)
    for (const j of jobs)
      if (match(modelTitle(j.request) + ' ' + j.id))
        items.push({
          label: info[j.request.kind].name + ' · ' + modelTitle(j.request),
          meta: '记录 ' + j.id.slice(0, 8),
          icon: Clock3,
          route: { page: 'task', kind: j.request.kind, id: j.id },
        })
  const open = (i: number) => {
    if (items[i]) {
      go(items[i].route)
      onClose()
    }
  }
  const move = (dir: number) => {
    if (items.length === 0) return
    const a = (index + dir + items.length) % items.length
    highlight(a)
    list.current?.children[a]?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <Dialog className="search-panel" title="搜索" onClose={onClose}>
      <div className="search-field">
        <Search size={20} />
        <input
          placeholder="搜索任务、模型或记录编号"
          aria-label="搜索任务、模型或记录编号"
          ref={input}
          value={query}
          onChange={(e) => {
            set(e.target.value)
            highlight(0)
            list.current?.scrollTo(0, 0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              move(e.key === 'ArrowUp' ? -1 : 1)
            }
            if (e.key === 'Enter') open(index)
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div className="search-results" ref={list}>
        {items.map(({ label, meta, icon: Icon, color }, i) => (
          <button
            className={index === i ? 'highlight' : ''}
            style={{ '--item': color } as CSSProperties}
            key={i}
            onMouseMove={() => highlight(i)}
            onClick={() => open(i)}
          >
            <Icon size={17} />
            {label}
            <small>{meta}</small>
          </button>
        ))}
        {items.length === 0 && <p>没有匹配项，请换个名称试试。</p>}
      </div>
    </Dialog>
  )
}
