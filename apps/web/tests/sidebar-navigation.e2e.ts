/** Keyless regression coverage for resident controls and workspace navigation. */
import { fileURLToPath } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, type Locator, type Page } from 'playwright'
import { expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { launchWebScaffold, seedSession, watchConsole } from './scaffold.ts'
import { openSettings } from './support.ts'
import { createChatScrollFixture } from './chat-scroll-fixture.ts'

async function chooseWorkspaceNavigation(page: Page, setting: Locator, label: string) {
  const trigger = setting.getByRole('button')
  await trigger.click()
  await page.getByRole('menuitem', { name: label, exact: true }).click()
  await expect.poll(() => trigger.innerText()).toBe(label)
  expect(await trigger.getAttribute('aria-expanded')).toBe('false')
  expect(await trigger.evaluate(element => document.activeElement === element)).toBe(true)
}

async function expectTitleToFollowSidebar(opener: Locator, from: number, to: number) {
  const page = opener.page()
  const oneshot = await page.evaluateHandle(() => {
    const toggle = document.querySelector('[data-sidebar-opener]')!
    const frame = toggle.closest('[data-sidebar-resident-controls]')!
    const sidebar = frame.querySelector('[data-slot="sidebar"]')!.parentElement!
    const center = frame.querySelector('[data-rightbar-col]')!.previousElementSibling!
    const header = frame.querySelector('[data-conversation-header-leading]')!.closest('header')!
    const title = header.querySelector('[data-conversation-title-row]')!
    const read = () => ({
      width: sidebar.getBoundingClientRect().width,
      titleX: title.getBoundingClientRect().left,
      topRadius: parseFloat(getComputedStyle(center).borderTopLeftRadius),
      bottomRadius: parseFloat(getComputedStyle(center).borderBottomLeftRadius),
      railFill: getComputedStyle(sidebar).getPropertyValue('--dsh-sidebar-rail-fill'),
    })
    const samples = [read()]
    const trajectory = new Promise<typeof samples>((resolve) => {
      const collect = () => {
        samples.push(read())
        if (frame.hasAttribute('data-animating')) requestAnimationFrame(collect)
        else resolve(samples)
      }
      toggle.addEventListener('click', () => requestAnimationFrame(collect), { once: true })
    })
    return { trajectory }
  })
  try {
    await opener.click()
    const samples = await oneshot.evaluate(tap => tap.trajectory)
    expect(samples[0]?.width).toBe(from)
    expect(samples.at(-1)?.width).toBe(to)
    expect(samples.some(({ width }) => width > Math.min(from, to) && width < Math.max(from, to))).toBe(true)
    for (const { width, topRadius, bottomRadius, railFill } of samples) {
      const closedWidth = Math.min(from, to)
      const openProgress = (width - closedWidth) / (Math.max(from, to) - closedWidth)
      expect(topRadius).toBeCloseTo(12 * openProgress, 1)
      expect(bottomRadius).toBe(topRadius)
      if (closedWidth > 0) {
        const channels = railFill.match(/[\d.]+/g)?.map(Number)
        expect(channels?.length).toBeGreaterThanOrEqual(3)
        expect(channels?.[3] ?? 1).toBeCloseTo(1 - openProgress, 2)
      }
    }
    const direction = Math.sign(to - from)
    const reverseMotion = samples.slice(1).reduce((distance, { titleX }, index) =>
      distance + Math.max(0, direction * (samples[index]!.titleX - titleX)), 0)
    expect(reverseMotion, JSON.stringify(samples)).toBeLessThanOrEqual(1)
  } finally {
    await oneshot.dispose()
  }
}

async function expectDockToFollowTrack(page: Page) {
  await page.setViewportSize({ width: 1025, height: 850 })
  const opener = page.locator('[data-sidebar-right-expand]')
  await page.locator('[data-sidebar-right-panel]').waitFor({ state: 'attached' })
  const trajectory = await opener.evaluateHandle((toggle) => {
    const frame = toggle.closest('[data-sidebar-resident-controls]')!
    const track = frame.querySelector('[data-rightbar-col]')!
    const center = track.previousElementSibling!
    const more = center.querySelector('button[aria-label="More actions"]')!
    const panel = track.querySelector('[data-sidebar-right-panel]')!
    const read = () => {
      const handle = frame.querySelector('[data-side="rightbar"]')?.getBoundingClientRect()
      return {
        center: center.getBoundingClientRect().right,
        dock: panel.getBoundingClientRect().left,
        more: more.getBoundingClientRect().left,
        handle: handle && handle.left + handle.width / 2,
      }
    }
    const motion = new Promise<ReturnType<typeof read>[]>((resolve) => {
      toggle.addEventListener('click', () => {
        const samples = [read()]
        const start = performance.now()
        const collect = () => {
          samples.push(read())
          if (performance.now() - start < 400 || frame.hasAttribute('data-animating')) requestAnimationFrame(collect)
          else resolve(samples)
        }
        requestAnimationFrame(collect)
      }, { once: true, capture: true })
    })
    return { motion }
  })
  try {
    await opener.click()
    const samples = await trajectory.evaluate(result => result.motion)
    expect(samples[0]?.center).toBe(1025)
    expect(samples.at(-1)?.center).toBe(680)
    expect(samples.some(({ center }) => center < 1025 && center > 680)).toBe(true)
    for (const [index, sample] of samples.entries()) {
      expect(Math.abs(sample.dock - sample.center)).toBeLessThanOrEqual(1)
      if (sample.handle !== undefined) expect(Math.abs(sample.handle - sample.center)).toBeLessThanOrEqual(1)
      if (index === 0) continue
      const previous = samples[index - 1]!
      expect(sample.center - previous.center).toBeLessThanOrEqual(1)
      expect(sample.more - previous.more).toBeLessThanOrEqual(1)
    }
    expect(await opener.isVisible()).toBe(false)
    await page.locator('[data-sidebar-right-toggle]').click()
    await opener.waitFor()
    await expect.poll(() => page.locator('[data-rightbar-col]').evaluate(el => el.getBoundingClientRect().width)).toBe(0)
  } finally {
    await trajectory.dispose()
  }
  await page.setViewportSize({ width: 1280, height: 850 })
}

async function expectResidentToggleToStayFixed(page: Page) {
  const control = page.locator('[data-sidebar-right-control]')
  const identity = await control.elementHandle()
  expect(identity).not.toBeNull()
  for (const expanded of [true, false]) {
    const trajectory = await control.evaluateHandle((button) => {
      const frame = button.closest('[data-sidebar-resident-controls]')!
      const read = () => {
        const rect = button.getBoundingClientRect()
        const icon = button.querySelector('svg')!.getBoundingClientRect()
        return { box: [rect.x, rect.y, rect.width, rect.height], icon: [icon.x, icon.y, icon.width, icon.height],
          same: button === frame.querySelector('[data-sidebar-right-control]'),
          count: frame.querySelectorAll('[data-sidebar-right-control]').length,
          visible: getComputedStyle(button).visibility === 'visible' && rect.width > 0 && rect.x >= 0 && rect.right <= innerWidth,
          hit: button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) }
      }
      const before = read()
      const motion = new Promise<{ before: typeof before; samples: typeof before[] }>((resolve) => {
        button.addEventListener('click', () => {
          const samples = [read()]
          const start = performance.now()
          const collect = () => {
            samples.push(read())
            if (performance.now() - start < 400 || (frame.hasAttribute('data-animating') && performance.now() - start < 1500)) requestAnimationFrame(collect)
            else resolve({ before, samples })
          }
          requestAnimationFrame(collect)
        }, { capture: true, once: true })
      })
      return { motion }
    })
    try {
      await control.click()
      const { before, samples } = await trajectory.evaluate(value => value.motion)
      expect(samples.length).toBeGreaterThan(3)
      for (const sample of samples) {
        expect(sample.box).toEqual(before.box)
        expect(sample.icon).toEqual(before.icon)
        expect(sample.same && sample.visible && sample.hit).toBe(true)
        expect(sample.count).toBe(1)
      }
      expect(await control.getAttribute('aria-expanded')).toBe(String(expanded))
      expect(await identity!.evaluate(button => button === document.querySelector('[data-sidebar-right-control]'))).toBe(true)
    } finally {
      await trajectory.dispose()
    }
  }
  await identity?.dispose()
}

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
      await expectDockToFollowTrack(page)
      await expectResidentToggleToStayFixed(page)
      const sidebar = page.locator('[data-slot="sidebar"]').locator('..')
      const original = await opener.elementHandle()
      const before = await opener.boundingBox()
      await expectTitleToFollowSidebar(opener, 280, 56)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(56)
      const plugins = sidebar.getByRole('button', { name: 'Plugins', exact: true })
      await plugins.click({ trial: true })
      expect(await plugins.textContent()).toBe('')
      expect(await sidebar.getAttribute('inert')).toBeNull()
      expect(await opener.boundingBox()).toEqual(before)
      expect(await opener.evaluate((el, previous) => el === previous, original)).toBe(true)
      await expectTitleToFollowSidebar(opener, 56, 280)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(280)

      await openSettings(page, 'en')
      const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
      const keepIcons = settings.getByRole('switch', { name: 'Keep icons when the left sidebar is collapsed', exact: true })
      const textStyle = (label: string) => settings.getByText(label, { exact: true }).evaluate((element) => {
        const style = getComputedStyle(element)
        return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight]
      })
      expect(await textStyle('Workspace navigation')).toEqual(await textStyle('Work details'))
      expect(await textStyle('Keep icons when the left sidebar is collapsed')).toEqual(await textStyle('Work details'))
      const workspaceSelect = settings.getByRole('group', { name: 'Workspace navigation', exact: true }).getByRole('button')
      const workDetailsSelect = settings.getByRole('group', { name: 'Work details', exact: true }).getByRole('button')
      expect((await workspaceSelect.boundingBox())?.height).toBe((await workDetailsSelect.boundingBox())?.height)
      await workspaceSelect.click()
      await page.getByRole('menuitem', { name: 'Toolbar tabs', exact: true }).waitFor()
      await page.keyboard.press('Escape')
      expect(await workspaceSelect.getAttribute('aria-expanded')).toBe('false')
      expect(await settings.isVisible()).toBe(true)
      expect(await keepIcons.getAttribute('aria-checked')).toBe('true')
      await keepIcons.click()
      await settings.getByRole('button', { name: 'Close', exact: true }).click()
      await page.reload()
      await row.click()
      await opener.waitFor()
      await expectTitleToFollowSidebar(opener, 280, 0)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(0)
      expect(await sidebar.getAttribute('inert')).not.toBeNull()
      expect(await opener.boundingBox()).toEqual(before)
      await expectTitleToFollowSidebar(opener, 0, 280)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(280)

      // The preload marker tests macOS CSS geometry, without pretending this is Electron.
      await page.evaluate(() => { document.documentElement.dataset.platform = 'darwin' })
      const nativeSeat = await opener.boundingBox()
      expect(nativeSeat?.x).toBe(88)
      expect(nativeSeat!.y + nativeSeat!.height / 2).toBe(23)
      await expectTitleToFollowSidebar(opener, 280, 0)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(0)
      expect(await opener.boundingBox()).toEqual(nativeSeat)
      expect(await page.locator('[data-shell-leading] button:visible').count()).toBe(1)
      await expectTitleToFollowSidebar(opener, 0, 280)
      await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(280)
      expect(await opener.boundingBox()).toEqual(nativeSeat)
      await page.evaluate(() => { delete document.documentElement.dataset.platform })
      await original?.dispose()

      for (const [label, mode] of [['Toolbar switcher', 'switcher'], ['Toolbar tabs', 'tabs'], ['Sidebar list', 'sidebar']] as const) {
        await openSettings(page, 'en')
        const dialog = page.getByRole('dialog', { name: 'Settings', exact: true })
        const setting = dialog.getByRole('group', { name: 'Workspace navigation', exact: true })
        await chooseWorkspaceNavigation(page, setting, label)
        await dialog.getByRole('button', { name: 'Close', exact: true }).click()
        const header = page.locator('header').filter({ has: page.locator('[data-conversation-tabs]') })
        const context = header.locator('[data-conversation-header-leading]')
        expect(await page.locator('[data-shell-context]').count()).toBe(0)
        await expect.poll(() => context.locator(`[data-workspace-navigation="${mode}"]`).count()).toBe(mode === 'sidebar' ? 0 : 1)
        if (mode !== 'sidebar') {
          const geometry = await header.evaluate((element) => {
            const workspace = element.querySelector('[data-workspace-navigation]')!.getBoundingClientRect()
            const title = element.querySelector('[data-conversation-title-row]')!.getBoundingClientRect()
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

it.each(['switcher', 'tabs'] as const)('opens a ready composer for an unvisited toolbar workspace (%s)', async (mode) => {
  const scaffold = await launchWebScaffold()
  try {
    await scaffold.ctx.workspaceRegistry.create(scaffold.workspaceCwd)
    const history = await readFile(new URL('../../../snapshots/web/fresh-round-trip/session.v3.jsonl', import.meta.url), 'utf8')
    const initialSession = await seedSession(scaffold, history, 'sidebar-navigation-initial-workspace')
    const destination = join(scaffold.workspaceCwd, 'pojia')
    await mkdir(destination)
    const workspace = await scaffold.ctx.workspaceRegistry.create(destination)
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, locale: 'en-US' })
      await page.goto(scaffold.authenticatedUrl)
      const initialRow = page.locator(`[data-row-key="session:${initialSession}"]`)
      await expect.poll(async () => {
        if (await initialRow.isVisible()) return true
        const ungrouped = page.locator('[data-row-key="workspace:"][aria-expanded="false"]')
        if (await ungrouped.count()) await ungrouped.click()
        return initialRow.isVisible()
      }).toBe(true)
      await initialRow.click()
      await page.locator('[data-conversation-tabs]').waitFor()
      await openSettings(page, 'en')
      const dialog = page.getByRole('dialog', { name: 'Settings', exact: true })
      const setting = dialog.getByRole('group', { name: 'Workspace navigation', exact: true })
      await chooseWorkspaceNavigation(page, setting, mode === 'tabs' ? 'Toolbar tabs' : 'Toolbar switcher')
      await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      const toolbar = page.locator(`[data-workspace-navigation="${mode}"]`)
      if (mode === 'tabs') await toolbar.getByText('Ungrouped', { exact: true }).hover({ position: { x: 8, y: 12 } })
      await toolbar.getByRole('button', { name: mode === 'tabs' ? 'Open workspace' : 'Toolbar switcher', exact: true }).click()
      await page.getByRole('menuitem', { name: 'pojia', exact: true }).click()
      const conversation = page.locator('[data-conversation-content]')
      const chip = conversation.getByRole('button', { name: 'Choose workspace', exact: true })
      await expect.poll(() => chip.textContent(), { timeout: 3000 }).toBe('pojia')
      const composer = conversation.locator('[data-composer-input][contenteditable="true"]')
      await composer.fill('A draft in the selected workspace')
      const sessionId = await conversation.getAttribute('data-conversation-session')
      expect(sessionId).not.toBeNull()
      expect(workspace.sessionIds).toContain(sessionId)
      expect(scaffold.ctx.sessions.get(brandString<SessionId>(sessionId!))?.header.cwd).toBe(destination)
      await page.reload()
      await expect.poll(() => chip.textContent()).toBe('pojia')
      await composer.waitFor()
    } finally {
      await browser.close()
    }
  } finally {
    await scaffold.close()
  }
})

it('moves the turn directory into the icon rail and manages five Session tabs through the Workspace menu', async () => {
  const scaffold = await launchWebScaffold()
  try {
    const alpha = await scaffold.ctx.workspaceRegistry.create(scaffold.workspaceCwd)
    await alpha.setTitle('Alpha workspace')
    const betaPath = join(scaffold.workspaceCwd, 'beta')
    await mkdir(betaPath)
    await scaffold.ctx.workspaceRegistry.create(betaPath)
    for (const title of ['Foxtrot', 'Echo', 'Delta', 'Charlie', 'Bravo', 'Alpha']) {
      const fixture = await createChatScrollFixture({ markerPrefix: title, title, turns: title === 'Alpha' ? 44 : 2 })
      const id = await seedSession(scaffold, fixture.log, 'toolbar-session-' + title.toLowerCase())
      await alpha.attachSession(id)
      // Reflect titles from the recorded log, as the Host does after the Session is first opened.
      if (title !== 'Alpha') await scaffold.ctx.sessionController.resolveAgent(id)
    }
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1640, height: 900 }, locale: 'en-US' })
      const errors = watchConsole(page)
      await page.goto(scaffold.authenticatedUrl)
      const initial = page.locator('[data-row-key="session:toolbar-session-alpha"]')
      const group = page.locator('[data-row-key="workspace:' + alpha.id + '"]')
      await expect.poll(async () => {
        if (await initial.isVisible()) return true
        if (await group.getAttribute('aria-expanded') === 'false') await group.click()
        return initial.isVisible()
      }).toBe(true)
      await initial.click()
      const viewTabs = page.locator('[data-conversation-tabs]')
      for (const view of ['Trajectory', 'Chat']) {
        const tab = viewTabs.getByRole('tab', { name: view })
        await tab.click()
        expect(await tab.getAttribute('aria-selected')).toBe('true')
        const decoration = await tab.evaluate(el => ({
          after: getComputedStyle(el, '::after').content,
          line: getComputedStyle(el).textDecorationLine,
          bottomBorder: getComputedStyle(el).borderBottomWidth,
        }))
        expect(decoration).toEqual({ after: 'none', line: 'none', bottomBorder: '0px' })
      }

      const turnNavigation = page.getByRole('navigation', { name: 'Turn navigation' })
      await turnNavigation.waitFor()
      expect(await page.locator('[data-turn-rail-target]').count()).toBe(0)
      const sidebar = page.locator('[data-slot="sidebar"]').locator('..')
      await page.locator('[data-sidebar-opener]').click()
      const target = page.locator('[data-turn-rail-target]')
      const mark = target.getByRole('button').last()
      await mark.waitFor()
      expect(await turnNavigation.count()).toBe(1)
      await mark.hover()
      const preview = page.locator('[role="tooltip"]').filter({ hasText: 'CHAT_SCROLL_' })
      await expect.poll(async () => {
        const [markBox, sidebarBox, previewBox] = await Promise.all([mark.boundingBox(), sidebar.boundingBox(), preview.boundingBox()])
        return {
          railWidth: sidebarBox?.width,
          markStartsInsideRail: markBox !== null && sidebarBox !== null && markBox.x >= sidebarBox.x,
          markEndsInsideRail: markBox !== null && sidebarBox !== null && markBox.x + markBox.width <= sidebarBox.x + sidebarBox.width,
          previewOffset: previewBox === null || sidebarBox === null ? null : Math.round(previewBox.x - sidebarBox.x - sidebarBox.width),
        }
      }).toMatchObject({ railWidth: 56, markStartsInsideRail: true, markEndsInsideRail: true, previewOffset: expect.any(Number) })
      const railRight = await sidebar.evaluate(el => el.getBoundingClientRect().right)
      expect((await preview.boundingBox())?.x).toBeGreaterThanOrEqual(railRight)
      const firstTurn = target.getByRole('button', { name: /^(Load and jump|Jump) to turn 1$/ })
      await target.locator('[class*="scroller"]').hover()
      await page.mouse.wheel(0, -500)
      await firstTurn.click()
      await expect.poll(() => firstTurn.getAttribute('aria-current'), { timeout: 15_000 }).toBe('true')

      await openSettings(page, 'en')
      const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
      const keepIcons = settings.getByRole('switch', { name: 'Keep icons when the left sidebar is collapsed' })
      await keepIcons.click()
      await chooseWorkspaceNavigation(page, settings.getByRole('group', { name: 'Workspace navigation', exact: true }), 'Toolbar tabs')
      await settings.getByRole('button', { name: 'Close', exact: true }).click()
      await target.waitFor({ state: 'detached' })
      await turnNavigation.waitFor()
      const toolbar = page.locator('[data-workspace-navigation="tabs"]').first()
      const alphaTab = toolbar.getByRole('button', { name: 'Alpha workspace', exact: true })
      const workspaceSwitcher = toolbar.getByRole('button', { name: 'Toolbar switcher', exact: true })
      const revealSwitcher = async () => {
        await alphaTab.hover({ position: { x: 8, y: 12 } })
        await workspaceSwitcher.click()
      }
      const openHistory = async (title: string) => {
        await revealSwitcher()
        await page.getByRole('menuitem', { name: 'Show sessions in Alpha workspace', exact: true }).click()
        await expect.poll(() => page.getByRole('menuitem').allTextContents()).toContain(title)
        await page.getByRole('menuitem', { name: title, exact: true }).click()
      }
      for (const title of ['Bravo', 'Charlie', 'Delta', 'Echo']) await openHistory(title)
      const tabs = toolbar.getByRole('tablist', { name: 'Sessions', exact: true })
      const names = () => tabs.getByRole('tab').allTextContents()
      await expect.poll(names).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'])
      const echo = tabs.getByRole('tab', { name: 'Echo', exact: true })
      const echoGroup = echo.locator('..')
      const workspaceActions = toolbar.getByRole('button', { name: 'Workspace actions for Alpha workspace', exact: true })
      const sessionActions = echoGroup.getByRole('button', { name: 'Session actions for Echo', exact: true })
      const archive = echoGroup.getByRole('button', { name: 'Archive session', exact: true })
      const pin = echoGroup.getByRole('button', { name: 'Pin session', exact: true })
      const actionOpacity = (button: Locator) => button.evaluate(el => getComputedStyle(el.parentElement!).opacity)
      await page.mouse.click(600, 650)
      for (const button of [workspaceActions, sessionActions, archive, pin]) {
        expect(await actionOpacity(button), await button.getAttribute('aria-label') ?? '').toBe('0')
      }
      await alphaTab.hover({ position: { x: 8, y: 12 } })
      for (const name of ['Toolbar switcher', 'Open workspace', 'Close workspace tab', 'New session in Alpha workspace']) {
        await toolbar.getByRole('button', { name, exact: true }).click({ trial: true })
      }
      await workspaceActions.click()
      await page.getByRole('menuitem', { name: 'Rename', exact: true }).waitFor()
      await page.keyboard.press('Escape')
      await echo.hover({ position: { x: 8, y: 12 } })
      await sessionActions.click()
      await page.getByRole('menuitem', { name: 'Rename', exact: true }).waitFor()
      await page.keyboard.press('Escape')
      await pin.click()
      const unpin = echoGroup.getByRole('button', { name: 'Unpin session', exact: true })
      await unpin.waitFor()
      await unpin.click()
      await pin.waitFor()
      await archive.click()
      await expect.poll(names).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
      await expect.poll(() => tabs.getByRole('tab', { selected: true }).textContent()).toBe('Delta')
      await revealSwitcher()
      await page.getByRole('menuitem', { name: 'Show sessions in Alpha workspace', exact: true }).click()
      await page.getByRole('menuitem', { name: /Echo.*Archived/i }).click()
      await page.getByRole('menuitem', { name: 'Echo', exact: true }).click()
      await expect.poll(names).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'])
      await page.locator('[data-sidebar-opener]').click()
      await openSettings(page, 'en')
      await keepIcons.click()
      await settings.getByRole('button', { name: 'Close', exact: true }).click()
      await page.locator('[data-sidebar-opener]').click()
      await target.waitFor()
      await tabs.getByRole('tab', { name: 'Charlie', exact: true }).click({ position: { x: 8, y: 12 } })
      await sidebar.getByRole('button', { name: /^New session$/i }).click()
      await expect.poll(names).toEqual(['Alpha', 'Bravo', 'Charlie', 'New Session', 'Delta'])

      const composer = page.locator('[data-composer-input][contenteditable="true"]')
      const conversation = page.locator('[data-conversation-content]')
      const blank = tabs.getByRole('tab', { name: 'New Session', exact: true })
      await expect.poll(() => blank.getAttribute('aria-selected')).toBe('true')
      await expect.poll(() => conversation.getAttribute('data-conversation-session')).toMatch(/^session-/)
      const draftSession = await conversation.getAttribute('data-conversation-session')
      await composer.fill('draft in a separate tab')
      await blank.dblclick({ position: { x: 8, y: 12 } })
      await page.getByRole('textbox', { name: 'Session name', exact: true }).fill('Local draft')
      await page.getByRole('textbox', { name: 'Session name', exact: true }).press('Enter')
      await expect.poll(names).toEqual(['Alpha', 'Bravo', 'Charlie', 'Local draft', 'Delta'])
      await openHistory('Echo')
      await expect.poll(names).toEqual(['Bravo', 'Charlie', 'Local draft', 'Delta', 'Echo'])
      await tabs.getByRole('tab', { name: 'Local draft', exact: true }).click({ position: { x: 8, y: 12 } })
      await expect.poll(() => composer.textContent()).toBe('draft in a separate tab')

      await alphaTab.dblclick({ position: { x: 8, y: 12 } })
      await page.getByRole('textbox', { name: 'Workspace name', exact: true }).fill('Renamed workspace')
      await page.getByRole('textbox', { name: 'Workspace name', exact: true }).press('Enter')
      const renamed = toolbar.getByRole('button', { name: 'Renamed workspace', exact: true })
      await renamed.waitFor()
      expect(alpha.title).toBe('Renamed workspace')
      await expect.poll(() => conversation.getAttribute('data-conversation-session')).toBe(draftSession)
      const persisted = () => page.evaluate(id => ({
        session: JSON.parse(localStorage.getItem('dsh.sessions.current') ?? '{}').sessionId,
        draft: JSON.parse(localStorage.getItem(`dsh.conversation.${id}`) ?? '{}').draft?.text,
      }), draftSession)
      await expect.poll(persisted).toEqual({ session: draftSession, draft: 'draft in a separate tab' })
      await page.reload()
      await renamed.waitFor()
      await expect.poll(async () => ({
        session: await conversation.getAttribute('data-conversation-session'),
        draft: await composer.textContent(),
      }), { timeout: 15_000 }).toEqual({ session: draftSession, draft: 'draft in a separate tab' })
      await tabs.getByRole('tab', { name: 'Local draft', exact: true }).hover({ position: { x: 8, y: 12 } })
      await tabs.getByRole('button', { name: 'Close session tab Local draft', exact: true }).click()
      await expect.poll(names).not.toContain('Local draft')
      await renamed.hover({ position: { x: 8, y: 12 } })
      await workspaceSwitcher.click()
      await page.getByRole('menuitem', { name: 'Show sessions in Renamed workspace', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Local draft', exact: true }).click()
      await expect.poll(() => composer.textContent()).toBe('draft in a separate tab')
      await page.setViewportSize({ width: 720, height: 850 })
      await expect.poll(async () => tabs.getByRole('tab').count()).toBeLessThan(5)
      expect(await tabs.getByRole('tab', { selected: true }).textContent()).toBe('Local draft')
      await renamed.hover({ position: { x: 8, y: 12 } })
      await workspaceSwitcher.click()
      await page.getByRole('menuitem', { name: 'beta', exact: true }).click()
      await toolbar.getByRole('button', { name: 'beta', exact: true }).waitFor()
      expect(errors.pageErrors).toEqual([])
    } finally {
      await browser.close()
    }
  } finally {
    await scaffold.close()
  }
})
