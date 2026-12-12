/** Workspace navigation in the shell toolbar and the settings mode selection. */
import { useState } from 'react'
import { IconChevronDownOutlineRegular, Menu, SettingsSelectRow } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ContextMenuTarget } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { ArchiveSessionInjected, PinSessionInjected, RenameSessionInjected } from './contract/slots.ts'
import type { WorkspaceTarget, WorkspaceNavigationMode, createWorkspaceViewStore } from './stores.ts'
import { WorkspaceTabs } from './WorkspaceTabs.tsx'
import css from './WorkspaceToolbar.module.css'

/** Workspace navigation and existing Session actions shared by the toolbar placements. */
export type WorkspaceToolbarInjected = ArchiveSessionInjected & PinSessionInjected & RenameSessionInjected & {
  browse: (target: WorkspaceTarget) => void
  openSessionTab: (target: WorkspaceTarget, id: SessionId) => void
  closeSessionTab: (target: WorkspaceTarget, id: SessionId) => void
  startSessionTab: (workspaceId: WorkspaceId) => void
  requestWorkspaceRename: (workspaceId: WorkspaceId, title: string) => void
  canRestoreSession: (id: SessionId) => boolean
  hooks: { hostKey: HostObservable<string>; contextMenuTarget: HostObservable<ContextMenuTarget | null> }
  /** Global panels may render the Session title without a Conversation header. */
  showSessionTitle: boolean
}

type Store = PropsStore<ReturnType<typeof createWorkspaceViewStore>>
/** Props shared by the toolbar and its tab presentation. */
export type ToolbarProps = PropsRuntime<'shell.context'> & PropsLocale<'workspace'> & PropsRenderFactories
  & Store & InjectFace<WorkspaceToolbarInjected>

/**
 * Render the current Workspace controls at either toolbar entry.
 * @param props - workspace, session, and navigation state.
 * @returns the toolbar context.
 */
export function WorkspaceToolbar(props: ToolbarProps) {
  const { useSessions, useWorkspaces, useStore, useHostKey, browse, showSessionTitle, t } = props
  const host = useHostKey(key => key)
  const mode = useStore(state => state.navigationMode ?? 'sidebar')
  const view = useStore(state => state.navigationByHost?.[host])
  const workspaces = useWorkspaces(state => state.items)
  const list = useSessions(state => state)
  const session = Object.values(list.byId).find(item => (item.retainedBy.mainView ?? 0) > 0)
  const currentSession = session?.parentId ?? session?.id
  const owner = workspaces.find(item => item.workspaceId === view?.active
    && currentSession !== undefined && item.sessionIds.includes(currentSession))
    ?? workspaces.find(item => currentSession !== undefined && item.sessionIds.includes(currentSession))
  const current = mode === 'sidebar' || view?.active === undefined ? owner?.workspaceId ?? null : view.active
  const workspace = workspaces.find(item => item.workspaceId === current)
  const titleOf = (title: string): string => workspaceDisplayTitle(title, t('workspace.defaultName'))
  const title = workspace === undefined ? t('group.ungrouped') : titleOf(workspace.title)
  const sessionTitle = session?.blank === true ? t('session.new') : session?.displayTitle
  const [menuOpen, setMenuOpen] = useState(false)

  if (mode === 'tabs') return <WorkspaceTabs key={host} {...props}
    host={host} navigation={view} workspaces={workspaces} current={current}
    currentSession={currentSession} displayedSession={session?.id} list={list} />

  const renderTitle = showSessionTitle && sessionTitle !== undefined
    ? <span className={css.sessionTitle} title={sessionTitle}>{sessionTitle}</span>
    : null
  if (mode === 'sidebar' && !showSessionTitle) return null
  if (mode === 'sidebar') return <div className={css.context} data-workspace-navigation={mode} data-shell-session-title={renderTitle !== null || undefined}>
    {(workspace !== undefined || session !== undefined) && <span className={css.workspaceTitle} title={workspace?.path}>{title}</span>}
    {(workspace !== undefined || session !== undefined) && renderTitle !== null && <span className={css.separator} aria-hidden="true">/</span>}
    {renderTitle}
  </div>
  return <div className={css.context} data-workspace-navigation={mode} data-shell-session-title={renderTitle !== null || undefined}>
    <Menu open={menuOpen} onClose={() => { setMenuOpen(false) }} autoFocus portal selection="fill"
      className={css.switcher}
      selectedId={workspace?.workspaceId ?? '_ungrouped'}
      items={[
        ...workspaces.map(item => ({ id: item.workspaceId, label: <span title={item.path}>{titleOf(item.title)}</span> })),
        { id: '_ungrouped', label: t('group.ungrouped') },
      ]}
      onSelect={(id) => {
        setMenuOpen(false)
        if (id === '_ungrouped') browse(null)
        else {
          const item = workspaces.find(candidate => candidate.workspaceId === id)
          if (item !== undefined) browse(item.workspaceId)
        }
      }}
      anchor={<button type="button" className={css.choice} aria-haspopup="menu" aria-expanded={menuOpen}
        aria-label={t('navigation.switcher')} title={workspace?.path} onClick={() => { setMenuOpen(!menuOpen) }}>
        <span>{title}</span><IconChevronDownOutlineRegular size={12} />
      </button>} />
    {renderTitle !== null && <span className={css.separator} aria-hidden="true">/</span>}
    {renderTitle}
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
  return <SettingsSelectRow
    title={t('navigation.label')}
    value={mode}
    selectedLabel={t(`navigation.${mode}`)}
    options={modes.map(id => ({ id, label: t(`navigation.${id}`) }))}
    onSelect={actions.setNavigationMode}
    selection="fill"
  />
}
