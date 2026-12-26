import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect, firefox, webkit } from '@playwright/test'
import { renderRelease } from '../../scripts/site-release.mjs'
import site from '../../docs/site-preview.js'

// Serve only the exported files. The prefix catches accidental root-relative paths.
const folder = fileURLToPath(new URL('../../dist/site/', import.meta.url))
const prefix = '/SuperBioAgent/'
const release = JSON.parse(readFileSync(new URL('../../dist/site-release.json', import.meta.url), 'utf8'))
const repo = 'https://github.com/intellistream/SuperBioAgent'
const next = '0.1.' + (Number(release.tag.split('.')[2]) + 1)
const simulated = {
  tag: 'v' + next,
  mac: {
    bytes: 130023424,
    sha256: 'cd'.repeat(32),
    installer: repo + '/releases/download/v' + next + '/SuperBioAgent-mac-arm64.dmg',
  },
  bytes: 146800640,
  sha256: 'ab'.repeat(32),
  installer: repo + '/releases/download/v' + next + '/SuperBioAgent-' + next + '-win-x64-setup.exe',
}
const files = new Map()
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
for (const relative of readdirSync(folder, { recursive: true })) {
  if (relative === 'screenshots') continue
  const type = mime[extname(relative)]
  assert.ok(type, 'Unrecognized site file: ' + relative)
  files.set(prefix + relative.split(sep).join('/'), { type, body: readFileSync(join(folder, relative)) })
}
// Exercise a different release without touching the tested Pages artifact.
files.set(prefix + 'next.html', {
  type: mime['.html'],
  body: renderRelease(readFileSync(new URL('../../docs/index.html', import.meta.url), 'utf8'), simulated),
})
const server = createServer((req, res) => {
  const file = files.get(req.url === prefix ? prefix + 'index.html' : req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': file.type }).end(file.body)
})

async function launch() {
  const installed = existsSync(chromium.executablePath()) ? [undefined] : []
  const channels = process.env.SITE_BROWSER
    ? [process.env.SITE_BROWSER]
    : [...installed, 'chrome', 'msedge']
  let error
  for (const channel of channels) {
    try {
      const engine = channel === 'firefox' ? firefox : channel === 'webkit' ? webkit : chromium
      const browser = await engine.launch({
        channel: engine === chromium ? channel : undefined,
        headless: true,
      })
      console.log('Testing site with ' + (channel ?? 'Chromium') + ' ' + browser.version())
      return browser
    } catch (cause) {
      error = cause
    }
  }
  throw error
}

const errors = []
const desktop = { width: 1440, height: 960 }
const mobile = { width: 390, height: 844 }

async function openPage(browser, url, options = {}) {
  const page = await browser.newPage({
    viewport: desktop,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    ...options,
  })
  page.setDefaultTimeout(7000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (res) => {
    if (!res.ok()) errors.push(res.status() + ' ' + res.url())
  })
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? 'Unknown failure'
    // Changing a tab while a previous screenshot is loading cancels that image.
    if (req.resourceType() === 'image' && /ERR_ABORTED|NS_BINDING_ABORTED/.test(reason)) return
    errors.push(reason + ' ' + req.url())
  })
  await page.route('**/*', (route) => {
    const resource = new URL(route.request().url())
    if (resource.origin === new URL(url).origin) return route.continue()
    errors.push('External request: ' + resource.href)
    return route.abort()
  })
  await page.goto(url)
  // Firefox does not resolve document.fonts.ready when scripting is disabled.
  if (options.javaScriptEnabled !== false)
    await page.waitForFunction(() => document.fonts.status === 'loaded')
  return page
}

async function verifyLayout(page) {
  const overflow = await page.evaluate(() => {
    const max = document.documentElement.clientWidth
    return [...document.querySelectorAll('section,button,select,h1,h2,h3,nav,a,summary,dialog[open]')]
      .filter((el) => {
        const box = el.getBoundingClientRect()
        return (
          box.width > 0 &&
          (box.left < -1 ||
            box.right > max + 1 ||
            (el.scrollWidth > el.clientWidth + 3 && getComputedStyle(el).display !== 'inline'))
        )
      })
      .map((el) => el.id || el.outerHTML.slice(0, 96))
  })
  assert.deepEqual(overflow, [], JSON.stringify(page.viewportSize()))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
}

async function checkRelease(page, expected) {
  const { tag, bytes, sha256, installer, mac } = expected
  const downloads = page.locator('[data-mac-download]')
  await expect(downloads).toHaveCount(mac ? 2 : 0)
  await expect(page.locator('#mac-dialog')).toHaveCount(mac ? 1 : 0)
  if (mac) {
    for (const link of await downloads.all()) await expect(link).toHaveAttribute('href', mac.installer)
    await expect(page.locator('#mac-installer')).toHaveAttribute('href', mac.installer)
    await expect(page.locator('#mac-digest')).toHaveText(mac.sha256)
    await expect(page.locator('#mac-dialog .build-size')).toContainText(
      (mac.bytes / 1048576).toFixed(1) + ' MiB',
    )
    await expect(page.locator('#mac-dialog [data-release-link="macRelease"]')).toHaveAttribute(
      'href',
      mac.installer.replace(/\/download\/([^/]+)\/[^/]+$/, '/tag/$1'),
    )
  }
  const size = (bytes / 1024 ** 2).toFixed(1) + ' MiB'
  const version = tag.slice(1)
  assert.equal(
    installer,
    repo + '/releases/download/' + tag + '/SuperBioAgent-' + version + '-win-x64-setup.exe',
  )
  assert.match(sha256, /^[a-f0-9]{64}$/)
  await expect(page.locator('.update')).toContainText(tag)
  await expect(page.locator('.requirements')).toContainText(size)
  await expect(page.locator('.closing p')).toContainText(tag)
  await expect(page.locator('.closing p')).toContainText(size)
  await expect(page.locator('#download-title')).toContainText(tag)
  await expect(page.locator('#download-dialog .build-size')).toContainText(size)
  await expect(page.locator('#digest')).toHaveText(sha256)
  await expect(page.locator('[data-download], #installer')).toHaveCount(3)
  for (const link of await page.locator('[data-download], #installer').all())
    await expect(link).toHaveAttribute('href', installer)
  for (const [field, count, path] of [
    ['release', 3, '/releases/tag/' + tag],
    ['guide', 3, '/blob/' + tag + '/docs/SuperBioAgent-Quickstart.zh-CN.md'],
    ['example', 1, '/releases/download/' + tag + '/rna-lab.sba-model.json'],
    ['tasks', 1, '/tree/' + tag + '/src/renderer/src/tasks'],
    ['provider', 1, '/blob/' + tag + '/src/main/providers/analysis.ts'],
    ['upstream', 2, '/blob/' + tag + '/docs/UPSTREAM.zh-CN.md'],
  ]) {
    const links = page.locator('[data-release-link="' + field + '"]')
    await expect(links).toHaveCount(count)
    for (const link of await links.all()) await expect(link).toHaveAttribute('href', repo + path)
  }
}

async function checkDesktop(page) {
  const el = (selector) => page.locator(selector)
  await verifyLayout(page)
  await checkRelease(page, release)
  await expect(el('h1')).toHaveText('SuperBioAgent')
  await expect(el('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(el('html')).toHaveAttribute('data-theme', 'light')
  await expect(el('#site-nav [aria-current]')).toHaveAttribute('href', '#overview')
  const issues = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
    const broken = Array.from(document.querySelectorAll('[href^="#"]')).filter(
      (el) => !document.getElementById(el.getAttribute('href').slice(1)),
    )
    const unnamed = Array.from(document.querySelectorAll('button,a,select')).filter(
      (el) => !el.getAttribute('aria-label') && !el.textContent.trim(),
    )
    return [ids.length - new Set(ids).size, broken.length, unnamed.map((el) => el.id)]
  })
  assert.deepEqual(issues, [0, 0, []])
  const links = await el('a[href^="https:"]').evaluateAll((nodes) => nodes.map((el) => el.href))
  for (const link of links) assert.equal(new URL(link).host, 'github.com')
  for (const path of [
    'intellistream/SuperBioAgent',
    'vLLM-HUST/scientist-lightweight-vllm',
    'intellistream',
    'ShuhaoZhangTony',
    'Remygred',
    'Justin-75',
    'Zixuan-0769',
    'XinYanLi-0725',
    'healer-positive',
    'KimmoZAG',
  ]) {
    assert.ok(links.includes('https://github.com/' + path), path)
  }
  await el('#site-nav a[href="#desktop"]').click()
  await expect(el('#site-nav [aria-current]')).toHaveAttribute('href', '#desktop')
  const tools = el('.task-choice [role=tab]')
  await expect(tools).toHaveCount(9)
  for (const tool of await tools.all()) {
    await tool.click()
    const key = await tool.getAttribute('data-shot')
    await expect(tool).toHaveAttribute('aria-selected', 'true')
    await expect(el('#tool-picker')).toHaveValue(key)
    await expect(el('#tool-model')).toHaveText(await tool.getAttribute('data-model'))
    await expect(el('#tool-shot')).toHaveAttribute('src', 'screenshots/' + key + '.png')
    await el('#tool-shot').evaluate((img) => img.decode())
  }
  await page.keyboard.press('ArrowDown')
  await expect(el('#tool-vectors')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(el('#tool-benchmark')).toBeFocused()
  await el('#zoom-tool').click()
  await expect(el('#count')).toHaveText('9 / 9')
  await el('#next').click()
  await expect(el('#count')).toHaveText('1 / 9')
  await el('#big-shot').evaluate((img) => img.decode())
  await el('#magnify').click()
  assert.ok(await el('.view-stage').evaluate((s) => s.scrollWidth > s.clientWidth && s.scrollTop > 0))
  await el('#magnify').click()
  await page.keyboard.press('Escape')
  await expect(el('#zoom-tool')).toBeFocused()
  for (const [key, i] of [
    ['host', 0],
    ['local', 1],
    ['chat', 2],
  ]) {
    await el('#path-' + key).click()
    await expect(el('.pathway:visible')).toHaveCount(1)
    await expect(el('#flow-' + key)).toBeVisible()
    await expect(el('.route-switch button').nth(i)).toHaveAttribute('aria-selected', 'true')
  }
  await page.keyboard.press('ArrowRight')
  await expect(el('#path-host')).toBeFocused()
  await el('#architecture summary').click()
  await expect(el('.layers a')).toHaveCount(3)
  for (const question of await el('.questions summary').all()) {
    await question.click()
    await expect(question.locator('..').locator('div')).toBeVisible()
  }
  await el('#language').click()
  await el('#theme').click()
  await checkRelease(page, release)
  await expect(el('.tagline')).toHaveText('A bioinformatics workbench')
  await expect(el('#download-dialog .notice')).toContainText('directly from GitHub')
  await expect(el('#tool-detail')).toHaveText(await el('#tool-benchmark').getAttribute('data-info-en'))
  await expect(el('#theme')).toHaveAccessibleName('Switch to light mode')
  await verifyLayout(page)
  await page.reload()
  await expect(el('html')).toHaveAttribute('lang', 'en')
  await expect(el('html')).toHaveAttribute('data-theme', 'dark')
  await el('#language').click()
  await expect(el('.tagline')).toHaveText('生物信息学分析工作台')
  await el('.back-up').click()
  await expect(el('#site-nav [aria-current]')).toHaveAttribute('href', '#overview')
}

async function checkDialogs(page) {
  const el = (selector) => page.locator(selector)
  await el('#tour-launch').click()
  await expect(el('#autoplay')).toHaveAccessibleName('播放')
  for (const [index, shot] of [
    'workbench',
    'models',
    'embedding',
    'workflow',
    'vectors',
    'chat',
  ].entries()) {
    await expect(el('#count')).toHaveText(index + 1 + ' / 6')
    await expect(el('#big-shot')).toHaveAttribute('src', 'screenshots/' + shot + '.png')
    await el('#big-shot').evaluate((image) => image.decode())
    await page.keyboard.press('ArrowRight')
  }
  await expect(el('#count')).toHaveText('1 / 6')
  await el('#viewer [data-close]').click()
  for (const button of await el('[data-tour]').all()) {
    const start = Number(await button.getAttribute('data-tour'))
    await button.click()
    await expect(el('#count')).toHaveText(start + 1 + ' / 6')
    await page.mouse.click(2, 2)
    await expect(el('#viewer')).not.toBeVisible()
  }

  // Exercise copy and manual selection without touching the user's clipboard.
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    }),
  )
  const { sha256: digest, installer } = release
  for (const link of await el('[data-download]').all()) {
    await expect(link).toHaveAttribute('href', installer)
    await link.click()
    await expect(el('#download-dialog')).toBeVisible()
    await expect(el('#installer')).toHaveAttribute('href', installer)
    await expect(el('#download-dialog .notice')).toContainText('直接下载')
    await expect(el('#digest')).toHaveText(digest)
    await el('#copy').click()
    assert.equal(await page.evaluate(() => window.copied), digest)
    await page.keyboard.press('Escape')
  }
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await el('[data-download]').first().click()
  await el('#copy').click()
  assert.equal(await page.evaluate(() => window.getSelection().toString()), digest)
  await el('#download-dialog [data-close]').click()
}

async function checkCompact(page) {
  const el = (selector) => page.locator(selector)
  const menu = el('#nav-toggle')
  await menu.click()
  await expect(el('#site-nav')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await el('#site-nav a[href="#desktop"]').click()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await el('#tool-picker').selectOption('vectors')
  await el('#tool-prev').click()
  await expect(el('#tool-picker')).toHaveValue('benchmark')
  await el('#tool-next').click()
  await expect(el('#tool-model')).toHaveText('RNA-FM')
  await el('#language').click()
  await expect(el('#tool-picker option:checked')).toHaveText('Sequence embedding')
  await el('#zoom-tool').click()
  const image = el('#big-shot')
  await image.evaluate((img) => img.decode())
  const { x, y, width, height } = await image.boundingBox()
  await page.mouse.move(x + width * 0.85, y + height * 0.5)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.25, y + height * 0.5, { steps: 7 })
  await page.mouse.up()
  await expect(el('#count')).toHaveText('2 / 9')
  await expect(el('#viewer')).toHaveAttribute('data-zoom', 'false')
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.querySelectorAll('details').forEach((el) => (el.open = true)))
  for (const width of [320, 360, 390, 430, 600, 760, 768, 820, 1024, 1080, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 })
    await verifyLayout(page)
    await el('#language').click()
    await verifyLayout(page)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await el('[data-download]').first().click()
  await verifyLayout(page)
  await page.keyboard.press('Escape')
  await el('#tour-launch').click()
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await verifyLayout(page)
    await expect(el('#next')).toBeInViewport()
  }
}

const browser = await launch()
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + prefix
  const main = await openPage(browser, base)
  await checkDesktop(main)
  await checkDialogs(main)
  await main.close()

  const compact = await openPage(browser, base, { viewport: mobile, colorScheme: 'dark', hasTouch: true })
  await checkCompact(compact)
  await compact.close()

  const direct = new URL('../../docs/index.html', import.meta.url).href
  const local = await openPage(browser, direct, { offline: true, reducedMotion: 'no-preference' })
  await checkRelease(local, site.preview)
  await local.locator('#tour-launch').click()
  await expect(local.locator('#autoplay')).toHaveAccessibleName('暂停')
  await expect(local.locator('#count')).toHaveText('2 / 6', { timeout: 9000 })
  await local.locator('#autoplay').click()
  await expect(local.locator('#autoplay')).toHaveAccessibleName('播放')
  await local.close()

  const basic = await openPage(browser, base, { javaScriptEnabled: false, viewport: mobile })
  await checkRelease(basic, release)
  await expect(basic.locator('.static-tools a')).toHaveCount(9)
  await expect(basic.locator('.pathway:visible')).toHaveCount(3)
  await expect(basic.locator('.hero-actions [data-download]')).toBeVisible()
  await verifyLayout(basic)
  await basic.close()
  const future = await openPage(browser, base + 'next.html')
  await checkRelease(future, simulated)
  await future.locator('#language').click()
  await checkRelease(future, simulated)
  await future.locator('[data-download]').first().click()
  await future.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    }),
  )
  await future.locator('#copy').click()
  assert.equal(await future.evaluate(() => window.copied), simulated.sha256)
  await future.keyboard.press('Escape')
  for (const link of await future.locator('[data-mac-download]').all()) {
    await link.click()
    await expect(future.locator('#mac-dialog')).toBeVisible()
    await expect(future.locator('#mac-dialog .notice')).toContainText('Apple Silicon')
    await future.locator('#mac-copy').click()
    assert.equal(await future.evaluate(() => window.copied), simulated.mac.sha256)
    await future.keyboard.press('Escape')
  }
  for (const width of [320, 375, 390, 430, 768, 820, 1024, 1280, 1440]) {
    await future.setViewportSize({ width, height: 820 })
    await verifyLayout(future)
    await future.locator('#language').click()
    await verifyLayout(future)
  }
  await future.close()
  const plain = await openPage(browser, base + 'next.html', { javaScriptEnabled: false })
  await checkRelease(plain, simulated)
  await plain.close()
  assert.deepEqual(errors, [])
  console.log(
    'Passed site checks for navigation, screenshots, architecture, links, downloads, localization, responsive layout, offline and script-free viewing.',
  )
} finally {
  await browser.close()
  server.close()
}
