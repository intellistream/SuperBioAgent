import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  Clock3,
  Download,
  FileJson2,
  FileSpreadsheet,
  Hourglass,
  Info,
  LoaderCircle,
  Maximize2,
  Minimize2,
  TimerOff,
  TriangleAlert,
} from 'lucide-react'
import {
  isActive,
  requestSchema,
  type Job,
  type Request,
  type Result,
} from '../../../../shared/contracts/tasks'
import { Timeline } from '../../tasks/benchmark/Timeline'
import { demoTrace } from '../../../../shared/tasks/trace'
import { symbolTape } from '../../../../shared/tasks/tape'
import { preset, prefixes } from '../../../../shared/tasks/samples'
import { info, elapsed, progress, statusText, type Route } from '../../app/library'
import { commandKey, service, useApp, useClock, useEscape } from '../../app/state'
import { Art, IconButton, Pill } from '../../shared/ui/elements'
import { TaskForm } from './TaskForm'
import { Display } from './Display'

import { Flow } from './Flow'
import { useModels, validModel } from '../models/ModelFiles'
import { builtinKey, modelTitle, selectedModel, withModel } from '../../../../shared/models/manifest'
import { flowFor } from '../../../../shared/tasks/flows'
function Waiting({ input }: { input: Request }) {
  const title = 'scenario' in input ? '并发时间轴' : info[input.kind].output
  return (
    <div className="waiting">
      <div className="flow-art">
        <Art kind={input.kind} size={108} />
      </div>
      <h2>{title}</h2>
      <p>确认参数后开始分析，结果将在这里显示。</p>
      <Flow input={input} />
    </div>
  )
}
function Active({ job }: { job: Job }) {
  const { jobs, go } = useApp()
  const now = useClock(true, 80)
  const pct = progress(job, now)
  const steps = flowFor(job.request).labels
  const step = job.step ?? 0
  const waiting = job.status === 'pending'
  const position =
    jobs
      .filter((j) => j.status === 'pending')
      .reverse()
      .findIndex((j) => j.id === job.id) + 1
  const request = job.request
  const tape = request.kind === 'generation' ? symbolTape(request) : ''
  if (!waiting && 'scenario' in request)
    return (
      <div className="chart-body" role="status">
        <Flow input={request} job={job} />
        <Timeline trace={demoTrace(request.scenario)} pct={pct} />
        <button className="link" onClick={() => go({ page: 'history' })}>
          查看任务记录
        </button>
      </div>
    )
  return (
    <div className="progress-box" role="status">
      <div className={'progress-dial' + (waiting ? ' waiting-dial' : '')}>
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="45" />
          <circle cx="50" cy="50" r="45" strokeDasharray={pct * 2.8274 + ' 283'} />
        </svg>
        {waiting ? (
          <Hourglass size={32} />
        ) : (
          <strong>
            {pct}
            <span>%</span>
          </strong>
        )}
      </div>
      <h2 aria-live="polite">{waiting ? '排队中 · 第 ' + position + ' 位' : steps[step] + '…'}</h2>
      <p>{waiting ? '有空闲位置时会自动运行。' : '已用时 ' + elapsed(job, now) + ' · 可切换到其他页面'}</p>
      {!waiting && request.kind === 'generation' && (
        <div className="live-tape">
          {prefixes[request.sample]}{' '}
          <b>
            {tape
              .slice(0, Math.max(0, Math.floor(((pct - 30) / 65) * tape.length)))
              .split('')
              .join(' ')}
          </b>
        </div>
      )}
      <Flow input={request} job={job} />
      <button className="link" onClick={() => go({ page: 'history' })}>
        查看任务记录
      </button>
    </div>
  )
}
function Done({ job }: { job: Job }) {
  const [result, setResult] = useState<Result>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stale = false
    service
      .result(job.id)
      .then((value) => {
        if (!stale) setResult(value)
      })
      .catch(() => {
        if (!stale) setFailed(true)
      })
    return () => {
      stale = true
    }
  }, [job.id])
  if (failed) return <div className="empty">记录已不可用，请重新运行。</div>
  return result ? (
    <Display result={result} job={job} />
  ) : (
    <div className="empty">
      <LoaderCircle className="spin" />
    </div>
  )
}
function Stopped({ job }: { job: Job }) {
  const message =
    job.status === 'canceled'
      ? '这次任务已停止，原始配置仍在。'
      : job.status === 'interrupted'
        ? '应用上次退出时，此任务尚未完成。'
        : job.fail
          ? '处理未能完成，原始输入和参数已保留。'
          : '未能准备显示数据，请重试。'
  const Icon = job.status === 'failed' ? TriangleAlert : TimerOff
  return (
    <div className="empty stopped">
      <Icon size={35} />
      <h2>{job.status === 'failed' ? '任务失败' : statusText[job.status]}</h2>
      <p>{message}</p>
      <p>点击「重试任务」使用相同的配置重新运行。</p>
      <Flow input={job.request} job={job} />
    </div>
  )
}
function ExportMenu({ job }: { job: Job }) {
  const { notice } = useApp()
  const [open, set] = useState(false)
  useEscape(() => set(false))
  async function save(format: 'json' | 'csv') {
    set(false)
    try {
      if (await service.save(job.id, format)) notice('已导出 ' + format.toUpperCase() + ' 文件')
    } catch {
      notice('导出失败，请选择可写的位置。')
    }
  }
  return (
    <div className="export">
      <button className="link" onClick={() => set(!open)} aria-expanded={open}>
        <Download size={15} />
        导出
      </button>
      {open && (
        <>
          <div className="scrim" onClick={() => set(false)} />
          <div className="layer export-choices">
            <button onClick={() => save('json')}>
              <FileJson2 size={17} />
              完整记录 JSON
            </button>
            <button onClick={() => save('csv')}>
              <FileSpreadsheet size={17} />
              结果数据 CSV
            </button>
          </div>
        </>
      )}
    </div>
  )
}
export function TaskPage({ route }: { route: Extract<Route, { page: 'task' }> }) {
  const { jobs, go, drafts, saveDraft, launch } = useApp()
  const job = jobs.find((j) => j.id === route.id)
  const kind = route.kind
  const { library } = useModels()
  const [draft, set] = useState<Request>(() => {
    if (job) return job.request
    if (route.original) return route.original
    if (route.model) {
      const model = library.items.find((m) => m.key === builtinKey(route.model!))
      return model ? withModel(kind, model) : preset(kind, route.model)
    }
    const saved = drafts[kind]
    if (saved && (!saved.file || library.items.some((m) => m.key === saved.file?.key))) return saved
    const chosen = selectedModel(library, kind)
    return chosen ? withModel(kind, chosen) : preset(kind)
  })
  const usable = validModel(library, draft)
  const [wide, expand] = useState(false)
  const update = (next: Request) => {
    set(next)
    saveDraft(next)
  }
  useEscape(() => expand(false))
  const active = job && isActive(job.status)
  useEffect(() => {
    const keyListener = (e: KeyboardEvent) => {
      if (
        (!route.id || job) &&
        !e.repeat &&
        !e.isComposing &&
        usable &&
        !e.defaultPrevented &&
        !(e.target instanceof Element && e.target.closest('.assistant')) &&
        !active &&
        e.key === 'Enter' &&
        commandKey(e) &&
        !document.querySelector('dialog[open]') &&
        requestSchema.safeParse(draft).success
      ) {
        e.preventDefault()
        void launch(draft)
      }
    }
    window.addEventListener('keydown', keyListener)
    return () => window.removeEventListener('keydown', keyListener)
  }, [draft, active, launch, route.id, job, usable])
  if (route.id && !job)
    return (
      <div className="empty">
        <Info size={28} />
        <h2>这条记录已移除</h2>
        <button className="btn" onClick={() => go({ page: 'history' })}>
          <ChevronLeft size={16} />
          返回任务记录
        </button>
      </div>
    )
  return (
    <div className={'task-page' + (wide ? ' expanded' : '')}>
      <div className="task-heading">
        <Art kind={kind} size={62} />
        <div>
          <h1>{info[kind].name}</h1>
          <p>{info[kind].intro}</p>
        </div>
        {job && <Pill status={job.status} />}
      </div>
      <div className="split-view">
        <TaskForm job={job} draft={draft} update={update} run={() => void launch(draft)} />
        <section className="surface output">
          <header className="panel-head">
            <h3>
              {!job ? '分析工作区' : active ? '执行流程' : job.status === 'done' ? '分析结果' : '任务状态'}
            </h3>
            {job?.status === 'done' ? (
              <div className="output-tools">
                <ExportMenu job={job} />
                <IconButton
                  label={wide ? '缩小结果' : '放大结果'}
                  onClick={() => expand(!wide)}
                  size={16}
                  icon={wide ? Minimize2 : Maximize2}
                />
              </div>
            ) : (
              <span className="minor">{modelTitle(draft)}</span>
            )}
          </header>
          {!job ? (
            <Waiting input={draft} />
          ) : active ? (
            <Active job={job} />
          ) : job.status === 'done' ? (
            <>
              <Flow input={job.request} job={job} />
              <Done job={job} />
            </>
          ) : (
            <Stopped job={job} />
          )}
          {job && (
            <footer className="result-footer">
              <span>{modelTitle(job.request)}</span>
              <span className="mono">#{job.id.slice(0, 8)}</span>
              {job.ended && (
                <span>
                  <Clock3 size={13} />
                  {elapsed(job, job.ended)}
                </span>
              )}
            </footer>
          )}
        </section>
      </div>
    </div>
  )
}
