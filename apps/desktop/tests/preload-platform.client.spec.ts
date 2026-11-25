// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { DESKTOP_IPC } from '../src/ipc.ts'
import { syncWindowFullscreen } from '../src/preload-platform.ts'

const on = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ ipcRenderer: { on } }))

afterEach(() => {
  delete document.documentElement.dataset.fullscreen
  document.documentElement.style.removeProperty('--dsh-native-navigation-leading')
  vi.restoreAllMocks()
  on.mockClear()
})

it.each(['linux'] as const)('subscribes no fullscreen channel on %s', (platform) => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue(platform)
  syncWindowFullscreen()
  expect(on).not.toHaveBeenCalled()
})

it.each(['darwin', 'win32'] as const)('mirrors the sent fullscreen state onto html[data-fullscreen] on %s', (platform) => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue(platform)
  syncWindowFullscreen()
  expect(on).toHaveBeenCalledWith(DESKTOP_IPC.windowFullscreen, expect.any(Function))
  const handler = on.mock.calls[0]?.[1] as (event: unknown, fullscreen: boolean) => void
  handler({}, true)
  expect(document.documentElement.dataset.fullscreen).toBe('true')
  handler({}, false)
  expect(document.documentElement.dataset.fullscreen).toBeUndefined()
  // A repeated windowed report stays a no-op rather than toggling the flag.
  handler({}, false)
  expect(document.documentElement.dataset.fullscreen).toBeUndefined()
})

it('updates macOS navigation from measured native geometry and rejects invalid IPC values', () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
  syncWindowFullscreen()
  const handler = on.mock.calls.find(([channel]) => channel === DESKTOP_IPC.windowChrome)![1] as (event: unknown, leading: number) => void
  handler({}, 94.5)
  expect(document.documentElement.style.getPropertyValue('--dsh-native-navigation-leading')).toBe('94.5px')
  handler({}, 80)
  for (const invalid of [NaN, Infinity, -1]) handler({}, invalid)
  expect(document.documentElement.style.getPropertyValue('--dsh-native-navigation-leading')).toBe('80px')
})
