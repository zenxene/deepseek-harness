/** Conversation navigation spacing preserves the right-pane header alignment. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/client/skeleton/ConversationRoot.module.css', import.meta.url), 'utf8')

describe('conversation header geometry', () => {
  it('removes the extra tab inset only in narrow Web windows', () => {
    const narrow = /@media \(max-width: 767px\) \{([\s\S]*?)\n\}/.exec(css)?.[1]
    expect(narrow).toContain(':global(html:not([data-platform])) .tabs')
    expect(narrow).toContain('padding-left: 0')
  })

  it('shares the platform toolbar height while retaining the separate view row', () => {
    expect(css.match(/\.header\s*\{([^}]*)\}/)?.[1]).toContain('min-height: var(--dsh-shell-toolbar-height)')
    expect(css.match(/\.viewTabs\s*\{([^}]*)\}/)?.[1]).toContain('min-height: 25px')
    const button = css.match(/\.tab\s*\{([^}]*)\}/)?.[1]
    expect(button).toContain('min-height: 28px')
    expect(button).toContain('text-decoration: none')
    expect(css).not.toMatch(/\.tab(?:Active)?::after/)
    expect(css.match(/\.tabActive,\s*\.tab:focus-visible\s*\{([^}]*)\}/)?.[1]).toContain('background: var(--dsw-alias-interactive-bg-hover)')
  })

  it('keeps workspace navigation and the title in one row with one native-control clearance', () => {
    const header = css.match(/\.header\s*\{([^}]*)\}/)?.[1]
    const title = css.match(/\.titleRow\s*\{([^}]*)\}/)?.[1]
    const leading = css.match(/\.headerLeading\s*\{([^}]*)\}/)?.[1]
    expect(header).toContain('grid-template-columns: fit-content(45%) minmax(0, 1fr)')
    expect(leading).toContain('padding-inline-start: max(0px, calc(var(--dsh-frame-leading-clearance, 0px) - 20px))')
    expect(title).not.toContain('--dsh-frame-leading-clearance')
  })

  it('clips overflowing title actions and fades them inside the gap before the next control', () => {
    const cluster = css.match(/\.titleCluster\s*\{([^}]*)\}/)?.[1]
    expect(cluster).toContain('overflow: clip')
    expect(cluster).toContain('--title-cluster-fade: 20px')
    expect(cluster).toContain('margin: -4px calc(-1 * var(--title-cluster-fade)) -4px -4px')
    expect(cluster).toContain('padding: 4px var(--title-cluster-fade) 4px 4px')
    expect(cluster).toContain('mask-image: linear-gradient(to left, transparent calc(0.3 * var(--title-cluster-fade)), #000 var(--title-cluster-fade))')
    expect(css.match(/^\.headerUtilities\s*\{([^}]*)\}/m)?.[1]).toContain('margin-left: 20px')
    expect(css.match(/\.titleCluster:has\(\+ \.headerUtilities:empty\)\s*\{([^}]*)\}/)?.[1]).toContain('--title-cluster-fade: 8px')
    expect(css.match(/^\.headerCorner\s*\{([^}]*)\}/m)?.[1]).toContain('margin-left: 8px')
  })

  it('uses 32px between view labels without changing the action gap', () => {
    expect(css.match(/\.viewTabs\s*\{([^}]*)\}/)?.[1]).toContain('gap: 32px')
    expect(css.match(/\.tabs\s*\{([^}]*)\}/)?.[1]).toContain('gap: 16px 20px')
  })

  it('centers view labels and the overflow control on the same row', () => {
    expect(css.match(/\.tabs\s*\{([^}]*)\}/)?.[1]).toContain('align-items: center')
    expect(css.match(/\.viewTabs\s*\{([^}]*)\}/)?.[1]).toContain('align-items: center')
    const button = css.match(/\.tab\s*\{([^}]*)\}/)?.[1]
    expect(button).toContain('display: inline-flex')
    expect(button).toContain('align-items: center')
    expect(button).toContain('justify-content: center')
    expect(css.match(/\.viewsMore\s*\{([^}]*)\}/)?.[1]).not.toMatch(/margin-top:/)
  })
})
