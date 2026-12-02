/** Keyless regression coverage for resident controls and workspace navigation. */
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { launchWebScaffold, seedSession, watchConsole } from './scaffold.ts'
import { openSettings } from './support.ts'

it.each(['light', 'dark'] as const)('keeps the opener fixed and renders each workspace navigation mode (%s)', async (colorScheme) => {
  const scaffold = await launchWebScaffold({
    extraOverlayPath: fileURLToPath(new URL('./pin-browse-picker.overlay.yml', import.meta.url)),
  })
  try {
    const sessionId = brandString<SessionId>('sidebar-navigation-existing-session')
    await seedSession(scaffold, await readFile(fileURLToPath(new URL('../../../snapshots/web/fresh-round-trip/session.v3.jsonl', import.meta.url)), 'utf8'), sessionId)
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, colorScheme, locale: 'en-US' })
      const errors = watchConsole(page)
      await page.goto(scaffold.authenticatedUrl)
      const row = page.locator(`[data-row-key="session:${sessionId}"]`)
      await expect.poll(async () => {
        if (await row.isVisible()) return true
        const group = page.locator('[role="treeitem"][aria-expanded="false"]').first()
        if (await group.count()) await group.click()
        return row.isVisible()
      }).toBe(true)
      await row.click()
      await page.locator('[data-conversation-tabs]').waitFor()
      const opener = page.locator('[data-sidebar-opener]')
      await opener.waitFor()
      const sidebar = page.locator('[data-slot="sidebar"]').locator('..')
      const original = await opener.elementHandle()
      const before = await opener.boundingBox()
      await opener.click()
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(0)
      expect(await sidebar.getAttribute('inert')).not.toBeNull()
      expect(await opener.boundingBox()).toEqual(before)
      expect(await opener.evaluate((el, previous) => el === previous, original)).toBe(true)
      await opener.click()
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(280)

      // The preload marker tests macOS CSS geometry, without pretending this is Electron.
      await page.evaluate(() => { document.documentElement.dataset.platform = 'darwin' })
      const nativeSeat = await opener.boundingBox()
      expect(nativeSeat?.x).toBe(88)
      expect(nativeSeat!.y + nativeSeat!.height / 2).toBe(23)
      await opener.click()
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(0)
      expect(await opener.boundingBox()).toEqual(nativeSeat)
      await opener.click()
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(280)
      expect(await opener.boundingBox()).toEqual(nativeSeat)
      await page.evaluate(() => { delete document.documentElement.dataset.platform })
      await original?.dispose()

      for (const [label, mode] of [['Toolbar switcher', 'switcher'], ['Toolbar tabs', 'tabs'], ['Sidebar list', 'sidebar']] as const) {
        await openSettings(page, 'en')
        const dialog = page.getByRole('dialog', { name: 'Settings', exact: true })
        const setting = dialog.getByRole('group', { name: 'Workspace navigation', exact: true })
        await setting.getByRole('button', { name: label, exact: true }).click()
        expect(await setting.getByRole('button', { name: label, exact: true }).getAttribute('aria-pressed')).toBe('true')
        await dialog.getByRole('button', { name: 'Close', exact: true }).click()
        const header = page.locator('header').filter({ has: page.locator('[data-conversation-tabs]') })
        const context = header.locator('[data-conversation-header-leading]')
        expect(await page.locator('[data-shell-context]').count()).toBe(0)
        await expect.poll(() => context.locator(`[data-workspace-navigation="${mode}"]`).count()).toBe(mode === 'sidebar' ? 0 : 1)
        if (mode !== 'sidebar') {
          const geometry = await header.evaluate((element) => {
            const workspace = element.querySelector('[data-workspace-navigation]')!.getBoundingClientRect()
            const title = element.querySelector('nav')!.getBoundingClientRect()
            return { headerHeight: element.getBoundingClientRect().height,
              centerDelta: Math.abs(workspace.y + workspace.height / 2 - title.y - title.height / 2) }
          })
          expect(geometry.centerDelta).toBeLessThanOrEqual(1)
          expect(geometry.headerHeight).toBeLessThan(100)
          await page.reload()
          await context.locator(`[data-workspace-navigation="${mode}"]`).waitFor()
        }
      }
      expect(errors.pageErrors).toEqual([])
    } finally {
      await browser.close()
    }
  } finally {
    await scaffold.close()
  }
})
