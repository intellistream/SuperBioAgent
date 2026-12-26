import { loopback } from './loopback'
import { randomUUID } from 'node:crypto'
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const pages = [
  '序列表征',
  '序列生成',
  '序列评分',
  '掩码预测',
  '接触图预测',
  '蛋白质折叠',
  '单细胞表征',
  '分子对接',
  '性能对比',
]
let app: ElectronApplication
let page: Page
let profile: string
let errors: string[]
let requests: string[]
async function start() {
  const exe = process.env.SBA_TEST_EXE
  const args = [
    '--user-data-dir=' + profile,
    '--sba-background-test',
    // Keep integration tests away from the macOS login keychain and its permission prompts.
    ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--force-device-scale-factor=1',
    ...(exe ? [] : [resolve('.')]),
  ]
  await mkdir(profile, { recursive: true })
  app = await electron.launch({ args, executablePath: exe || undefined, timeout: 28000 })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  page.on('request', (r) => {
    if (/^(http|ws|file)/i.test(r.url())) requests.push(r.url())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.context().setOffline(true)
  await expect(page.locator('.home')).toBeVisible()
  expect(await page.evaluate(() => window.location.protocol)).toBe('sba:')
  expect(await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe(
    'undefined',
  )
  expect(await app.evaluate(({ app }) => app.getPath('userData'))).toBe(profile)
}
test.beforeEach(async ({}, testInfo) => {
  profile = testInfo.outputPath('profile')
  errors = []
  requests = []
  await start()
})
test.afterEach(async () => {
  await app?.close()
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
const btn = (name: string) => page.getByRole('button', { name, exact: true })
const nav = (name: string) => page.locator('.sidebar').getByRole('button', { name, exact: true }).click()
const quick = async () => {
  await nav('偏好设置')
  await btn('约 3 秒').click()
  await expect(btn('约 3 秒')).toHaveAttribute('aria-pressed', 'true')
}
const submit = async () => {
  await page.getByRole('button', { name: /开始分析/ }).click()
  await expect(page.locator('.task-heading .status')).toHaveText(/运行中|排队中/)
}
const done = async () => {
  await expect(page.locator('.task-heading .status')).toHaveText('已完成')
  await expect(page.locator('.chart-body')).toBeVisible()
}
test('all nine task outputs and both playback modes render without network', async () => {
  await quick()
  const files = await page.evaluate(() => window.superBio.models.list())
  expect(files.items).toHaveLength(16)
  expect(files.items.every((m) => m.status === 'ready' && m.origin === 'bundled' && m.bytes > 0)).toBe(true)
  for (const name of pages) {
    await nav(name)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.locator('.flow-stage')).toHaveCount(4)
    await expect(page.locator('.model-file')).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/演示模型|离线模拟|结果预览/)
    await submit()
    if (name === '序列生成') await expect(page.locator('.live-tape b')).not.toBeEmpty()
    await done()
    await expect(page.locator('.flow-map.compact .flow-stage.complete')).toHaveCount(4)
    if (name === '蛋白质折叠') {
      const scene = page.locator('.scene canvas')
      await expect(scene).toBeVisible()
      const pixels = async () => scene.evaluate((c) => (c as HTMLCanvasElement).toDataURL().length)
      const before = await pixels()
      await scene.press('ArrowRight')
      expect(await pixels()).not.toBe(before)
      await btn('放大结果').click()
      await expect(page.locator('.composer')).toBeHidden()
      await btn('缩小结果').click()
    }
    if (name === '单细胞表征') {
      await btn('群体 2').click()
      await expect(page.locator('.chart-body')).toContainText('450 / 600')
    }
    if (name === '接触图预测') {
      await page.locator('.matrix canvas').press('ArrowDown')
      await expect(page.locator('.readout')).toContainText('D2')
    }
    if (name === '分子对接') {
      await btn('姿态 2').click()
      await expect(btn('姿态 2')).toHaveAttribute('aria-pressed', 'true')
    }
  }
  for (const scenario of ['乱序返回', '共享调用取消']) {
    await nav('性能对比')
    await btn('并发回放').click()
    await btn(scenario).click()
    await submit()
    await expect(page.locator('.trace-view')).toBeVisible()
    await done()
    await expect(page.locator('.trace-summary')).toContainText(
      scenario === '乱序返回' ? '已返回 6' : '已取消 3',
    )
    await btn('按终态').click()
    await expect(page.locator('.receipt')).toBeVisible()
  }
  await nav('任务记录')
  await expect(page.locator('.job-row')).toHaveCount(11)
})
test('file import, bad input, keyboard submit, real JSON and CSV writes', async ({}, testInfo) => {
  await quick()
  await nav('序列表征')
  await page.getByLabel('输入序列', { exact: true }).fill('1234')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: /开始分析/ })).toBeDisabled()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'demo.fasta', mimeType: 'text/plain', buffer: Buffer.from('>demo\nACGUCA') })
  await expect(page.locator('.composer textarea')).toHaveValue('>demo\nACGUCA')
  await btn('逐位置向量').click()
  await page.keyboard.press('Control+Enter')
  await done()
  await expect(page.locator('.metrics')).toContainText('6 × 64')
  for (const format of ['json', 'csv']) {
    const path = testInfo.outputPath('demo.' + format)
    // Stub only the native picker. The app's IPC handler and disk write run normally.
    await app.evaluate(({ dialog }, path) => {
      Object.defineProperty(dialog, 'showSaveDialog', {
        configurable: true,
        value: async () => ({ canceled: false, filePath: path }),
      })
    }, path)
    await btn('导出').click()
    await btn(format === 'json' ? '完整记录 JSON' : '结果数据 CSV').click()
    await expect.poll(() => existsSync(path)).toBe(true)
    const data = await readFile(path, 'utf8')
    if (format === 'json') {
      expect(JSON.parse(data).simulated).toBe(true)
      expect(JSON.parse(data).result.vectors).toHaveLength(6)
    } else {
      expect(data).toContain('offline-simulation')
      expect(data.split('\n')).toHaveLength(7)
    }
  }
})
test('background work, cancel, fail once, retry, and clear only ended jobs', async () => {
  await nav('偏好设置')
  await btn('约 16 秒').click()
  // Submit together so a slow display cannot consume the simulated time budget between clicks.
  await page.evaluate(() =>
    Promise.all(
      ['1UBQ', '1EMA', '1UBQ'].map((pdb) =>
        window.superBio.submit({
          kind: 'fold',
          model: 'ESMFold',
          pdb: pdb as '1UBQ' | '1EMA',
          style: 'ribbon',
        }),
      ),
    ),
  )
  await nav('任务记录')
  await expect(page.locator('.status.running')).toHaveCount(2)
  await expect(page.locator('.status.pending')).toHaveCount(1)
  const ids = await page
    .locator('.job-row')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-job-id')!))
  const cancel = async (id: string) => {
    const row = page.locator('[data-job-id="' + id + '"]')
    await row.getByRole('button', { name: '取消任务' }).click()
    await expect(row.locator('.status.canceled')).toBeVisible()
  }
  await cancel(ids[2])
  await expect(page.locator('.status.canceled')).toHaveCount(1)
  await expect(page.locator('.status.running')).toHaveCount(2)
  await btn('清空记录').click()
  await page.getByRole('dialog').getByRole('button', { name: '清空记录', exact: true }).click()
  await expect(page.locator('.job-row')).toHaveCount(2)
  await cancel(ids[0])
  await cancel(ids[1])
  await quick()
  await page.getByRole('switch', { name: '模拟一次失败' }).click()
  await nav('序列表征')
  await submit()
  await expect(page.getByText('任务失败', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /重试任务/ }).click()
  await done()
})
test('search, all themes, collapsed navigation, model catalog and small screens', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(940, 640))
  for (const [name, theme] of Object.entries({ 深空: 'dark', 薄荷: 'mint', 鸢尾: 'iris', 晴空: 'light' })) {
    await btn('切换主题').click()
    await btn(name).click()
    await expect(page.locator('.app')).toHaveAttribute('data-theme', theme)
  }
  for (const title of pages) {
    await nav(title)
    const ok = await page.locator('main').evaluate((m) => {
      const button = m.querySelector('.compose-actions button')!.getBoundingClientRect()
      return button.bottom <= innerHeight && button.top > 0 && m.scrollWidth <= m.clientWidth + 1
    })
    expect(ok, title).toBe(true)
  }
  await btn('收起侧边栏').click()
  await expect(btn('展开侧边栏')).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByRole('dialog').getByRole('textbox').fill('RNA-FM')
  await page.keyboard.press('Enter')
  await btn('查看 RNA-FM').click()
  await expect(page.getByRole('dialog')).toContainText('声明用例已验收')
  await page.getByRole('dialog').getByRole('button', { name: '序列表征' }).click()
  await expect(page.locator('.model-field .file-data strong')).toHaveText('RNA-FM')
  await nav('使用指南')
  await expect(page.locator('.guide .pref-row').first()).toContainText('开始使用')
  await expect(btn('打开 RNA 示例')).toBeInViewport()
  await expect(btn('打开文本示例')).toBeInViewport()
  await btn('打开 RNA 示例').click()
  await expect(page.locator('.model-field .file-data strong')).toHaveText('RNA-FM')
  await expect(page.getByRole('textbox', { name: '输入序列' })).toHaveValue(/^[ACGU]+$/)
  await submit()
  await done()
  await expect(page.locator('.chart-body')).toContainText('向量热图')
  await nav('使用指南')
  await btn('打开文本示例').click()
  await expect(page.locator('.model-field .file-data strong')).toHaveText('ScientistTextEncoder')
})
test('interrupted task and settings survive restart, opt-out purges local history', async () => {
  await quick()
  await nav('工作台')
  await btn('下一个推荐').click()
  await btn('快速开始').click()
  await done()
  await nav('单细胞表征')
  await submit()
  await app.close()
  await start()
  await nav('任务记录')
  await expect(page.locator('.status.interrupted')).toHaveCount(1)
  await expect(page.locator('.status.done')).toHaveCount(1)
  await page.locator('.job-open').last().click()
  await done()
  await nav('偏好设置')
  await expect(btn('约 3 秒')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('switch', { name: '本地历史记录' }).click()
  await btn('关闭并清除').click()
  await expect(page.getByRole('switch', { name: '本地历史记录' })).toHaveAttribute('aria-checked', 'false')
  await app.close()
  await start()
  await nav('任务记录')
  await expect(page.locator('.job-row')).toHaveCount(0)
})

test('presentation key, immediate cancel and data-independent retry', async () => {
  // Use native events because CDP keyboard input skips Electron's before-input-event.
  const pressF11 = () =>
    app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' })
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F11' })
    })
  await pressF11()
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()))
    .toBe(true)
  await pressF11()
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()))
    .toBe(false)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
  await btn('快速开始').click()
  await expect(page.locator('.progress-box')).toBeVisible()
  await btn('取消任务').click()
  await expect(page.locator('.status.canceled')).toBeVisible()
  await expect.poll(() => page.evaluate(async () => (await window.superBio.read()).jobs.length)).toBe(1)
  await btn('编辑并新建').click()
  await expect(page.locator('.composer fieldset')).toBeEnabled()
  await expect(page.locator('.scene')).toHaveCount(0)
})

const chooseFile = async (path: string) => {
  await app.evaluate(({ dialog }, file) => {
    Object.defineProperty(dialog, 'showOpenDialog', {
      configurable: true,
      value: async () => ({ canceled: false, filePaths: [file] }),
    })
  }, path)
  await btn('打开模型文件').click()
}
async function dropModel(path: string) {
  await page.evaluate(() => {
    const el = document.createElement('input')
    el.type = 'file'
    el.id = 'test-file'
    el.hidden = true
    document.body.appendChild(el)
  })
  await page.locator('#test-file').setInputFiles(path)
  await page.locator('.model-file').evaluate((target) => {
    const el = document.querySelector<HTMLInputElement>('#test-file')!
    const transfer = new DataTransfer()
    transfer.items.add(el.files![0])
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
    el.remove()
  })
}
test('model file chooser, compatibility, drag and drop, persistence and removal', async ({}, testInfo) => {
  const imported = testInfo.outputPath('自定义.sba-model.json')
  await copyFile(resolve('tests/fixtures/rna-lab.sba-model.json'), imported)
  await nav('序列表征')
  const title = () => page.locator('.file-data strong')
  await expect(title()).toHaveText('RNA-FM')
  await chooseFile(imported)
  await expect(title()).toHaveText('RNA 工作集')
  await expect(btn('逐位置向量')).toHaveAttribute('aria-pressed', 'true')
  await nav('掩码预测')
  await dropModel(imported)
  await expect(page.locator('.model-field [role=alert]')).toContainText('不兼容')
  await expect(title()).toHaveText('ESM-2')
  await nav('序列表征')
  await page.locator('.model-field').getByRole('button', { name: '模型库' }).click()
  await page.locator('.choose-rows button').filter({ hasText: 'RNA-FM.sba-model.json' }).click()
  await expect(title()).toHaveText('RNA-FM')
  await dropModel(imported)
  await expect(title()).toHaveText('RNA 工作集')
  await app.close()
  await start()
  await nav('序列表征')
  await expect(title()).toHaveText('RNA 工作集')
  await btn('整体向量').click()
  await nav('模型库')
  await btn('打开 RNA 工作集 详情').click()
  await btn('移除登记').click()
  await page
    .getByRole('dialog', { name: '从模型库移除？' })
    .getByRole('button', { name: '移除登记' })
    .click()
  await expect(btn('打开 RNA 工作集 详情')).toHaveCount(0)
  await nav('序列表征')
  await expect(title()).toHaveText('RNA-FM')
  expect(existsSync(imported)).toBe(true)
})
test('opaque weight registration requires an explicit second step', async ({}, testInfo) => {
  const file = testInfo.outputPath('自定义权重.onnx')
  await writeFile(file, 'unparsed')
  await nav('序列表征')
  await dropModel(file)
  await expect(page.getByRole('dialog')).toContainText('登记权重文件')
  await btn('取消').click()
  expect((await page.evaluate(() => window.superBio.models.list())).items).toHaveLength(16)
  await chooseFile(file)
  await btn('登记文件').click()
  await expect(page.locator('.file-data strong')).toHaveText('自定义权重')
  const lib = await page.evaluate(() => window.superBio.models.list())
  expect(lib.items[0].origin).toBe('weight')
  await writeFile(file, 'length changed')
  await nav('模型库')
  await btn('打开 自定义权重 详情').click()
  await expect(page.getByRole('dialog')).toContainText('重新导入')
})
test('about page shows the release, team, supervisor and all six project members', async () => {
  await app.evaluate(({ shell }) => {
    const visited: string[] = []
    Object.assign(globalThis, { visited })
    Object.defineProperty(shell, 'openExternal', {
      configurable: true,
      value: async (url: string) => {
        visited.push(url)
      },
    })
  })
  await nav('关于')
  const names = [
    'intellistream/SuperBioAgent',
    'intellistream',
    'ShuhaoZhangTony',
    'Remygred',
    'Justin-75',
    'Zixuan-0769',
    'XinYanLi-0725',
    'healer-positive',
    'KimmoZAG',
  ]
  await expect(page.locator('.about-page')).toContainText('张书豪')
  await expect(page.locator('.about-page')).toContainText(
    'v' + (await app.evaluate(({ app }) => app.getVersion())),
  )
  const targets = names.map((n) => 'https://github.com/' + n)
  const links = page.locator('.about-page button[title]')
  expect(await links.evaluateAll((buttons) => buttons.map((b) => b.getAttribute('title')))).toEqual(targets)
  for (const link of await links.all()) await link.evaluate((b) => (b as HTMLButtonElement).click())
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { visited: string[] }).visited))
    .toEqual(targets)
  await expect(page.locator('.sidebar')).not.toContainText(/离线演示|推理任务|本机/)
})

test('word navigation in service fields preserves unsaved edits', async () => {
  await btn('AI 助手').click()
  await btn('配置 AI 服务').click()
  const name = page.getByLabel('服务名称', { exact: true })
  await name.fill('Local Service A')
  for (const shortcut of ['Alt+ArrowLeft', 'Alt+Shift+ArrowLeft', 'Alt+ArrowRight']) {
    await name.press(shortcut)
    await expect(name).toBeFocused()
    await expect(name).toHaveValue('Local Service A')
  }
  await name.blur()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.locator('.home')).toBeVisible()
})

test('assistant settings, streamed replies, code copy, stop, retry, errors and encrypted restart', async () => {
  const secret = randomUUID()
  const endpoint = await loopback(secret)
  try {
    // Leave the system clipboard untouched while checking both copy actions end-to-end.
    await app.evaluate(({ clipboard }) => {
      const copies: string[] = []
      Object.assign(globalThis, { copies })
      Object.defineProperty(clipboard, 'writeText', {
        configurable: true,
        value: (text: string) => copies.push(text),
      })
    })
    const copied = () => app.evaluate(() => (globalThis as unknown as { copies: string[] }).copies)
    await btn('AI 助手').click()
    await btn('配置 AI 服务').click()
    await page.getByLabel('服务名称', { exact: true }).fill('本机测试服务')
    await page.getByLabel('模型名称', { exact: true }).fill('local-test')
    const url = page.locator('.profile-form input[type=url]')
    await url.fill('http://example.org/v1')
    await btn('测试连接').click()
    await expect(page.locator('.profile-feedback')).toContainText('HTTPS')
    await url.fill(endpoint.baseURL + '/chat/completions/')
    await expect(page.locator('#service-key')).toHaveAttribute('type', 'password')
    await page.locator('#service-key').fill(secret)
    await page.locator('.profile-form input[type=number]').first().fill('0.2')
    await page.locator('.profile-form input[type=number]').last().fill('2048')
    await btn('测试连接').click()
    await expect(page.locator('.profile-feedback')).toContainText('连接成功')
    expect(endpoint.calls).toEqual([
      {
        method: 'POST',
        url: '/v1/chat/completions',
        authenticated: true,
        body: {
          model: 'local-test',
          stream: false,
          messages: [{ role: 'user', content: 'Reply only with OK.' }],
          temperature: 0.2,
          max_tokens: 2048,
        },
      },
    ])
    await btn('保存服务').click()
    await expect(btn('打开 AI 助手')).toBeVisible()
    await expect(page.locator('#service-key')).toHaveValue('')
    const state = await page.evaluate(() => window.superBio.chat.read())
    if (['win32', 'darwin'].includes(process.platform)) expect(state.profiles[0].keyState).toBe('encrypted')
    expect(JSON.stringify(state).includes(secret)).toBe(false)
    await btn('打开 AI 助手').click()
    await nav('序列表征')
    const chat = page.getByLabel('输入消息', { exact: true })
    await chat.fill('第一条')
    await chat.press('Shift+Enter')
    await chat.pressSequentially('hello')
    await chat.press('Control+Enter')
    const last = page.locator('article.message.assistant').last()
    await expect(last).toHaveAttribute('data-state', 'done')
    await expect(last.locator('strong')).toHaveText('接收成功')
    await expect(last.locator('.hljs')).toContainText('const n = 2')
    await expect(last.locator('img,a,script')).toHaveCount(0)
    expect((await page.evaluate(() => window.superBio.read())).jobs).toHaveLength(0)
    expect(endpoint.calls[1]).toEqual({
      method: 'POST',
      url: '/v1/chat/completions',
      authenticated: true,
      body: {
        model: 'local-test',
        stream: true,
        messages: [{ role: 'user', content: '第一条\nhello' }],
        temperature: 0.2,
        max_tokens: 2048,
      },
    })
    await btn('复制代码').click()
    await expect.poll(copied).toEqual(['const n = 2'])
    await last.getByRole('button', { name: '复制消息' }).click()
    await expect.poll(async () => (await copied())[1]).toContain('**接收成功**')
    endpoint.respond('hold')
    await chat.fill('第二条')
    await chat.press('Enter')
    await expect(last).toHaveAttribute('data-state', 'streaming')
    await expect(last.locator('strong')).toHaveText('接收成功')
    await btn('停止生成').click()
    await expect(last).toHaveAttribute('data-state', 'stopped')
    expect(endpoint.calls[2].body.messages).toHaveLength(3)
    endpoint.respond('error')
    await btn('重新生成').click()
    await expect(last).toHaveAttribute('data-state', 'error')
    await expect(last).toContainText('身份验证失败')
    await expect(last).not.toContainText('do-not-display')
    endpoint.respond('reply')
    await btn('重新生成').click()
    await expect(last).toHaveAttribute('data-state', 'done')
    await expect(page.locator('article.message')).toHaveCount(4)
    expect(endpoint.calls[4].body.messages).toEqual(endpoint.calls[2].body.messages)
    await app.close()
    for (const f of ['ai-services-v1.json', 'conversations-v1.json']) {
      const text = await readFile(resolve(profile, f), 'utf8')
      expect(text.includes(secret)).toBe(false)
    }
    await start()
    await expect(btn('AI 助手')).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Control+j')
    await expect(btn('AI 助手')).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Control+j')
    await btn('历史会话').click()
    await page.locator('.thread-open').click()
    await expect(page.locator('article.message')).toHaveCount(4)
    const input = page.getByLabel('输入消息', { exact: true })
    await input.fill('重启后继续')
    await input.press('Enter')
    await expect(page.locator('article.message.assistant[data-state=done]')).toHaveCount(3)
    if (['win32', 'darwin'].includes(process.platform))
      expect(endpoint.calls.at(-1)?.authenticated).toBe(true)
    expect(endpoint.calls.at(-1)?.body.messages).toHaveLength(5)
    expect((await page.evaluate(() => window.superBio.chat.remember(false))).ok).toBe(true)
    expect(
      JSON.parse(await readFile(resolve(profile, 'conversations-v1.json'), 'utf8')).threads,
    ).toHaveLength(0)
  } finally {
    await endpoint.close()
  }
})

test('assistant switches services without carrying over drafts, handles compact windows and reopens history', async () => {
  const server = await loopback(randomUUID())
  try {
    const base = { baseURL: server.baseURL, temperature: null, maxTokens: null }
    const saved = await page.evaluate(async (draft) => {
      const one = await window.superBio.chat.save({ ...draft, name: '服务 A', model: 'first' })
      const two = await window.superBio.chat.save({ ...draft, name: '服务 B', model: 'second' })
      return one.ok && two.ok
    }, base)
    expect(saved).toBe(true)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(940, 640))
    await page.keyboard.press('Control+j')
    await expect(page.locator('aside.assistant.drawer')).toBeVisible()
    // Let the drawer's first animation frame focus the composer before moving focus to the handle.
    await expect(page.getByLabel('输入消息', { exact: true })).toBeFocused()
    const bar = page.getByRole('separator', { name: '调整对话宽度' })
    await bar.press('ArrowLeft')
    await expect(bar).toHaveAttribute('aria-valuenow', '368')
    const input = page.getByLabel('输入消息', { exact: true })
    await input.fill('仅用于 B 的问题')
    await input.press('Enter')
    await expect(page.locator('article.message.assistant[data-state=done]')).toHaveCount(1)
    await input.fill('不要带入其他对话')
    await btn('选择对话模型').click()
    await page.locator('.chat-models button').filter({ hasText: '服务 A' }).click()
    await expect(input).toHaveValue('')
    await expect(page.locator('article.message')).toHaveCount(0)
    await input.fill('仅用于 A 的问题')
    await input.press('Enter')
    await expect(page.locator('article.message.assistant[data-state=done]')).toHaveCount(1)
    expect(server.calls.map((c) => c.body.model)).toEqual(['second', 'first'])
    expect(server.calls[1].body.messages).toEqual([{ role: 'user', content: '仅用于 A 的问题' }])
    await btn('历史会话').click()
    await page.locator('.thread-open').filter({ hasText: '仅用于 B' }).click()
    await expect(btn('选择对话模型')).toContainText('服务 B')
    await expect(page.locator('.user-text')).toHaveText('仅用于 B 的问题')
    await page.keyboard.press('Escape')
    await expect(page.locator('aside.assistant')).toBeHidden()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1510, 880))
    await page.keyboard.press('Control+j')
    await expect(page.locator('aside.assistant:not(.drawer)')).toBeVisible()
    await expect(bar).toHaveAttribute('aria-valuenow', '368')
    await btn('新建对话').click()
    await expect(page.locator('.chat-empty')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => window.superBio.chat.read()).then((s) => s.threads.length))
      .toBe(2)
  } finally {
    await server.close()
  }
})

test('macOS native menus, platform label and Command shortcuts', async () => {
  test.skip(process.platform !== 'darwin')
  expect(await page.evaluate(() => window.superBio.isMac)).toBe(true)
  expect(await app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.length)).toBeGreaterThan(0)
  await expect(page.locator('.system-controls')).toHaveCount(0)
  await expect(page.locator('.search-trigger kbd')).toHaveText('⌘ K')
  await page.keyboard.press('Meta+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Meta+j')
  await expect(page.locator('aside.assistant')).toBeVisible()
  await page.keyboard.press('Meta+j')
  await expect(page.locator('aside.assistant')).toBeHidden()
  await nav('关于')
  await expect(page.locator('.about-brand')).toContainText('macOS · Apple Silicon')
  await nav('序列表征')
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('.task-heading .status')).toHaveText('运行中')
})
