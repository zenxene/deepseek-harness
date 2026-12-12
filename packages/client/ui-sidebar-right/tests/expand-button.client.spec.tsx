// @vitest-environment jsdom
import { contextMenuHook, responsiveHooks, themeHooks } from '@deepseek-ai/dsh-client-test-runtime'
/**
 * The frame control stays available and keeps its identity through panel changes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import type { GlobalStandardProps, SessionStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { allowAllAccess } from '@deepseek-ai/dsh-client-test-runtime'
import { ExpandButton } from '../src/client/shell/ExpandButton.tsx'
import type { ExpandButtonProps } from '../src/client/shell/ExpandButton.tsx'
import { createSidebarRightStore } from '../src/client/stores.ts'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

const SESSION = 's-test' as SessionId
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const unused = (): never => { throw new Error('This isolated component does not consume framework hooks') }
const standard: GlobalStandardProps & SessionStandardProps = {
  sessionId: SESSION, useSession: unused, useProjection: unused, useConversation: unused,
  useInput: unused, useChat: unused, useTrajectory: unused,
  usePanelInfo: unused, useSessions: unused, useSessionStatus: unused,
  useSessionRetainInfo: unused, useResource: unused, useWorkspaces: unused,
  ...allowAllAccess,
  useContextMenu: contextMenuHook(),
  ...responsiveHooks(), ...themeHooks(),
  inputActions: { insertQuote: () => false, captureInsertion: unused, insertText: unused, setDraft: unused, persistDraft: unused,
    addAttachments: unused, removeAttachment: unused, pruneAttachments: unused, submit: unused },
}

/** Test-local selector hook over a framework-neutral store instance. */
function hookOf<T>(inst: { subscribe: (fn: () => void) => () => void; getSnapshot: () => T }) {
  return function useSelector<S>(sel: (s: T) => S): S {
    return sel(useSyncExternalStore(inst.subscribe, inst.getSnapshot))
  }
}

/** Mount the button over its real store and an empty shortcut catalog. */
function mountButton(shortcuts: readonly ShortcutCatalogEntry[] = []) {
  const instance = createSidebarRightStore(() => ({ kind: 'guide', title: 'Start' })).create()
  const mounted = createSnapshotStore<SessionId | undefined>(SESSION)
  const props: ExpandButtonProps = {
    ...standard,
    viewportWidth: 1280,
    useShortcuts: <T,>(selector: (entries: readonly ShortcutCatalogEntry[]) => T): T => selector(shortcuts),
    useMounted: hookOf(mounted),
    useExpanded: hookOf({
      subscribe: listener => instance.subscribe(listener),
      getSnapshot: () => instance.getSnapshot().bySession[SESSION]?.layout.expanded ?? false,
    }),
    toggleExpanded: () => { instance.actions.toggleExpanded(SESSION) },
    // Copy is the dictionary's contract; the key stands in for the translation.
    t: (key: string) => key,
  }
  const view = render(<ExpandButton {...props} />)
  const control = (): HTMLButtonElement | null => view.container.querySelector('[data-sidebar-right-control]')
  return { instance, view, control, mounted }
}

describe('ExpandButton', () => {
  it('advertises the configured expand binding', () => {
    vi.useFakeTimers()
    const { instance, control, view } = mountButton([{ id: 'sidebar.right.toggle' as never, label: 'Toggle', aliases: [],
      binding: null, keys: ['Ctrl', 'B'], aria: 'Control+B', modified: true, conflicts: [], issue: null }])
    expect(control()?.getAttribute('aria-keyshortcuts')).toBe('Control+B')
    fireEvent.pointerEnter(control()!)
    act(() => { vi.advanceTimersByTime(500) })
    const tooltip = view.getByRole('tooltip')
    expect(tooltip.textContent).toContain('chrome.expand')
    expect(Array.from(tooltip.querySelectorAll('kbd'), key => key.textContent)).toEqual(['Ctrl', 'B'])
    act(() => { instance.actions.setExpanded(SESSION, true) })
    expect(view.getByRole('tooltip').textContent).toContain('chrome.collapse')
  })
  it('offers the way in while the session has no surface yet, and asks the panel to expand', () => {
    const { instance, control } = mountButton()
    const button = control()
    if (button === null) throw new Error('expected the expand control')
    expect(button.getAttribute('aria-label')).toBe('chrome.expandAria')
    fireEvent.click(button)
    expect(instance.getSnapshot().bySession[SESSION]?.layout.expanded).toBe(true)
    expect(control()).toBe(button)
    expect(button.disabled).toBe(false)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.hasAttribute('aria-hidden')).toBe(false)
    fireEvent.click(button)
    expect(instance.getSnapshot().bySession[SESSION]?.layout.expanded).toBe(false)
    expect(control()).toBe(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    act(() => { instance.actions.setExpanded(SESSION, false) })
    expect(control()).toBe(button)
    expect(button.disabled).toBe(false)
    expect(button.hasAttribute('aria-hidden')).toBe(false)
  })

  it.each(['push', 'fullscreen'] as const)('retains the available control through %s panel opening and closing', (mode) => {
    const { instance, control } = mountButton()
    const button = control()
    if (button === null) throw new Error('expected the expand control')
    act(() => {
      instance.actions.setMode(SESSION, mode)
      instance.actions.setExpanded(SESSION, true)
    })
    expect(control()).toBe(button)
    expect(button.disabled).toBe(false)
    expect(button.hidden).toBe(false)
    expect(button.getAttribute('aria-label')).toBe('chrome.collapseAria')
    act(() => { instance.actions.setExpanded(SESSION, false) })
    expect(control()).toBe(button)
    expect(button.disabled).toBe(false)
  })

  it('retains its node when no Conversation is on screen and restores it for the selected Session', () => {
    const { control, mounted } = mountButton()
    const button = control()
    if (button === null) throw new Error('expected the resident control')
    act(() => { mounted.set(undefined) })
    expect(control()).toBe(button)
    expect(button.hidden).toBe(true)
    act(() => { mounted.set(SESSION) })
    expect(control()).toBe(button)
    expect(button.hidden).toBe(false)
  })
})
