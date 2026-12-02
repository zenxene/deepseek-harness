/** Workspace and Session navigation in the shell toolbar. */
import { useRef, useState, type KeyboardEvent } from 'react'
import { IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconPlusOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { WorkspaceTarget, WorkspaceNavigationMode, createWorkspaceViewStore } from './stores.ts'
import css from './WorkspaceToolbar.module.css'

/** Toolbar navigation actions and the current Host's browser storage key. */
export interface WorkspaceToolbarInjected {
  browse: (target: WorkspaceTarget) => void
  hooks: { hostKey: HostObservable<string> }
  /** Global panels include the Session title; conversation headers already render it. */
  showSessionTitle: boolean
}

type Store = PropsStore<ReturnType<typeof createWorkspaceViewStore>>
type ToolbarProps = PropsRuntime<'shell.context'> & PropsLocale<'workspace'> & PropsRenderFactories
  & Store & InjectFace<WorkspaceToolbarInjected>

/**
 * Render the selected workspace, switcher or open workspace tabs.
 * @param props - workspace, session, and navigation state.
 * @returns the toolbar context.
 */
export function WorkspaceToolbar({
  useSessions, useWorkspaces, useStore, useHostKey, actions, browse, renderFactorySlot, showSessionTitle, t,
}: ToolbarProps) {
  const host = useHostKey(key => key)
  const mode = useStore(state => state.navigationMode ?? 'sidebar')
  const view = useStore(state => state.navigationByHost?.[host])
  const workspaces = useWorkspaces(state => state.items)
  const list = useSessions(state => state.byId)
  const session = Object.values(list).find(item => (item.retainedBy.mainView ?? 0) > 0)
  const owner = workspaces.find(item => item.workspaceId === view?.active
    && session !== undefined && item.sessionIds.includes(session.parentId ?? session.id))
    ?? workspaces.find(item => session !== undefined && item.sessionIds.includes(session.parentId ?? session.id))
  const current = mode === 'sidebar' ? owner?.workspaceId : view?.active === undefined ? owner?.workspaceId : view.active
  const workspace = workspaces.find(item => item.workspaceId === current)
  const titleOf = (title: string): string => workspaceDisplayTitle(title, t('workspace.defaultName'))
  const title = workspace === undefined ? t('group.ungrouped') : titleOf(workspace.title)
  const sessionTitle = session?.blank === true ? t('session.new') : session?.displayTitle
  const tabs = (view?.tabs ?? []).flatMap(id => workspaces.filter(item => item.workspaceId === id))
  if (workspace !== undefined && !tabs.some(item => item.workspaceId === workspace.workspaceId)) tabs.push(workspace)
  const selectedTab = tabs.find(item => item.workspaceId === current) ?? tabs[0]
  const [menu, setMenu] = useState<'switcher' | 'overflow' | 'picker' | null>(null)
  const picker = useRef<HTMLButtonElement>(null)
  const overflow = useRef<HTMLButtonElement>(null)
  const buttons = useRef(new Map<WorkspaceId, HTMLButtonElement>())
  const dragged = useRef<WorkspaceId>()
  const choose = (target: WorkspaceTarget): void => {
    setMenu(null)
    browse(target)
    if (target !== null) buttons.current.get(target)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.nativeEvent.isComposing) return
    if (event.altKey) {
      const item = tabs[index]
      const adjacent = event.key === 'ArrowLeft' ? tabs[index - 1] : event.key === 'ArrowRight' ? tabs[index + 1] : undefined
      if (item !== undefined && adjacent !== undefined) {
        event.preventDefault()
        actions.moveNavigationTab(host, item.workspaceId, adjacent.workspaceId)
      }
      return
    }
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % tabs.length; break
      case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    const target = tabs[next]
    if (target === undefined) return
    event.preventDefault()
    buttons.current.get(target.workspaceId)?.focus()
    browse(target.workspaceId)
  }
  const close = (id: WorkspaceId, index: number): void => {
    actions.closeNavigationTab(host, id)
    const next = tabs[index + 1] ?? tabs[index - 1]
    if (current === id) choose(next?.workspaceId ?? null)
    if (next === undefined) picker.current?.focus()
    else buttons.current.get(next.workspaceId)?.focus()
  }
  const renderTitle = showSessionTitle && sessionTitle !== undefined
    ? <span className={css.sessionTitle} title={sessionTitle}>{sessionTitle}</span>
    : null
  const workspaceMenu = (items: typeof workspaces) => [
    ...items.map(item => ({ id: item.workspaceId, label: <span title={item.path}>{titleOf(item.title)}</span> })),
    { id: '_ungrouped', label: t('group.ungrouped') },
  ]
  const selectFrom = (id: string): void => {
    if (id === '_ungrouped') choose(null)
    else {
      const item = workspaces.find(candidate => candidate.workspaceId === id)
      if (item !== undefined) choose(item.workspaceId)
    }
  }
  if (mode === 'sidebar' && !showSessionTitle) return null
  if (mode === 'sidebar') return <div className={css.context} data-workspace-navigation={mode} data-shell-session-title={renderTitle !== null || undefined}>
    {(workspace !== undefined || session !== undefined) && <span className={css.workspaceTitle} title={workspace?.path}>{title}</span>}
    {(workspace !== undefined || session !== undefined) && renderTitle !== null && <span className={css.separator} aria-hidden="true">/</span>}
    {renderTitle}
  </div>
  if (mode === 'switcher') return <div className={css.context} data-workspace-navigation={mode} data-shell-session-title={renderTitle !== null || undefined}>
    <Menu open={menu === 'switcher'} onClose={() => { setMenu(null) }} autoFocus portal
      className={css.switcher}
      selectedId={workspace?.workspaceId ?? '_ungrouped'}
      items={workspaceMenu(workspaces)} onSelect={selectFrom}
      anchor={<button type="button" className={css.choice} aria-haspopup="menu" aria-expanded={menu === 'switcher'}
        aria-label={t('navigation.switcher')} title={workspace?.path} onClick={() => { setMenu(menu === 'switcher' ? null : 'switcher') }}>
        <span>{title}</span><IconChevronDownOutlineRegular size={12} />
      </button>} />
    {renderTitle !== null && <span className={css.separator} aria-hidden="true">/</span>}
    {renderTitle}
  </div>

  return <div className={css.context} data-workspace-navigation={mode}>
    <div className={css.tabs} role="tablist" aria-label={t('navigation.label')}>
      {tabs.map((item, index) => {
        const id = item.workspaceId
        const label = titleOf(item.title)
        const running = item.sessionIds.some(sessionId => list[sessionId]?.running === true)
        return <div className={css.tab} key={id} data-selected={id === current || undefined} role="presentation">
          <button type="button" role="tab" aria-selected={id === current} tabIndex={selectedTab?.workspaceId === id ? 0 : -1}
            draggable={view?.tabs.includes(id) === true}
            onDragStart={(event) => {
              dragged.current = id
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('application/x-dsh-workspace-tab', id)
            }}
            onDragEnd={() => { dragged.current = undefined }}
            onDragOver={(event) => { if (dragged.current !== undefined) event.preventDefault() }}
            onDrop={(event) => {
              const currentDrag = dragged.current
              if (currentDrag === undefined) return
              event.preventDefault()
              dragged.current = undefined
              actions.moveNavigationTab(host, currentDrag, id)
            }}
            aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
            title={item.path} ref={(node) => { if (node === null) buttons.current.delete(id); else buttons.current.set(id, node) }}
            onClick={() => { choose(id) }} onKeyDown={(event) => { move(event, index) }}>
            {running && <span className={css.running} aria-label={t('navigation.running')} title={t('navigation.running')} />}
            <span>{label}</span>
          </button>
          <button type="button" className={css.close} aria-label={`${t('navigation.close')}: ${label}`}
            onClick={() => { close(id, index) }}><IconCloseOutlineRegular size={12} /></button>
        </div>
      })}
    </div>
    <button ref={picker} type="button" className={css.icon} aria-label={t('navigation.open')} aria-haspopup="menu"
      aria-expanded={menu === 'picker'} onClick={() => { setMenu(menu === 'picker' ? null : 'picker') }}>
      <IconPlusOutlineRegular size={14} />
    </button>
    {renderFactorySlot('workspace.picker', {
      open: menu === 'picker', anchorRef: picker, selectedId: workspace?.workspaceId,
      onPick: choose, onClose: () => { setMenu(null) },
    })}
    <Menu open={menu === 'overflow'} anchorRef={overflow} onClose={() => { setMenu(null) }} autoFocus portal
      items={workspaceMenu(tabs)} onSelect={selectFrom} selectedId={workspace?.workspaceId ?? '_ungrouped'}
      anchor={<button ref={overflow} type="button" className={css.icon} aria-label={t('navigation.overflow')}
        aria-haspopup="menu" aria-expanded={menu === 'overflow'} onClick={() => { setMenu(menu === 'overflow' ? null : 'overflow') }}>
        <IconChevronDownOutlineRegular size={12} />
      </button>} />
    {workspace === undefined && <span className={css.workspaceTitle}>{title}</span>}
  </div>
}

/**
 * Render the browser's workspace navigation preference in General settings.
 * @param props - preference state and translations.
 * @returns the navigation position controls.
 */
export function WorkspaceNavigationSetting({ t, useStore, actions }: PropsRuntime<'settings.general.item'> & PropsLocale<'workspace'> & Store) {
  const mode = useStore(state => state.navigationMode ?? 'sidebar')
  const modes: readonly WorkspaceNavigationMode[] = ['sidebar', 'switcher', 'tabs']
  return <fieldset className={css.setting}>
    <legend>{t('navigation.label')}</legend>
    <div className={css.options}>
      {modes.map(value => <button type="button" key={value} aria-pressed={mode === value}
        onClick={() => { actions.setNavigationMode(value) }}>{t(`navigation.${value}`)}</button>)}
    </div>
  </fieldset>
}
