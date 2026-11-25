/** AppKit traffic-light geometry and titlebar layout notifications on Electron's main thread. */
import type { EventEmitter } from 'node:events'
import type { BrowserWindow, WebContents } from 'electron'
import { DESKTOP_IPC } from './ipc.ts'
import { WINDOW_TOOLBAR_HEIGHT } from './window-chrome.ts'
import { loadAppKit } from './macos-window-chrome-native.ts'

interface Point { x: number; y: number }
interface Rect { origin: Point; size: { width: number; height: number } }
type ChromeWindow = EventEmitter & Pick<BrowserWindow, 'getNativeWindowHandle' | 'isDestroyed' | 'isFullScreen'> & {
  webContents: EventEmitter & Pick<WebContents, 'getZoomFactor' | 'isDestroyed' | 'send'>
}

/** Logical-point gap between the measured green button edge and Web navigation. */
const NAVIGATION_GAP = 10
const POSITION_TOLERANCE = 0.25

let bindings: ReturnType<typeof loadAppKit> | undefined

/**
 * Center native buttons and publish their measured trailing edge throughout the primary window's life.
 * Fullscreen buttons belong to the system titlebar and are left untouched. Native failures go to the
 * owning shell's fatal-error handler; no exception may escape an Objective-C notification callback.
 * @param window - live primary BrowserWindow, owned by Electron's main thread.
 * @param theme - appearance event source.
 * @param failed - shell-owned error reporter.
 * @returns disposer for native observations and Electron event listeners.
 */
export function installMacOSWindowChrome(window: ChromeWindow, theme: EventEmitter, failed: (error: unknown) => void): () => void {
  const native = bindings ??= loadAppKit()
  const view = native.view(window.getNativeWindowHandle())
  const webContents = window.webContents
  let disposed = false
  let applying = false
  const update = (): void => {
    if (disposed || applying || window.isDestroyed() || webContents.isDestroyed()) return
    applying = true
    try {
      if (window.isFullScreen()) { observer.setViews([view]); return }
      const owner = native.readObject(view, 'window')
      if (owner === null) return
      const content = native.readRect(view, 'bounds')
      const flipped = native.readBool(view, 'isFlipped')
      const zoom = webContents.getZoomFactor()
      const centerY = WINDOW_TOOLBAR_HEIGHT * zoom / 2
      const observed = [view]
      let trailing: number | undefined
      for (let index = 0; index < 3; index++) {
        const button = native.button(owner, index)
        if (button === null || native.readObject(button, 'window') !== owner) continue
        const parent = native.readObject(button, 'superview')
        if (parent === null) continue
        observed.push(parent, button)
        const bounds = native.readRect(button, 'bounds')
        const rect = native.convert(view, bounds, button)
        const desiredY = flipped ? centerY - rect.size.height / 2
          : content.origin.y + content.size.height - centerY - rect.size.height / 2
        const desired: Rect = { origin: { x: rect.origin.x, y: desiredY }, size: rect.size }
        const local = native.convert(parent, desired, view)
        const frame = native.readRect(button, 'frame')
        if (Math.abs(local.origin.y - frame.origin.y) > POSITION_TOLERANCE) native.move(button, local.origin)
        if (index === 2) trailing = (rect.origin.x + rect.size.width + NAVIGATION_GAP) / zoom
      }
      observer.setViews(observed)
      if (trailing !== undefined && !webContents.isDestroyed()) webContents.send(DESKTOP_IPC.windowChrome, trailing)
    } catch (error) {
      dispose()
      failed(error)
    } finally { applying = false }
  }
  const events = ['ready-to-show', 'show', 'resize', 'enter-full-screen', 'leave-full-screen', 'focus', 'blur'] as const
  const windowEvents: EventEmitter = window
  const dispose = (): void => {
    if (disposed) return
    disposed = true
    for (const event of events) windowEvents.removeListener(event, update)
    window.removeListener('closed', dispose)
    webContents.removeListener('did-finish-load', update)
    webContents.removeListener('zoom-changed', update)
    webContents.removeListener('destroyed', dispose)
    theme.removeListener('updated', update)
    observer.dispose()
  }
  const observer = native.observe(update)
  observer.setViews([view])
  for (const event of events) windowEvents.on(event, update)
  window.once('closed', dispose)
  webContents.on('did-finish-load', update)
  webContents.on('zoom-changed', update)
  webContents.once('destroyed', dispose)
  theme.on('updated', update)
  update()
  return dispose
}
