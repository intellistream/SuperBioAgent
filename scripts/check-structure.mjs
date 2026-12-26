import { readFileSync, readdirSync } from 'node:fs'
import { posix, win32 } from 'node:path'

const manifest = '.agent/directories.json'
let entries
try {
  entries = JSON.parse(readFileSync(manifest, 'utf8'))
} catch (cause) {
  const message = cause instanceof SyntaxError ? '无法解析' : '无法读取'
  throw new Error(`${message}目录清单 ${manifest}`, { cause })
}
if (!Array.isArray(entries) || !entries.length) throw new Error(`${manifest} 必须是非空目录数组`)
const allowed = new Set()
for (const dir of entries) {
  if (
    typeof dir !== 'string' ||
    win32.isAbsolute(dir) ||
    dir.includes('\\') ||
    dir.split('/').some((part) => !part.trim() || part === '.' || part === '..')
  ) {
    throw new Error(`${manifest} 包含无效的相对目录路径 ${JSON.stringify(dir)}`)
  }
  if (allowed.has(dir)) throw new Error(`${manifest} 包含重复目录 ${dir}`)
  allowed.add(dir)
}

const ignored = new Set([
  '.git',
  '.vscode',
  '.idea',
  'node_modules',
  'release',
  'out',
  'dist',
  'coverage',
  'test-results',
  'playwright-report',
])
const actual = new Set()
function visit(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || (dir === '.' && ignored.has(e.name))) continue
    const item = posix.join(dir, e.name)
    if (!readdirSync(item).length && !allowed.has(item)) continue
    actual.add(item)
    if (allowed.has(item)) visit(item)
  }
}
visit('.')
const added = [...actual].filter((p) => !allowed.has(p))
const missing = [...allowed].filter((p) => !actual.has(p))
if (added.length || missing.length) {
  console.error(`目录与 ${manifest} 不一致。请核对人类批准的变更范围。`, { added, missing })
  process.exitCode = 1
} else console.log('目录清单匹配，共 ' + allowed.size + ' 个目录')
