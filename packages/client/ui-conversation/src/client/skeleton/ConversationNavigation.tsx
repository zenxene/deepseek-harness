/** Shared Session view navigation for sidebar and collapsed-sidebar header. */
import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Button, IconEllipsisOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConversationNavigationProps, ConversationSidebarProps, ConversationViewActionsOwnerProps } from '../contract/slots.ts'
import { conversationPhase } from '../contract/snapshot.ts'
import { resolveActiveView } from '../view-selection.ts'
import { FIXED_VIEW_ID } from '../view-pins.ts'
import css from './ConversationRoot.module.css'

type ViewsMoreMenuProps =
  Omit<ConversationViewActionsOwnerProps, 'onDismiss'>
  & Pick<ConversationNavigationProps, 'renderSlot'>
  & { readonly label: string; readonly current: boolean }

/** The View tab row's More launcher; its menu rows come from `conversation.session.header.views.actions`. */
function ViewsMoreMenu({ label, current, entries, onOpen, onPinnedChange, renderSlot }: ViewsMoreMenuProps) {
  const [open, setOpen] = useState(false)
  const onDismiss = (): void => { setOpen(false) }
  return (
    <Menu open={open} onClose={onDismiss} portal autoFocus className={css.viewsMoreAnchor} listClassName={css.viewsMoreMenu}
      anchor={(
        <Tooltip label={label} portal>
          <Button size="sm" className={clsx(css.viewsMore, current && css.viewsMoreActive)} aria-label={label} aria-haspopup="menu" aria-expanded={open}
            onClick={() => { setOpen(value => !value) }}>
            <IconEllipsisOutlineRegular size={13} />
          </Button>
        </Tooltip>
      )}>
      {renderSlot('conversation.session.header.views.actions', { entries, onOpen, onPinnedChange, onDismiss })}
    </Menu>
  )
}

/** Approximate 13px text advance: full-width glyphs take one em, other glyphs about half. */
const WIDE_GLYPH = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/u
const WIDE_GLYPH_WIDTH = 13
const NARROW_GLYPH_WIDTH = 7
/** Mirrors the `.tabLabel` max-width in `ConversationRoot.module.css`. */
const TAB_LABEL_MAX_WIDTH = 88

/** Estimate whether a View tab label exceeds its 88px cell. */
function labelNeedsTooltip(label: string): boolean {
  let width = 0
  for (const glyph of label) width += WIDE_GLYPH.test(glyph) ? WIDE_GLYPH_WIDTH : NARROW_GLYPH_WIDTH
  return width > TAB_LABEL_MAX_WIDTH
}

/** One View tab label; its full-name tooltip is offered only when the text is expected to overflow. */
function ViewTabLabel({ label }: { readonly label: string }) {
  return (
    <Tooltip label={label} portal disabled={!labelNeedsTooltip(label)}>
      <span className={css.tabLabel}>{label}</span>
    </Tooltip>
  )
}

/**
 * Render a Session's registered views using its shared selection store.
 * @param props - Placement, visibility, view sources, actions and locale.
 * @returns Navigation or no chrome for a blank Session.
 */
export function ConversationNavigation({ hideChrome, placement, useConversationViews, useStore,
  useEntryPins, useEntryActions, selectView, setPinned, renderSlot, t }: ConversationNavigationProps) {
  const tabs = useConversationViews(value => value)
  const selectedId = useStore(s => s.view)
  const active = resolveActiveView(tabs, selectedId)
  const unpinned = useEntryPins(ids => ids)
  const hasEntryActions = useEntryActions(registered => registered)
  const showTabs = !hideChrome && tabs.length > 1
  const tabRow = useRef<HTMLDivElement>(null)
  // Until the first delivery every preferred View stays outside, which is already final when they fit.
  // A narrow row may show them for one frame before the delivery folds the rest into More.
  const [visibleViewLimit, setVisibleViewLimit] = useState(Number.POSITIVE_INFINITY)
  // Observe only the available row width. Nothing here reads layout synchronously: during a Session
  // switch, that read would force layout of the whole newly mounted page inside this commit.
  useEffect(() => {
    const row = tabRow.current
    if (row === null || !hasEntryActions || placement === 'sidebar' || typeof ResizeObserver === 'undefined') return
    // The row has padding but no border or scrollbar, so its rounded border-box width equals clientWidth.
    // A transition keeps React 19 from rendering the fold inside this delivery together with synchronous updates
    // from other observers, where the resized row would leave a ResizeObserver notification undelivered.
    const observer = new ResizeObserver((entries) => {
      startTransition(() => {
        for (const entry of entries) {
          for (const size of entry.borderBoxSize) setVisibleViewLimit(Math.max(1, Math.floor((Math.round(size.inlineSize) - 48) / 120)))
        }
      })
    })
    observer.observe(row, { box: 'border-box' })
    return () => { observer.disconnect() }
  }, [showTabs, hasEntryActions, placement])
  const { visibleTabs, moreTabs } = useMemo(() => {
    const preferred = [
      ...tabs.filter(tab => tab.id === FIXED_VIEW_ID),
      ...tabs.filter(tab => tab.id !== FIXED_VIEW_ID && !unpinned.includes(tab.id)),
    ]
    const visibleTabs = hasEntryActions && placement !== 'sidebar' ? preferred.slice(0, visibleViewLimit) : preferred
    const visibleIds = new Set(visibleTabs.map(tab => tab.id))
    return { visibleTabs, moreTabs: tabs.filter(tab => !visibleIds.has(tab.id)) }
  }, [tabs, unpinned, hasEntryActions, visibleViewLimit, placement])
  const currentInMore = moreTabs.some(tab => tab.id === active?.id)
  return (<>
    {showTabs && (
    // data-conversation-tabs: marks the tab strip, which the window-chrome
    // geometry and the browser coverage lane anchor on.
      <div ref={tabRow} className={clsx(css.tabs, placement === 'sidebar' ? css.sidebarTabs : css.headerTabs)} data-conversation-navigation={placement}>
        <div className={css.viewTabs} role="tablist" aria-orientation={placement === 'sidebar' ? 'vertical' : 'horizontal'} data-conversation-tabs="">
          {visibleTabs.map(viewTab => (
            <button
              key={viewTab.id}
              type="button"
              role="tab"
              aria-selected={viewTab.id === active?.id}
              className={clsx(css.tab, viewTab.id === active?.id && css.tabActive)}
              onClick={() => { selectView(viewTab.id) }}
            >
              <ViewTabLabel label={viewTab.label} />
            </button>
          ))}
        </div>
        {hasEntryActions && (
          <ViewsMoreMenu
            label={t('session.moreViews')}
            current={currentInMore}
            entries={moreTabs.map(viewTab => ({
              id: viewTab.id, label: viewTab.label,
              pinned: !unpinned.includes(viewTab.id), active: viewTab.id === active?.id,
            }))}
            onOpen={selectView}
            onPinnedChange={setPinned}
            renderSlot={renderSlot}
          />
        )}
      </div>
    )}
  </>)
}

/**
 * Render navigation for the sidebar's selected Session.
 * @param props - Sidebar width, Session snapshots and factory renderer.
 * @returns Shared navigation for an expanded sidebar with a nonblank Session.
 */
export function ConversationSidebar({ wide, useSession, useConversation, renderFactorySlot }: ConversationSidebarProps) {
  const session = useSession(s => s)
  const conversation = useConversation(s => s)
  const hideChrome = !wide || (session.blank && conversationPhase(session, conversation) === 'blank')
  return renderFactorySlot('conversation.navigation', { hideChrome, placement: 'sidebar' })
}
