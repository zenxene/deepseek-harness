/**
 * The workspace browser's viewing store: the session-list grouping mode,
 * persisted across reloads. Module level exports the factory only (a
 * module-level handle would pin the store identity across plugin reloads);
 * register() receives the factory and the browser derives its PropsStore
 * share from the return type.
 */
import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-store'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { reconcileManualOrder, type ArchivedFilter, type SessionRowState } from './tree.ts'

/** Browser-local order account for the hierarchy-free flat Session list. */
export const FLAT_SESSION_ORDER_KEY = '__flat_session_order__'

/** Session-list grouping mode: sibling Workspace sections, a Workspace tree, or one flat list. */
export type SessionGroupBy = 'workspace' | 'workspace-tree' | 'flat'
/** Session order: saved manual positions or current recency. */
export type SessionOrderBy = 'manual' | 'updated'

/** Placement of workspace navigation. */
export type WorkspaceNavigationMode = 'sidebar' | 'switcher' | 'tabs'

/** Browser-local browsing target. Null represents ungrouped sessions. */
export type WorkspaceTarget = WorkspaceId | null

/** Browser-local navigation history for one Host. */
export interface WorkspaceNavigation {
  active?: WorkspaceTarget
  tabs: WorkspaceId[]
  recent: Partial<Record<WorkspaceId, SessionId>>
  ungrouped?: SessionId
  empty?: boolean
  /** The ordinary Session behind the retained view, including subagent conversations. */
  activeTab?: SessionId | undefined
  /** Ordered open Session ids for each Workspace. The empty key represents Ungrouped. */
  sessionTabs?: Record<string, SessionId[]>
  /** Explicitly started blanks are discoverable even after their tabs close. */
  createdTabs?: SessionId[]
}

/** Workspace browser viewing state persisted across surface remounts and reloads. */
type WorkspaceViewState = {
  groupBy: SessionGroupBy
  orderBy: SessionOrderBy
  /** Explicit group expansion keyed by Workspace identity, including descendants in tree mode. */
  groupExpansion: Record<string, boolean>
  /** Saved manual order per Workspace group plus the browser-local flat-list account. */
  sessionOrderByAccount: Record<string, string[]>
  /** Archived-row visibility; omitted in pre-filter v5 snapshots and read as 'default'. */
  archivedFilter?: ArchivedFilter
  navigationMode?: WorkspaceNavigationMode
  navigationByHost?: Record<string, WorkspaceNavigation>
}

type SessionOrderSource = {
  members: Readonly<Record<string, readonly SessionId[]>>
  summaries: SessionListState['byId']
  rowState: Pick<SessionRowState, 'pinnedSessionIds' | 'archivedSessionIds'>
}

/**
 * Annotation twin of the actions literal below (the export needs a declared
 * return type); drift fails assignability at the defineStore call.
 */
type WorkspaceViewActions = {
  setNavigationMode: (draft: WorkspaceViewState, mode: WorkspaceNavigationMode) => void
  recordVisit: (draft: WorkspaceViewState, host: string, target: WorkspaceTarget, id?: SessionId, tabId?: SessionId) => void
  insertSessionTab: (draft: WorkspaceViewState, host: string, target: WorkspaceTarget, id: SessionId, after?: SessionId) => void
  closeSessionTab: (draft: WorkspaceViewState, host: string, target: WorkspaceTarget, id: SessionId) => void
  closeNavigationTab: (draft: WorkspaceViewState, host: string, id: WorkspaceId) => void
  pruneNavigation: (draft: WorkspaceViewState, host: string, ids: readonly WorkspaceId[], archived: readonly SessionId[]) => void
  setGroupBy: (draft: WorkspaceViewState, mode: SessionGroupBy) => void
  setOrderBy: (
    draft: WorkspaceViewState,
    mode: SessionOrderBy,
    initialOrders: Readonly<Record<string, readonly string[]>>,
  ) => void
  setGroupExpanded: (draft: WorkspaceViewState, key: string, expanded: boolean) => void
  retainAccountKeys: (draft: WorkspaceViewState, workspaceKeys: readonly string[]) => void
  syncSessionOrders: (
    draft: WorkspaceViewState,
    orders: Readonly<Record<string, readonly string[]>>,
  ) => void
  setSessionOrder: (
    draft: WorkspaceViewState,
    accountKey: string,
    order: readonly string[],
    initialOrders: Readonly<Record<string, readonly string[]>>,
  ) => void
  pinSessionOrder: (
    draft: WorkspaceViewState,
    sessionId: string,
    accountKeys: readonly string[],
    source: SessionOrderSource,
  ) => void
  placeForkOrder: (
    draft: WorkspaceViewState,
    childId: string,
    sourceId: string,
    accountKeys: readonly string[],
    source: SessionOrderSource,
  ) => void
  setArchivedFilter: (draft: WorkspaceViewState, filter: ArchivedFilter) => void
}

/** Copy read-only projections into the persisted mutable store representation. */
function copySessionOrders(
  orders: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  return Object.fromEntries(Object.entries(orders).map(([key, order]) => [key, [...order]]))
}

function putSessionTab(view: WorkspaceNavigation, target: WorkspaceTarget, id: SessionId, after?: SessionId): void {
  const order = (view.sessionTabs ??= {})[target ?? ''] ??= []
  if (order.includes(id)) return
  if (after === undefined) {
    order.push(id)
    return
  }
  if (!order.includes(after)) order.push(after)
  order.splice(order.indexOf(after) + 1, 0, id)
}

/**
 * Create the workspace browser viewing store handle.
 * @returns the store handle (spec + type + identity + factory in one).
 */
export function createWorkspaceViewStore(): EngineStoreHandle<WorkspaceViewState, WorkspaceViewActions> {
  return defineStore({
    init: (): WorkspaceViewState => ({
      groupBy: 'workspace',
      orderBy: 'updated',
      groupExpansion: {},
      sessionOrderByAccount: {},
      archivedFilter: 'default',
    }),
    persist: 'dsh.workspace.view.v5',
    actions: {
      setNavigationMode: (d, mode) => {
        if (d.navigationMode === mode) return
        d.navigationMode = mode
        if (mode !== 'tabs') return
        for (const view of Object.values(d.navigationByHost ?? {})) {
          const target = view.active
          if (target === undefined || view.empty === true) continue
          const id = view.activeTab ?? (target === null ? view.ungrouped : view.recent[target])
          if (id !== undefined) putSessionTab(view, target, id)
        }
      },
      recordVisit: (d, host, target, id, tabId = id) => {
        const previous = d.navigationByHost?.[host]
        const tabs = previous?.tabs ?? []
        const append = target !== null && d.navigationMode !== 'sidebar'
          && d.navigationMode !== undefined && !tabs.includes(target)
        const recent = previous?.recent ?? {}
        const next: WorkspaceNavigation = {
          ...previous,
          active: target,
          activeTab: tabId,
          empty: id === undefined,
          tabs: append ? [...tabs, target] : tabs,
          recent: target !== null && id !== undefined ? { ...recent, [target]: id } : recent,
          ...(target === null && id !== undefined ? { ungrouped: id } : {}),
        }
        if (d.navigationMode === 'tabs' && tabId !== undefined) putSessionTab(next, target, tabId)
        const navigation = d.navigationByHost ??= {}
        navigation[host] = next
      },
      insertSessionTab: (d, host, target, id, after) => {
        const view = (d.navigationByHost ??= {})[host] ??= { recent: {}, tabs: [] }
        putSessionTab(view, target, id, after)
        const created = view.createdTabs ??= []
        if (!created.includes(id)) created.push(id)
      },
      closeSessionTab: (d, host, target, id) => {
        const view = d.navigationByHost?.[host]
        if (view === undefined) return
        const orders = view.sessionTabs
        if (orders !== undefined) {
          const key = target ?? ''
          const order = orders[key]
          if (order !== undefined) orders[key] = order.filter(candidate => candidate !== id)
        }
        if (target === null && view.ungrouped === id) delete view.ungrouped
        else if (target !== null && view.recent[target] === id) {
          view.recent = Object.fromEntries(Object.entries(view.recent).filter(([key]) => key !== target))
        }
      },
      closeNavigationTab: (d, host, id) => {
        const view = d.navigationByHost?.[host]
        if (view !== undefined) view.tabs = view.tabs.filter(candidate => candidate !== id)
      },
      pruneNavigation: (d, host, ids, archived) => {
        const view = d.navigationByHost?.[host]
        if (view === undefined) return
        const remaining = new Set(ids)
        view.tabs = view.tabs.filter(id => remaining.has(id))
        view.recent = Object.fromEntries(Object.entries(view.recent).filter(([id]) => ids.some(candidate => candidate === id)))
        if (view.sessionTabs !== undefined) {
          const hidden = new Set(archived)
          view.sessionTabs = Object.fromEntries(Object.entries(view.sessionTabs)
            .filter(([id]) => id === '' || ids.some(candidate => candidate === id))
            .map(([id, sessions]) => [id, sessions.filter(session => !hidden.has(session))]))
        }
      },
      setGroupBy: (d, mode: SessionGroupBy) => { d.groupBy = mode },
      setOrderBy: (d, mode: SessionOrderBy, initialOrders) => {
        if (mode === d.orderBy) return
        d.sessionOrderByAccount = mode === 'manual' ? copySessionOrders(initialOrders) : {}
        d.orderBy = mode
      },
      setGroupExpanded: (d, key: string, expanded: boolean) => { d.groupExpansion[key] = expanded },
      retainAccountKeys: (d, workspaceKeys: readonly string[]) => {
        const retained = new Set(workspaceKeys)
        d.groupExpansion = Object.fromEntries(
          Object.entries(d.groupExpansion).filter(([key]) => retained.has(key)),
        )
        d.sessionOrderByAccount = Object.fromEntries(
          Object.entries(d.sessionOrderByAccount).filter(([key]) => retained.has(key)),
        )
        delete (d as WorkspaceViewState & { sessionUpdatedAtByAccount?: unknown }).sessionUpdatedAtByAccount
      },
      syncSessionOrders: (d, orders) => {
        if (d.orderBy !== 'manual') return
        Object.assign(d.sessionOrderByAccount, copySessionOrders(orders))
      },
      setSessionOrder: (d, accountKey, order, initialOrders) => {
        if (d.orderBy === 'updated') d.sessionOrderByAccount = copySessionOrders(initialOrders)
        else Object.assign(d.sessionOrderByAccount, copySessionOrders(initialOrders))
        d.orderBy = 'manual'
        d.sessionOrderByAccount[accountKey] = [...order]
      },
      pinSessionOrder: (d, sessionId, accountKeys, source) => {
        const selected = new Set(accountKeys)
        d.sessionOrderByAccount = Object.fromEntries(Object.entries(source.members).map(([key, members]) => {
          const order = reconcileManualOrder(members, d.sessionOrderByAccount[key], source.summaries, source.rowState)
          return [key, selected.has(key) ? [sessionId, ...order.filter(id => id !== sessionId)] : order]
        }))
      },
      placeForkOrder: (d, childId, sourceId, accountKeys, source) => {
        if (d.orderBy !== 'manual') return
        const selected = new Set(accountKeys)
        for (const [key, members] of Object.entries(source.members)) {
          if (!selected.has(key) || d.sessionOrderByAccount[key]?.includes(childId)) continue
          const order: string[] = reconcileManualOrder(members, d.sessionOrderByAccount[key], source.summaries, source.rowState)
            .filter(id => id !== childId)
          const at = order.indexOf(sourceId)
          if (at === -1) continue
          d.sessionOrderByAccount[key] = [...order.slice(0, at), childId, ...order.slice(at)]
        }
      },
      setArchivedFilter: (d, filter: ArchivedFilter) => { d.archivedFilter = filter },
    },
  })
}

/** The bound write set of one viewing-store instance (what the UiWorkspace service drives). */
export type WorkspaceViewStoreActions = ReturnType<ReturnType<typeof createWorkspaceViewStore>['create']>['actions']
