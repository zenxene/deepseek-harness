/** One resident panel toggle, independent of the sliding content tree. */
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { InjectFace, HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ReactNode } from 'react'
import { Button, IconPanelLeftOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import css from './ExpandButton.module.css'

/** Frame placement, selected surface state, and its existing controller action. */
export type ExpandButtonProps =
  & PropsRuntime<'shell.trailing'>
  & PropsLocale<'sidebarRight'>
  & InjectFace<{
    hooks: {
      shortcuts: HostObservable<readonly ShortcutCatalogEntry[]>
      mounted: HostObservable<SessionId | undefined>
      expanded: HostObservable<boolean>
    }
    toggleExpanded: () => void
  }>

/** Toggle the on-screen panel without replacing or moving the control. */
export function ExpandButton({ useMounted, useExpanded, toggleExpanded, t, useShortcuts }: ExpandButtonProps): ReactNode {
  const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'sidebar.right.toggle'))
  const mounted = useMounted(value => value !== undefined)
  const expanded = useExpanded(value => value)
  return (
    <Tooltip label={t(expanded ? 'chrome.collapse' : 'chrome.expand')} shortcutKeys={shortcut?.keys} side="bottom" delayMs={500} disabled={!mounted}>
      <Button
        size="sm"
        className={css.button}
        hidden={!mounted}
        aria-expanded={expanded}
        aria-label={t(expanded ? 'chrome.collapseAria' : 'chrome.expandAria')}
        aria-keyshortcuts={shortcut?.aria}
        data-sidebar-right-control
        data-sidebar-right-expand={!expanded || undefined}
        data-sidebar-right-toggle={expanded || undefined}
        onClick={toggleExpanded}
      >
        <IconPanelLeftOutlineRegular className={css.icon} />
      </Button>
    </Tooltip>
  )
}

/** Preserve existing strip geometry without a second interactive control. */
export function RightbarControlSpace(): ReactNode {
  return <span className={css.space} aria-hidden="true" />
}
