import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const script = resolve('scripts/check-structure.mjs')
const approved = ['.agent', 'src', 'src/ui']

function check(contents) {
  const parent = resolve('test-results')
  mkdirSync(parent, { recursive: true })
  const root = mkdtempDisposableSync(join(parent, 'structure-'))
  try {
    // Exercise the CLI without AGENTS.md or any real project files.
    for (const dir of ['.agent', 'src/ui', 'dist/site', 'node_modules/tool']) {
      mkdirSync(join(root.path, dir), { recursive: true })
      writeFileSync(join(root.path, dir, 'file.txt'), 'fixture')
    }
    if (contents !== undefined) writeFileSync(join(root.path, '.agent/directories.json'), contents)
    return spawnSync(process.execPath, [script], { cwd: root.path, encoding: 'utf8', windowsHide: true })
  } finally {
    root.remove()
  }
}

describe('Repository directory manifest', () => {
  it('reads only the JSON list and ignores generated output and dependencies', () => {
    const result = check(JSON.stringify(approved))
    expect(result.status, result.stderr).toBe(0)
  })

  it('reports both sides of an unapproved directory rename', () => {
    const result = check(JSON.stringify(['.agent', 'src', 'src/old']))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('src/ui')
    expect(result.stderr).toContain('src/old')
  })

  it.each([
    ['missing file', undefined],
    ['malformed JSON', '['],
    ['wrong shape', '{}'],
    ['empty list', '[]'],
    ['duplicate', JSON.stringify([...approved, 'src'])],
    ['non-string', JSON.stringify([...approved, null])],
    ['parent traversal', '["../outside"]'],
    ['absolute path', '["C:/outside"]'],
    ['backslash', JSON.stringify(['src\\ui'])],
  ])('rejects an invalid manifest (%s)', (_, contents) => {
    const result = check(contents)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('.agent/directories.json')
  })
})
