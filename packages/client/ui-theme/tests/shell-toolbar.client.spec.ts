/** Native window geometry and all shared toolbar consumers use the same height. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { packageStylesheets, parseRules } from './stylesheet-scan.ts'

function sheet(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

describe('shared shell toolbar geometry', () => {
  it('defines every shell token consumed by client styles', () => {
    const sources = packageStylesheets().filter(file => file.includes('/packages/client/'))
      .map(file => ({ file, source: readFileSync(file, 'utf8') }))
    const definitions = new Set(sources.flatMap(({ source }) => [...source.matchAll(/(--dsh-shell-[\w-]+)\s*:/g)].map(match => match[1])))
    const unresolved = sources.flatMap(({ file, source }) => [...source.matchAll(/var\((--dsh-shell-[\w-]+)/g)]
      .filter(match => !definitions.has(match[1]))
      .map(match => `${file}: ${match[1]}`))
    expect(unresolved).toEqual([])
  })

  it('keeps the Web fallback consistent with the height Desktop publishes before UI boot', () => {
    const desktop = sheet('../../../../apps/desktop/src/window-chrome.ts')
    const height = Number(/export const WINDOW_TOOLBAR_HEIGHT = (\d+)/.exec(desktop)?.[1])
    expect(Number.isFinite(height)).toBe(true)
    const root = parseRules(sheet('../src/styles/base.css')).find(rule => rule.selectors.includes(':root'))
    expect(root?.declarations).toContainEqual(['--dsh-shell-toolbar-height', `${height}px`])
  })

  it('sizes independent title bands from the platform token rather than a second fixed height', () => {
    const owners = [
      ['../../ui-conversation/src/client/skeleton/ConversationRoot.module.css', '.titleRow', 'height'],
      ['../../ui-dockkit/src/client/components/dockkit.module.css', '.tabStrip', 'height'],
      ['../../ui-sidebar/src/client/SidebarRoot.module.css', '.topStrip', 'height'],
    ] as const
    for (const [path, selector, property] of owners) {
      const rule = parseRules(sheet(path)).find(candidate => candidate.selectors.includes(selector))
      expect(rule?.declarations, selector).toContainEqual([property, 'var(--dsh-shell-toolbar-height)'])
    }
    const layout = sheet('../../ui-layout/src/client/AppFrame.module.css')
    expect(layout).toContain('top: calc((var(--dsh-shell-toolbar-height) - var(--dsh-shell-toolbar-control-size)) / 2)')
    expect(layout).toContain('left: var(--dsh-native-navigation-leading, 88px)')
  })
})
