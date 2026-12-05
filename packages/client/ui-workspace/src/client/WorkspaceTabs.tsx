/** Workspace switcher and the visible window of its open Session tabs. */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import {
  IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconNewChatOutlineRegular,
  IconPlusOutlineRegular, Menu, type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { ArchiveSessionRowButton } from './session-actions/ArchiveSession.tsx'
import { PinSessionRowButton } from './session-actions/PinSession.tsx'
import type { ToolbarProps } from './WorkspaceToolbar.tsx'
import type { WorkspaceNavigation, WorkspaceTarget } from './stores.ts'
import css from './WorkspaceToolbar.module.css'

const MAX_SESSION_TABS = 5
// The width includes the compact hover actions and one visible title segment.
const TAB_SLOT_WIDTH = 108

type TabActions = Pick<ToolbarProps,
  'archiveSession' | 'unarchiveSession' | 'pinSession' | 'unpinSession' | 'requestSessionRename'
  | 'useArchived' | 'usePinned' | 'useSessionAccess' | 'useContextMenuTarget' | 'renderFactorySlot' | 't'>

type TabsProps = ToolbarProps & {
  host: string
  navigation: WorkspaceNavigation | undefined
  workspaces: readonly WorkspaceView[]
  current: WorkspaceTarget
  currentSession: SessionId | undefined
  displayedSession: SessionId | undefined
  list: SessionListState
}

function sessionLabel(session: SessionSummary, t: ToolbarProps['t']): string {
  return session.title?.trim() || t(session.blank ? 'session.new' : 'session.untitled')
}

function SessionTab({
  session, selected, select, close, move, ...actions
}: TabActions & {
  session: SessionSummary
  selected: boolean
  select: () => void
  close: () => void
  move: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const { t, useSessionAccess, useContextMenuTarget, requestSessionRename, renderFactorySlot } = actions
  const sessionId = session.id
  const label = sessionLabel(session, t)
  const renamable = useSessionAccess(sessionId, 'session/rename')
  const menuOpen = useContextMenuTarget(target => target?.kind === 'session' && target.value.sessionId === sessionId)
  const rename = () => { requestSessionRename(sessionId, label) }
  return <div className={css.sessionTab} data-selected={selected || undefined} data-action-open={menuOpen || undefined}>
    <button type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1}
      className={css.tabTitle} title={label} onClick={select} onDoubleClick={renamable ? rename : undefined}
      onKeyDown={(event) => {
        if (event.key === 'F2' && renamable) { event.preventDefault(); rename() }
        else move(event)
      }}>
      <span>{label}</span>
    </button>
    <div className={css.tabActions}>
      {renderFactorySlot('contextMenu.button', {
        target: { kind: 'session', value: { sessionId, displayTitle: label } },
        label: t('actions.session.aria', { name: label }), className: css.action,
      })}
      <ArchiveSessionRowButton {...actions} sessionId={sessionId} className={css.action} />
      <PinSessionRowButton {...actions} sessionId={sessionId} className={css.action} />
      <button type="button" className={css.action} aria-label={t('navigation.closeSession', { name: label })} onClick={close}>
        <IconCloseOutlineRegular size={12} />
      </button>
    </div>
  </div>
}

function visibleStart(orderLength: number, limit: number, current: number, previous: number): number {
  const start = Math.min(previous, Math.max(0, orderLength - limit))
  if (current < 0) return start
  return Math.max(current - limit + 1, Math.min(start, current))
}

/**
 * Present one Workspace and its active Session strip using the same navigation state.
 * @param props - injected actions and the current Host's navigation and catalog.
 * @returns the Toolbar tabs controls.
 */
export function WorkspaceTabs(props: TabsProps) {
  const {
    host, navigation, workspaces, current, currentSession, displayedSession, list, actions, browse, openSessionTab, closeSessionTab,
    startSessionTab, requestWorkspaceRename, canRestoreSession, useWorkspaces, useWorkspaceAccess,
    useContextMenuTarget, renderFactorySlot, unarchiveSession, t,
  } = props
  const [menu, setMenu] = useState<'browse' | 'picker' | null>(null)
  const picker = useRef<HTMLButtonElement>(null)
  const switcher = useRef<HTMLButtonElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [limit, setLimit] = useState(1)
  const [tabWindow, setTabWindow] = useState({ account: current, start: 0 })
  const returnToStrip = useRef(false)
  const workspace = workspaces.find(item => item.workspaceId === current)
  const titleOf = (item?: WorkspaceView) => item === undefined ? t('group.ungrouped')
    : workspaceDisplayTitle(item.title, t('workspace.defaultName'))
  const title = titleOf(workspace)
  const menuOpen = useContextMenuTarget(target => target?.kind === 'workspace' && target.value.workspaceId === current)
  const archived = new Set(useWorkspaces(state => state.archivedSessionIds))
  const pinnedIds = useWorkspaces(state => state.pinnedSessionIds)
  const assigned = new Set(workspaces.flatMap(item => item.sessionIds))
  const belongs = (id: SessionId, target?: WorkspaceView) => target === undefined
    ? !assigned.has(id) : target.sessionIds.includes(id)
  const order = (navigation?.sessionTabs?.[current ?? ''] ?? []).filter(id =>
    list.byId[id] !== undefined && list.byId[id]?.origin !== 'subagent' && !archived.has(id) && belongs(id, workspace))
  if (currentSession !== undefined && !order.includes(currentSession)
    && !archived.has(currentSession) && belongs(currentSession, workspace)) order.push(currentSession)
  const activeIndex = currentSession === undefined ? -1 : order.indexOf(currentSession)
  // A temporary width change can reveal a different slice without changing the full strip's anchor.
  const first = visibleStart(order.length, MAX_SESSION_TABS, activeIndex, current === tabWindow.account ? tabWindow.start : 0)
  if (first !== tabWindow.start || current !== tabWindow.account) setTabWindow({ account: current, start: first })
  const start = visibleStart(order.length, limit, activeIndex, first)
  const visible = order.slice(start, start + limit)
  useLayoutEffect(() => {
    const el = strip.current
    if (el === null) return
    const measure = () => { setLimit(Math.max(1, Math.min(MAX_SESSION_TABS, Math.floor(el.clientWidth / TAB_SLOT_WIDTH)))) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => { observer.disconnect() }
  }, [])
  useLayoutEffect(() => {
    if (!returnToStrip.current) return
    returnToStrip.current = false
    const tab = strip.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
    const target = tab ?? switcher.current
    target?.focus({ preventScroll: true })
  }, [order.length, currentSession])
  const choose = (target: WorkspaceTarget) => { setMenu(null); browse(target) }
  const closeWorkspace = (target: WorkspaceView) => {
    const open = navigation?.tabs ?? []
    const index = open.indexOf(target.workspaceId)
    actions.closeNavigationTab(host, target.workspaceId)
    choose(index < 0 ? open.at(-1) ?? null : open[index + 1] ?? open[index - 1] ?? null)
    switcher.current?.focus()
  }
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % visible.length
        : event.key === 'ArrowLeft' ? (index + visible.length - 1) % visible.length : undefined
    if (next === undefined) return
    const id = visible[next]
    if (id === undefined) return
    event.preventDefault()
    strip.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
    openSessionTab(current, id)
  }

  const handlers = new Map<string, () => void>()
  const selectedIds = ['workspace:' + (current ?? '')]
  const remembered = new Set(navigation?.createdTabs)
  const pinned = new Set(pinnedIds)
  const menuItems = menu === 'browse' ? [...workspaces, undefined].map((item): MenuEntry => {
    const account = item?.workspaceId ?? null
    const label = titleOf(item)
    const opened = new Map((navigation?.sessionTabs?.[account ?? ''] ?? []).map((id, index) => [id, index]))
    const candidates = item?.sessionIds ?? list.ids.filter(id => !assigned.has(id))
    const sessions = [...new Set(candidates)].flatMap((id) => {
      const session = list.byId[id]
      return session === undefined || session.origin === 'subagent'
        || (session.blank && !remembered.has(id) && !opened.has(id) && id !== currentSession) ? [] : [session]
    })
    const priority = (id: SessionId) => (account === current && id === currentSession ? -2 : opened.has(id) ? -1 : pinned.has(id) ? 0 : 1)
    sessions.sort((a, b) => Number(archived.has(a.id)) - Number(archived.has(b.id))
      || priority(a.id) - priority(b.id)
      || (opened.has(a.id) && opened.has(b.id) ? (opened.get(a.id) ?? 0) - (opened.get(b.id) ?? 0) : b.updatedAt - a.updatedAt))
    const submenu: MenuEntry[] = sessions.map((session) => {
      const id = JSON.stringify([account, session.id])
      const isArchived = archived.has(session.id)
      if (account === current && session.id === currentSession) selectedIds.push(id)
      handlers.set(id, isArchived ? () => { unarchiveSession(session.id) } : () => {
        setMenu(null)
        openSessionTab(account, session.id)
      })
      return {
        id, label: isArchived
          ? <span title={t('menu.unarchiveSession')}>{sessionLabel(session, t)} · {t('row.archived')}</span>
          : sessionLabel(session, t),
        disabled: isArchived && !canRestoreSession(session.id),
      }
    })
    const id = 'workspace:' + (account ?? '')
    handlers.set(id, () => { choose(account) })
    if (submenu.length === 0) submenu.push({ id: id + '/empty', type: 'label', text: t('navigation.noSessions') })
    return { id, label, submenu, openSubmenuLabel: t('navigation.showSessions', { name: label }) }
  }) : []

  return <div className={css.tabGroup} data-workspace-navigation="tabs">
    <div className={css.workspaceTab} data-action-open={menu !== null || menuOpen || undefined}>
      {workspace === undefined
        ? <span className={css.tabTitle}>{title}</span>
        : <WorkspaceTabName workspace={workspace} title={title} useWorkspaceAccess={useWorkspaceAccess} rename={requestWorkspaceRename} />}
      <div className={css.tabActions}>
        <Menu open={menu === 'browse'} anchorRef={switcher} onClose={() => { setMenu(null) }}
          autoFocus portal selection="fill" items={menuItems} selectedIds={selectedIds}
          onSelect={(id) => { handlers.get(id)?.() }}
          anchor={<button ref={switcher} type="button" className={css.action} aria-label={t('navigation.switcher')}
            aria-haspopup="menu" aria-expanded={menu === 'browse'} onClick={() => { setMenu(menu === 'browse' ? null : 'browse') }}>
            <IconChevronDownOutlineRegular size={12} />
          </button>} />
        {workspace !== undefined && <>
          {renderFactorySlot('contextMenu.button', {
            target: { kind: 'workspace', value: { workspaceId: workspace.workspaceId, displayTitle: title, path: workspace.path } },
            label: t('actions.workspace.aria', { name: title }), className: css.action,
          })}
          <WorkspaceTabCreate workspace={workspace} title={title} useWorkspaceAccess={useWorkspaceAccess} start={startSessionTab} t={t} />
        </>}
        <button ref={picker} type="button" className={css.action} aria-label={t('navigation.open')} aria-haspopup="menu"
          aria-expanded={menu === 'picker'} onClick={() => { setMenu(menu === 'picker' ? null : 'picker') }}>
          <IconPlusOutlineRegular size={14} />
        </button>
        {workspace !== undefined && <button type="button" className={css.action} aria-label={t('navigation.close')}
          onClick={() => { closeWorkspace(workspace) }}><IconCloseOutlineRegular size={12} /></button>}
      </div>
      {renderFactorySlot('workspace.picker', {
        open: menu === 'picker', anchorRef: picker, selectedId: workspace?.workspaceId,
        onPick: choose, onClose: () => { setMenu(null) },
      })}
    </div>
    <div ref={strip} className={css.sessionTabs} role="tablist" aria-label={t('section.sessions')}>
      {visible.map((id, index) => {
        const session = list.byId[id]
        if (session === undefined) return null
        return <SessionTab key={id} {...props} session={session} selected={currentSession === id}
          select={() => { if (props.showSessionTitle || displayedSession !== id) openSessionTab(current, id) }}
          close={() => { returnToStrip.current = true; closeSessionTab(current, id) }}
          move={(event) => { move(event, index) }} />
      })}
    </div>
  </div>
}

function WorkspaceTabName({ workspace, title, useWorkspaceAccess, rename }: Pick<ToolbarProps, 'useWorkspaceAccess'>
  & { workspace: WorkspaceView; title: string; rename: ToolbarProps['requestWorkspaceRename'] }) {
  if (!useWorkspaceAccess(workspace.workspaceId, 'workspace/rename')) {
    return <span className={css.tabTitle} title={workspace.path}>{title}</span>
  }
  const activate = () => { rename(workspace.workspaceId, title) }
  return <button type="button" className={css.tabTitle} title={workspace.path} onDoubleClick={activate}
    onClick={(event) => { if (event.detail === 0) activate() }}>
    <span>{title}</span>
  </button>
}

function WorkspaceTabCreate({ workspace, title, useWorkspaceAccess, start, t }: Pick<ToolbarProps, 'useWorkspaceAccess' | 't'>
  & { workspace: WorkspaceView; title: string; start: ToolbarProps['startSessionTab'] }) {
  if (!useWorkspaceAccess(workspace.workspaceId, 'session/create')) return null
  return <button type="button" className={css.action} aria-label={t('actions.newSession.aria', { name: title })}
    onClick={() => { start(workspace.workspaceId) }}><IconNewChatOutlineRegular size={14} /></button>
}
