import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each([true, false])('keeps Control and scopes Command to macOS (isMac=%s)', async (isMac) => {
  vi.stubGlobal('window', { superBio: { isMac } })
  const { commandKey, modifier } = await import('../../src/renderer/src/app/state')
  const pressed = (ctrlKey: boolean, metaKey: boolean) => commandKey({ ctrlKey, metaKey } as KeyboardEvent)
  expect(pressed(false, false)).toBe(false)
  expect(pressed(true, false)).toBe(true)
  expect(pressed(false, true)).toBe(isMac)
  expect(modifier).toBe(isMac ? '⌘' : 'Ctrl')
})
