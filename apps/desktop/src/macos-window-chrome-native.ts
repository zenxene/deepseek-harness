/** Objective-C ABI bindings for the macOS primary window's traffic lights. */
import { createRequire } from 'node:module'
import type Koffi from 'koffi'
import type { TypeObject } from 'koffi'

interface Point { x: number; y: number }
interface Rect { origin: Point; size: { width: number; height: number } }
type Pointer = bigint

/**
 * Load AppKit's main-thread geometry calls and owned view notifications.
 * @returns cached native operations; callers keep their Electron window alive until disposal.
 */
export function loadAppKit() {
  // Load the native dependency only in the macOS main process, never in a sandboxed preload.
  const koffi = createRequire(import.meta.url)('koffi') as typeof Koffi
  const objc = koffi.load('/usr/lib/libobjc.A.dylib')
  const selector = objc.func('void *sel_registerName(const char *name)')
  const objectClass = objc.func('void *object_getClass(void *object)')
  const getClass = objc.func('void *objc_getClass(const char *name)')
  const method = objc.func('void *class_getInstanceMethod(void *cls, void *selector)')
  const implementation = objc.func('void *method_getImplementation(void *method)')
  const allocateClass = objc.func('void *objc_allocateClassPair(void *superclass, const char *name, size_t bytes)')
  const addMethod = objc.func('bool class_addMethod(void *cls, void *selector, void *implementation, const char *types)')
  const registerClass = objc.func('void objc_registerClassPair(void *cls)')
  const point = koffi.struct({ x: 'double', y: 'double' })
  const size = koffi.struct({ width: 'double', height: 'double' })
  const rect = koffi.struct({ origin: point, size })
  const prototype = (result: string | TypeObject, args: (string | TypeObject)[] = []) =>
    koffi.proto(result, ['void *', 'void *', ...args])
  const object = prototype('void *')
  const boolean = prototype('bool')
  const getRect = prototype(rect)
  const convertRect = prototype(rect, [rect, 'void *'])
  const setPoint = prototype('void', [point])
  const setBool = prototype('void', ['bool'])
  const getButton = prototype('void *', ['uintptr_t'])
  const string = prototype('void *', ['const char *'])
  const observe = prototype('void', ['void *', 'void *', 'void *', 'void *'])
  const remove = prototype('void', ['void *'])
  const removeView = prototype('void', ['void *', 'void *', 'void *'])
  const voidMethod = prototype('void')
  const notification = prototype('void', ['void *'])
  const selectors = new Map<string, Pointer>()
  const call = (self: Pointer, name: string, signature: TypeObject, ...args: unknown[]): unknown => {
    let key = selectors.get(name)
    if (key === undefined) { key = selector(name) as Pointer; selectors.set(name, key) }
    const target = method(objectClass(self), key) as Pointer | null
    if (target === null) throw new Error(`AppKit window chrome: unavailable selector ${name}`)
    // Calling the typed IMP lets Koffi select the x64/arm64 structure-return ABI.
    return koffi.call(implementation(target), signature, self, key, ...args)
  }
  const readObject = (self: Pointer, name: string) => call(self, name, object) as Pointer | null
  const requireObject = (self: Pointer, name: string): Pointer => {
    const value = readObject(self, name)
    if (value === null) throw new Error(`AppKit window chrome: ${name} returned no object`)
    return value
  }
  const readRect = (self: Pointer, name: string) => call(self, name, getRect) as Rect
  const readBool = (self: Pointer, name: string) => call(self, name, boolean) as boolean
  const listeners = new Map<Pointer, () => void>()
  const observerClass = allocateClass(getClass('NSObject'), 'DSHWindowChromeLayoutObserver', 0) as Pointer | null
  if (observerClass === null) throw new Error('AppKit window chrome: observer class already exists')
  // The Objective-C class retains its IMP for the process lifetime; each window releases its observer.
  const callback = koffi.register((self: Pointer) => { listeners.get(self)?.() }, koffi.pointer(notification))
  const callbackSelector = selector('dshWindowChromeLayoutChanged:') as Pointer
  if (!addMethod(observerClass, callbackSelector, callback, 'v@:@')) throw new Error('AppKit window chrome: observer method unavailable')
  registerClass(observerClass)
  const center = requireObject(getClass('NSNotificationCenter') as Pointer, 'defaultCenter')
  // Native names outlive each window and the autorelease pool that created the bindings.
  const notificationNames = ['NSViewFrameDidChangeNotification', 'NSViewBoundsDidChangeNotification'].map((name) => {
    const value = call(getClass('NSString') as Pointer, 'stringWithUTF8String:', string, name) as Pointer
    return requireObject(value, 'retain')
  })

  return {
    view: (handle: Buffer) => koffi.decode(handle, 'void *') as Pointer,
    readObject, readRect, readBool,
    button: (window: Pointer, index: number) => call(window, 'standardWindowButton:', getButton, index) as Pointer | null,
    convert: (view: Pointer, value: Rect, from: Pointer) => call(view, 'convertRect:fromView:', convertRect, value, from) as Rect,
    move: (view: Pointer, origin: Point) => { call(view, 'setFrameOrigin:', setPoint, origin) },
    observe(changed: () => void) {
      const observer = requireObject(requireObject(observerClass, 'alloc'), 'init')
      listeners.set(observer, changed)
      const watched = new Set<Pointer>()
      return {
        setViews(views: Pointer[]) {
          const current = new Set(views)
          for (const previous of watched) {
            if (current.has(previous)) continue
            call(center, 'removeObserver:name:object:', removeView, observer, null, previous)
            watched.delete(previous)
          }
          for (const view of current) {
            if (watched.has(view)) continue
            watched.add(view)
            call(view, 'setPostsFrameChangedNotifications:', setBool, true)
            call(view, 'setPostsBoundsChangedNotifications:', setBool, true)
            for (const name of notificationNames) {
              call(center, 'addObserver:selector:name:object:', observe, observer, callbackSelector, name, view)
            }
          }
        },
        dispose() {
          call(center, 'removeObserver:', remove, observer)
          listeners.delete(observer)
          call(observer, 'release', voidMethod)
          watched.clear()
        },
      }
    },
  }
}
