import { useRef, useState } from 'react'
import {
  BrainCircuit,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  MessagesSquare,
  Plus,
  PlugZap,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  History,
} from 'lucide-react'
import { useApp, service } from '../../app/state'
import { IconButton } from '../../shared/ui/elements'
import { Toggle, Row } from '../../shared/ui/Rows'
import { useAssistant } from '../chat/Assistant'
import {
  profileDraft,
  type PublicProfile,
  type ChatReply,
  type ProfileDraft,
} from '../../../../shared/contracts/chat'

export function AISettings() {
  const chat = useAssistant()
  const { confirm, notice, toggleChat } = useApp()
  const [edit, choose] = useState<string>()
  const selected = edit ?? chat.selected ?? 'new'
  const current = chat.profiles.find((p) => p.id === selected)
  const after = async (result: Promise<ChatReply>, reset = false) => {
    try {
      const r = await result
      if (!r.ok) notice(r.message)
      else if (reset) choose(undefined)
    } catch {
      notice('操作失败，请检查存储权限。')
    }
  }
  return (
    <div className="ai-settings">
      {chat.warning && <p className="settings-note">{chat.warning}</p>}
      <section className="surface preferences">
        <div className="ai-heading">
          <h3>
            <BrainCircuit size={19} />
            对话服务
          </h3>
          {selected !== 'new' && (
            <button className="link" onClick={() => choose('new')}>
              <Plus size={15} />
              添加服务
            </button>
          )}
        </div>
        {chat.profiles.length > 0 && (
          <div className="profile-tabs">
            {chat.profiles.map((p) => (
              <button
                key={p.id}
                aria-pressed={selected === p.id}
                onClick={() => choose(p.id)}
                title={p.name + ' · ' + p.model}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
        <ProfileForm key={selected} value={current} saved={(id) => choose(id)} />
        {current && (
          <div className="service-actions">
            <button
              className="link remove-profile"
              disabled={!!chat.active}
              onClick={() =>
                confirm(
                  '移除服务？',
                  '删除此配置和已保存的密钥。历史消息仍可查看。',
                  '移除服务',
                  () => void after(service.chat.remove(current.id), true),
                )
              }
            >
              <Trash2 size={14} />
              移除服务
            </button>
            <button
              className="link"
              onClick={async () => {
                if (chat.selected !== current.id) {
                  const reply = await service.chat.select(current.id)
                  if (!reply.ok) {
                    notice(reply.message)
                    return
                  }
                }
                toggleChat(true)
              }}
            >
              打开 AI 助手
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </section>
      <h2 className="prefs-title">隐私与历史</h2>
      <section className="surface preferences">
        <Row
          title="保存对话记录"
          icon={History}
          body="在本机明文保存最近 30 个会话。关闭后清除磁盘记录，当次会话仍可查看。"
        >
          <Toggle
            label="保存对话记录"
            on={chat.persist}
            toggle={() =>
              chat.persist
                ? confirm(
                    '关闭对话记录？',
                    '磁盘中的对话将清除。再次开启时，当前会话会重新保存在本机。',
                    '关闭并清除',
                    () => void after(service.chat.remember(false)),
                  )
                : void after(service.chat.remember(true))
            }
          />
        </Row>
        <Row title="清除所有对话" icon={MessagesSquare} body="仅删除对话记录，保留服务配置与分析任务。">
          <button
            className="btn"
            disabled={!chat.threads.length || !!chat.active}
            onClick={() =>
              confirm(
                '清除所有对话？',
                '此操作无法撤销。',
                '清除对话',
                () => void after(service.chat.clear()),
              )
            }
          >
            清除对话
          </button>
        </Row>
      </section>
    </div>
  )
}

function ProfileForm({ value, saved }: { value?: PublicProfile; saved: (id: string) => void }) {
  const { active } = useAssistant()
  const [name, setName] = useState(value?.name ?? '')
  const [model, setModel] = useState(value?.model ?? '')
  const [url, setUrl] = useState(value?.baseURL ?? '')
  const [temperature, setTemp] = useState(String(value?.temperature ?? ''))
  const [tokens, setTokens] = useState(String(value?.maxTokens ?? ''))
  const input = useRef<HTMLInputElement>(null)
  const [clear, reset] = useState(false)
  const [reveal, show] = useState(false)
  const [pending, set] = useState<'test' | 'save'>()
  const [reply, report] = useState<ChatReply>()
  const { notice } = useApp()
  const hasKey = value && value.keyState !== 'none'
  const submit = async (action: 'test' | 'save') => {
    if (pending) return
    const config: ProfileDraft = {
      id: value?.id,
      name,
      baseURL: url,
      model,
      apiKey: clear ? null : input.current?.value.trim() || undefined,
      temperature: temperature ? Number(temperature) : null,
      maxTokens: tokens ? Number(tokens) : null,
    }
    const check = profileDraft.safeParse(config)
    if (!check.success) {
      const field = String(check.error.issues[0].path[0])
      const hints: Record<string, string> = {
        name: '请填写服务名称。',
        model: '请填写模型名称。',
        baseURL: '请填写 HTTPS 地址或本机 HTTP 地址，不含参数或密钥。',
        temperature: 'Temperature 的范围为 0 到 2。',
        maxTokens: 'Max Tokens 应为 1 到 65536 的整数。',
        apiKey: '请检查密钥，不能包含空格或换行。',
      }
      report({ ok: false, message: hints[field] ?? '请核对服务设置。' })
      return
    }
    set(action)
    report(undefined)
    try {
      const r = action === 'save' ? await service.chat.save(config) : await service.chat.test(config)
      report(r)
      if (r.ok && action === 'save' && r.id) {
        if (input.current) input.current.value = ''
        show(false)
        reset(false)
        saved(r.id)
        notice(r.message ?? '已保存')
      }
    } catch {
      report({ ok: false, message: '服务配置未能更新，请重试。' })
    } finally {
      set(undefined)
    }
  }
  return (
    <form
      className="profile-form"
      onChange={() => report(undefined)}
      onSubmit={(e) => {
        e.preventDefault()
        void submit('save')
      }}
    >
      <fieldset disabled={!!pending}>
        <label>
          服务名称
          <input
            placeholder="例如，研究组服务"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          模型名称
          <input
            placeholder="服务提供的 Model ID"
            required
            maxLength={120}
            spellCheck={false}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
        </label>
        <label className="full">
          Base URL
          <input
            type="url"
            placeholder="https://api.example.com/v1"
            required
            maxLength={1024}
            spellCheck={false}
            autoComplete="off"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <small>
            使用兼容 Chat Completions 的接口。支持 HTTPS 及本机 HTTP，例如 http://localhost:11434/v1。
          </small>
        </label>
        <div className="full key-field">
          <label htmlFor="service-key">API Key</label>
          <div>
            <KeyRound size={16} />
            <input
              type={reveal ? 'text' : 'password'}
              id="service-key"
              autoComplete="off"
              spellCheck={false}
              disabled={clear}
              ref={input}
              maxLength={4096}
              placeholder={
                clear ? '保存后移除密钥' : hasKey ? '已设置，留空保留原密钥' : '服务无需密钥时可留空'
              }
            />
            <IconButton
              label={reveal ? '隐藏密钥' : '显示密钥'}
              icon={reveal ? EyeOff : Eye}
              onClick={() => show(!reveal)}
            />
          </div>
          {hasKey && (
            <label className="clear-key">
              <input type="checkbox" checked={clear} onChange={(e) => reset(e.target.checked)} />
              移除已保存的密钥
            </label>
          )}
          <small>
            <ShieldCheck size={13} />
            {value?.keyState === 'session'
              ? '当前密钥仅在本次会话中可用。'
              : '密钥由操作系统加密保护。加密不可用时仅用于本次会话。'}
          </small>
        </div>
        <label>
          Temperature
          <input
            type="number"
            placeholder="服务默认值"
            min={0}
            max={2}
            step="any"
            value={temperature}
            onChange={(e) => setTemp(e.target.value)}
          />
        </label>
        <label>
          Max Tokens
          <input
            type="number"
            placeholder="服务默认值"
            min={1}
            max={65536}
            step={1}
            value={tokens}
            onChange={(e) => setTokens(e.target.value)}
          />
        </label>
      </fieldset>
      {reply && (
        <p role="status" className={'profile-feedback ' + (reply.ok ? 'positive' : 'error-text')}>
          {reply.ok ? <Check size={15} /> : <TriangleAlert size={15} />}
          {reply.message}
        </p>
      )}
      <div className="settings-actions">
        <small>测试会向该服务发送一条简短请求，可能产生少量费用。</small>
        <button className="btn" type="button" disabled={!!pending} onClick={() => void submit('test')}>
          {pending === 'test' ? <LoaderCircle className="spin" size={15} /> : <PlugZap size={15} />}测试连接
        </button>
        <button className="btn primary" disabled={!!pending || !!active} type="submit">
          {pending === 'save' ? '保存中…' : '保存服务'}
        </button>
      </div>
    </form>
  )
}
