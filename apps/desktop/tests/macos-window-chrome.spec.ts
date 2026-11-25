import { EventEmitter } from 'node:events'
import { beforeEach, expect, it, vi } from 'vitest'
import { installMacOSWindowChrome } from '../src/macos-window-chrome.ts'
import { DESKTOP_IPC } from '../src/ipc.ts'

const native = vi.hoisted(() => ({
  view: vi.fn(() => 1n), readObject: vi.fn(), readRect: vi.fn(), readBool: vi.fn(), button: vi.fn(),
  convert: vi.fn(), move: vi.fn(), observe: vi.fn(), setViews: vi.fn(), dispose: vi.fn(),
}))
vi.mock('../src/macos-window-chrome-native.ts', () => ({ loadAppKit: () => native }))

let onLayout: () => void
let fullScreen: boolean
let foreignButtons: boolean
let greenX: number
let frameY: number
let geometryFailure: boolean
let zoom: number
let flipped: boolean
const rectangle = (x: number, y: number, width = 14, height = 16) => ({ origin: { x, y }, size: { width, height } })

beforeEach(() => {
  vi.clearAllMocks()
  fullScreen = false; foreignButtons = false; greenX = 56; frameY = 5; geometryFailure = false; zoom = 1; flipped = true
  native.observe.mockImplementation((handler: () => void) => {
    onLayout = handler
    return { setViews: native.setViews, dispose: native.dispose }
  })
  native.readObject.mockImplementation((node: bigint, key: string) => key === 'superview' ? 3n
    : node === 1n || !foreignButtons ? 2n : 99n)
  native.readRect.mockImplementation((node: bigint, key: string) => {
    if (geometryFailure) throw new Error('native view unavailable')
    if (node === 1n) return rectangle(0, 0, 1280, 820)
    return key === 'frame' ? rectangle(16, frameY) : rectangle(0, 0)
  })
  native.readBool.mockImplementation(() => flipped)
  native.button.mockImplementation((_owner: bigint, index: number) => BigInt(index + 4))
  native.convert.mockImplementation((destination: bigint, rect: ReturnType<typeof rectangle>, source: bigint) => {
    if (destination === 3n) return rect
    return rectangle(source === 6n ? greenX : 16, frameY)
  })
})

function open() {
  const webContents = Object.assign(new EventEmitter(), { getZoomFactor: () => zoom, isDestroyed: () => false, send: vi.fn() })
  const window = Object.assign(new EventEmitter(), {
    getNativeWindowHandle: () => Buffer.alloc(8), isDestroyed: () => false, isFullScreen: () => fullScreen, webContents,
  })
  const theme = new EventEmitter()
  const failed = vi.fn()
  // Native measurements use the mock above; this fixture supplies only the shell's lifecycle subset.
  const dispose = installMacOSWindowChrome(window, theme, failed)
  return { window, theme, webContents, failed, dispose }
}

it('measures the trailing edge, corrects vertical drift, and follows native layout changes', () => {
  const { webContents, dispose } = open()
  expect(native.move).toHaveBeenCalledWith(4n, { x: 16, y: 15 })
  expect(webContents.send).toHaveBeenLastCalledWith(DESKTOP_IPC.windowChrome, 80)
  greenX = 72
  onLayout()
  expect(webContents.send).toHaveBeenLastCalledWith(DESKTOP_IPC.windowChrome, 96)
  expect(native.setViews).toHaveBeenLastCalledWith([1n, 3n, 4n, 3n, 5n, 3n, 6n])
  dispose()
})

it('respects flipped coordinates and ignores corrections inside a quarter point', () => {
  frameY = 15.2
  const { window, dispose } = open()
  expect(native.move).not.toHaveBeenCalled()
  flipped = false
  window.emit('resize')
  expect(native.move).toHaveBeenCalledWith(4n, { x: 16, y: 789 })
  dispose()
})

it('leaves fullscreen and foreign titlebar buttons alone, then restores measured placement', () => {
  const { window, webContents, dispose } = open()
  native.move.mockClear(); webContents.send.mockClear()
  fullScreen = true
  window.emit('enter-full-screen')
  expect(native.setViews).toHaveBeenLastCalledWith([1n])
  expect(native.move).not.toHaveBeenCalled()
  expect(webContents.send).not.toHaveBeenCalled()
  fullScreen = false; foreignButtons = true
  window.emit('leave-full-screen')
  expect(native.move).not.toHaveBeenCalled()
  foreignButtons = false
  window.emit('focus')
  expect(webContents.send).toHaveBeenLastCalledWith(DESKTOP_IPC.windowChrome, 80)
  dispose()
})

it.each(['closed', 'destroyed'])('reapplies geometry and releases observers when the owner emits %s', (event) => {
  const { window, theme, webContents } = open()
  for (const event of ['show', 'resize', 'focus', 'blur']) window.emit(event)
  theme.emit('updated')
  webContents.emit('did-finish-load')
  zoom = 2
  webContents.emit('zoom-changed')
  expect(webContents.send).toHaveBeenLastCalledWith(DESKTOP_IPC.windowChrome, 40)
  expect(native.move).toHaveBeenLastCalledWith(6n, { x: 56, y: 38 })
  Object.defineProperty(window, 'webContents', { get: () => { throw new Error('Object has been destroyed') } })
  expect(() => { (event === 'closed' ? window : webContents).emit(event) }).not.toThrow()
  window.emit('closed'); webContents.emit('destroyed')
  expect(native.dispose).toHaveBeenCalledOnce()
  expect(theme.listenerCount('updated')).toBe(0)
  expect(webContents.listenerCount('did-finish-load')).toBe(0)
  expect(webContents.listenerCount('zoom-changed')).toBe(0)
  expect(webContents.listenerCount('destroyed')).toBe(0)
  webContents.send.mockClear()
  onLayout(); window.emit('resize'); theme.emit('updated')
  expect(webContents.send).not.toHaveBeenCalled()
})

it('contains native callback failures, disposes observers, and reports to the shell once', () => {
  const { failed, window } = open()
  geometryFailure = true
  expect(() => { onLayout() }).not.toThrow()
  expect(failed).toHaveBeenCalledExactlyOnceWith(new Error('native view unavailable'))
  expect(native.dispose).toHaveBeenCalledOnce()
  onLayout(); window.emit('resize')
  expect(failed).toHaveBeenCalledOnce()
})
