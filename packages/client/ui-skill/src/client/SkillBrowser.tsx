/** Session-scoped skill discovery over the same catalog as the slash menu. */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button, Input, IconSearchOutlineRegular, IconSkillOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SkillEntry } from '@deepseek-ai/dsh-api-remotes/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import css from './SkillBrowser.module.css'

/** Stable read states of the shared, Session-addressed catalog. */
export type SkillCatalogSnapshot =
  | { readonly status: 'idle' | 'loading' | 'error' | 'unavailable' }
  | { readonly status: 'ready'; readonly entries: readonly SkillEntry[] }

/** Narrow actions and observable supplied by the skill provider. */
export interface SkillBrowserInjected {
  readonly hooks: { readonly catalog: HostObservable<SkillCatalogSnapshot> }
  /** Request the catalog; failed requests are retried only on another request. */
  readonly loadCatalog: () => void
  /** Append the named skill to this Session's editable draft without sending it. */
  readonly addSkill: (name: string) => boolean
  /** Open a current catalog entry's provider path, if one exists. */
  readonly previewSkill: (name: string) => void
}

/** Framework Session identity, catalog hook, actions, and localized copy. */
export type SkillBrowserProps = PropsRuntime<'sidebar.right.pane.tab'>
  & InjectFace<SkillBrowserInjected> & PropsLocale<'skill'>

/**
 * Identify the Session skills tab with the existing skill glyph.
 * @param props - localized title.
 * @returns the tab's icon and title with shared foreground ink.
 */
export function SkillBrowserTitle({ t }: PropsLocale<'skill'>): ReactNode {
  return <span className={css.tabTitle}><IconSkillOutlineRegular size={14} /><span>{t('browser.title')}</span></span>
}

/**
 * Browse one Session's actual skills without activating another Session.
 * @param props - shared catalog, Session-addressed actions, tab visibility, and copy.
 * @returns searchable metadata with existing preview and draft actions.
 */
export function SkillBrowser({ useTabInfo, useCatalog, loadCatalog, addSkill, previewSkill, t }: SkillBrowserProps): ReactNode {
  const { tab } = useTabInfo()
  const catalog = useCatalog(value => value)
  const [query, setQuery] = useState('')
  const [insertFailed, setInsertFailed] = useState(false)
  const index = useMemo(() => new TextSearchIndex(catalog.status === 'ready' ? catalog.entries : [], entry => ({
    fuzzy: [entry.name], substring: [entry.description, entry.whenToUse, entry.path],
  })), [catalog])
  const entries = useMemo(() => index.search(query), [index, query])
  useEffect(() => {
    if (tab.visible && catalog.status === 'idle') loadCatalog()
  }, [tab.visible, catalog.status, loadCatalog])

  return <section className={css.root} aria-label={t('browser.title')}>
    <header className={css.header}>
      <h2>{t('browser.title')}</h2>
      <p>{t('browser.scope')}</p>
      <Input type="search" icon={<IconSearchOutlineRegular size={16} />} value={query}
        aria-label={t('browser.search')} placeholder={t('browser.search')}
        onChange={(event) => { setQuery(event.target.value) }} />
    </header>
    {insertFailed && <p className={css.notice} role="alert">{t('browser.insertFailed')}</p>}
    <div className={css.content} aria-busy={catalog.status === 'idle' || catalog.status === 'loading'}>
      {(catalog.status === 'idle' || catalog.status === 'loading') && <div className={css.skeletons}
        role="status" aria-label={t('browser.loading')}>
        {[0, 1, 2].map(row => <div key={row} className={css.skeleton} aria-hidden="true" />)}
      </div>}
      {catalog.status === 'error' && <div className={css.feedback}>
        <p role="alert">{t('browser.error')}</p>
        <Button variant="outline" onClick={loadCatalog}>{t('browser.retry')}</Button>
      </div>}
      {catalog.status === 'unavailable' && <p className={css.feedback} role="status">{t('browser.unavailable')}</p>}
      {catalog.status === 'ready' && (entries.length === 0
        ? <p className={css.feedback} role="status">{t(catalog.entries.length === 0 ? 'browser.empty' : 'browser.noMatches')}</p>
        : <ul className={css.list}>{entries.map(entry => <li key={entry.name} className={css.entry}>
          <div className={css.identity}><h3>/{entry.name}</h3>
            {!entry.modelInvocable && <span className={css.badge}>{t('menu.userOnly')}</span>}
          </div>
          <p>{entry.description}</p>
          {entry.whenToUse !== undefined && <p>{entry.whenToUse}</p>}
          {entry.path !== undefined && <p className={css.path}>{entry.path}</p>}
          <div className={css.actions}>
            <Button variant="outline" size="sm" onClick={() => { setInsertFailed(!addSkill(entry.name)) }}>{t('browser.add')}</Button>
            {entry.path !== undefined && <Button variant="ghost" size="sm" onClick={() => { previewSkill(entry.name) }}>{t('browser.preview')}</Button>}
          </div>
        </li>)}</ul>)}
    </div>
  </section>
}
