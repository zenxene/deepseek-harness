/** Keyless regression coverage for resident controls and workspace navigation. */
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { expect, it } from 'vitest'
import { launchWebScaffold, watchConsole } from './scaffold.ts'
import { openSettings } from './support.ts'

it.each(['light', 'dark'] as const)('keeps the opener fixed and renders each workspace navigation mode (%s)', async (colorScheme) => {
  const scaffold = await launchWebScaffold({
    extraOverlayPath: fileURLToPath(new URL('./pin-browse-picker.overlay.yml', import.meta.url)),
  })
  try {
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, colorScheme, locale: 'en-US' })
      const errors = watchConsole(page)
      await page.goto(scaffold.authenticatedUrl)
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
        const context = page.locator('[data-shell-context]')
        await expect.poll(() => context.locator(`[data-workspace-navigation="${mode}"]`).count()).toBe(1)
        expect(await context.isVisible()).toBe(mode !== 'sidebar')
        if (mode !== 'sidebar') {
          await page.reload()
          await page.locator(`[data-workspace-navigation="${mode}"]`).waitFor()
          expect(await context.isVisible()).toBe(true)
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
