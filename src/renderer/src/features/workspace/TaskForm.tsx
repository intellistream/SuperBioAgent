import { Play, RotateCcw, Square, TriangleAlert } from 'lucide-react'
import { isActive, requestSchema, type Job, type Request } from '../../../../shared/contracts/tasks'
import { preset } from '../../../../shared/tasks/samples'
import { builtinKey, withModel, selectedModel } from '../../../../shared/models/manifest'
import { modifier, useApp, service } from '../../app/state'
import { Segments } from '../../shared/ui/elements'
import { Field } from '../../shared/ui/Fields'
import { ModelFileField, validModel, useModels } from '../models/ModelFiles'
import { EmbeddingFields } from '../../tasks/embedding/Fields'
import { GenerationFields } from '../../tasks/generation/Fields'
import { ScoringFields } from '../../tasks/scoring/Fields'
import { MaskFields } from '../../tasks/mask/Fields'
import { ContactFields } from '../../tasks/contact/Fields'
import { FoldFields } from '../../tasks/fold/Fields'
import { CellFields } from '../../tasks/cell/Fields'
import { DockFields } from '../../tasks/dock/Fields'
import { BenchmarkFields } from '../../tasks/benchmark/Fields'
function SpecificFields({ draft, set }: { draft: Request; set: (next: Request) => void }) {
  switch (draft.kind) {
    case 'embedding':
      return <EmbeddingFields draft={draft} set={set} />
    case 'generation':
      return <GenerationFields draft={draft} set={set} />
    case 'scoring':
      return <ScoringFields draft={draft} set={set} />
    case 'mask':
      return <MaskFields draft={draft} set={set} />
    case 'contact':
      return <ContactFields draft={draft} set={set} />
    case 'fold':
      return <FoldFields draft={draft} set={set} />
    case 'cell':
      return <CellFields draft={draft} set={set} />
    case 'dock':
      return <DockFields draft={draft} set={set} />
    case 'benchmark':
      return <BenchmarkFields draft={draft} set={set} />
  }
}
export function TaskForm({
  job,
  draft,
  update,
  run,
}: {
  job?: Job
  draft: Request
  update: (next: Request) => void
  run: () => void
}) {
  const { go } = useApp()
  const parsed = requestSchema.safeParse(draft)
  const active = job && isActive(job.status)
  const { library, select } = useModels()
  const usable = validModel(library, draft)
  const trace = 'scenario' in draft
  const reset = async () => {
    const base = preset(draft.kind)
    const file = library.items.find((m) => m.key === builtinKey(base.model))
    if (file && file.status === 'ready') {
      await select(draft.kind, file.key)
      update(withModel(draft.kind, file))
    } else update(base)
  }
  return (
    <form
      className="surface composer"
      onSubmit={(e) => {
        e.preventDefault()
        if (!active && parsed.success && usable) run()
      }}
    >
      <header className="panel-head">
        <h3>{job ? '任务配置' : '参数设置'}</h3>
        {job ? (
          <button
            type="button"
            className="link"
            onClick={() => go({ page: 'task', kind: draft.kind, original: draft })}
          >
            编辑并新建
          </button>
        ) : (
          <button className="link quiet" type="button" onClick={() => void reset()}>
            <RotateCcw size={13} />
            重置
          </button>
        )}
      </header>
      <fieldset disabled={!!job}>
        {draft.kind === 'benchmark' && (
          <Field name="比较方式">
            <Segments
              label="比较方式"
              options={['batch', 'trace'] as const}
              value={trace ? 'trace' : 'batch'}
              labels={{ batch: '批量对比', trace: '并发回放' }}
              onChange={(mode) => {
                if ((mode === 'trace') !== trace)
                  update(
                    mode === 'batch'
                      ? selectedModel(library, 'benchmark')
                        ? withModel('benchmark', selectedModel(library, 'benchmark')!)
                        : preset('benchmark')
                      : { kind: 'benchmark', model: '文本验证', scenario: 'order' },
                  )
              }}
            />
          </Field>
        )}
        {!trace && (
          <ModelFileField
            draft={draft}
            disabled={!!job}
            onChoose={(m) => update(withModel(draft.kind, m, draft))}
          />
        )}
        <SpecificFields draft={draft} set={update} />
      </fieldset>
      <div className="compose-actions">
        {!parsed.success && (
          <p role="alert" className="error-text">
            <TriangleAlert size={15} />
            {parsed.error.issues[0].message}
          </p>
        )}
        {active ? (
          <button className="btn stop" type="button" onClick={() => service.cancel(job.id)}>
            <Square size={13} fill="currentColor" />
            取消任务
          </button>
        ) : (
          <button type="submit" disabled={!parsed.success || !usable} className="btn primary">
            {job ? <RotateCcw size={16} /> : <Play size={14} fill="currentColor" />}
            {job ? (job.status === 'done' ? '重新运行' : '重试任务') : '开始分析'}
            <kbd>{modifier} ↵</kbd>
          </button>
        )}
      </div>
    </form>
  )
}
