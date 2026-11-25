// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { SkillBrowser, SkillBrowserTitle, type SkillBrowserProps, type SkillCatalogSnapshot } from '../src/client/SkillBrowser.tsx'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

function props(catalog: SkillCatalogSnapshot, visible = true): SkillBrowserProps {
  return {
    useCatalog: selector => selector(catalog),
    useTabInfo: (() => ({ tab: { visible } })) as SkillBrowserProps['useTabInfo'],
    loadCatalog: vi.fn(), addSkill: vi.fn(() => true), previewSkill: vi.fn(),
    t: makeTranslate(en),
  } as SkillBrowserProps
}

const ready: SkillCatalogSnapshot = { status: 'ready', entries: [
  { name: 'commit-helper', description: 'Prepare a commit', modelInvocable: true, path: '/skills/commit/SKILL.md' },
  { name: 'code-review', description: 'Inspect changes', whenToUse: 'Review branches', modelInvocable: false },
] }

describe('Session skill browser', () => {
  it('names its tab with the existing skill glyph and does not restart a pending read', () => {
    const p = props({ status: 'loading' })
    const view = render(<><SkillBrowserTitle t={p.t} /><SkillBrowser {...p} /></>)
    expect(screen.getAllByText('Session skills')).toHaveLength(2)
    expect(view.container.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Loading skills')
    expect(p.loadCatalog).not.toHaveBeenCalled()
  })

  it('keeps skill metadata, searches names and descriptions, and exposes only supported file previews', () => {
    const p = props(ready)
    const view = render(<SkillBrowser {...p} />)
    expect(view.container).toMatchSnapshot()
    expect(screen.getByText('user-only')).toBeTruthy()
    expect(screen.getByText('Review branches')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Preview file' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Preview file' }))
    expect(p.previewSkill).toHaveBeenCalledWith('commit-helper')
    const search = screen.getByRole('searchbox')
    fireEvent.change(search, { target: { value: 'inspect' } })
    expect(screen.queryByText('/commit-helper')).toBeNull()
    expect(screen.getByText('/code-review')).toBeTruthy()
    fireEvent.change(search, { target: { value: 'cmth' } })
    expect(screen.getByText('/commit-helper')).toBeTruthy()
    fireEvent.change(search, { target: { value: 'absent' } })
    expect(screen.getByRole('status').textContent).toBe('No matching skills')
  })

  it('requests only a visible idle tab and leaves failed loads to an explicit retry', () => {
    const p = props({ status: 'idle' }, false)
    const view = render(<SkillBrowser {...p} />)
    expect(p.loadCatalog).not.toHaveBeenCalled()
    view.rerender(<SkillBrowser {...p} useTabInfo={props({ status: 'idle' }).useTabInfo} />)
    expect(p.loadCatalog).toHaveBeenCalledTimes(1)
    const failed = props({ status: 'error' })
    view.rerender(<SkillBrowser {...failed} />)
    expect(failed.loadCatalog).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('Could not load skills')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(failed.loadCatalog).toHaveBeenCalledTimes(1)
  })

  it('distinguishes an empty catalog from a child Session that cannot query skills', () => {
    const view = render(<SkillBrowser {...props({ status: 'ready', entries: [] })} />)
    expect(screen.getByRole('status').textContent).toBe('No skills available in this session')
    view.rerender(<SkillBrowser {...props({ status: 'unavailable' })} />)
    expect(screen.getByRole('status').textContent).toBe('Browse skills in an ordinary session')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('reports blocked insertion beside retained content and retries the named entry', () => {
    const p = props(ready)
    vi.mocked(p.addSkill).mockReturnValueOnce(false)
    render(<SkillBrowser {...p} />)
    const row = screen.getByText('/code-review').closest('li')
    if (row === null) throw new Error('Skill row missing')
    fireEvent.click(within(row).getByRole('button', { name: 'Add to composer' }))
    expect(p.addSkill).toHaveBeenCalledWith('code-review')
    expect(screen.getByRole('alert').textContent).toContain('cannot be edited')
    expect(screen.getByText('/commit-helper')).toBeTruthy()
    fireEvent.click(within(row).getByRole('button', { name: 'Add to composer' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
