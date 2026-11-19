import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { removeTree } from '../scripts/remove-tree.mjs'

function raceError(code: string): Error {
  return Object.assign(new Error(`removed tree failed: ${code}`), { code })
}

describe('build tree removal', () => {
  it('deletes a nested tree through the default removal', async () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-remove-tree-'))
    mkdirSync(join(root, 'runtime', 'bin'), { recursive: true })
    writeFileSync(join(root, 'runtime', 'bin', 'node'), 'binary')
    await removeTree(root)
    expect(existsSync(root)).toBe(false)
  })
  it('retries until a concurrent writer stops refilling the directory', async () => {
    const remove = vi.fn<(directory: string) => Promise<void>>()
      .mockRejectedValueOnce(raceError('ENOTEMPTY'))
      .mockRejectedValueOnce(raceError('EBUSY'))
      .mockResolvedValue(undefined)
    const pause = vi.fn(async () => {})
    await removeTree('/build/targets/mac-x64/runtime', { remove, pause, attempts: 5 })
    expect(remove).toHaveBeenCalledTimes(3)
    expect(pause).toHaveBeenCalledTimes(2)
  })
  it('treats an already absent tree as removed', async () => {
    const remove = vi.fn(async () => { throw raceError('ENOENT') })
    const pause = vi.fn(async () => {})
    await removeTree('/build/targets/mac-x64/runtime', { remove, pause })
    expect(remove).toHaveBeenCalledTimes(1)
    expect(pause).not.toHaveBeenCalled()
  })
  it.each(['EACCES', 'EPERM'])('stops at once on %s', async (code) => {
    const remove = vi.fn(async () => { throw raceError(code) })
    await expect(removeTree('/build/targets/mac-x64/runtime', { remove, pause: async () => {} }))
      .rejects.toThrow(code)
    expect(remove).toHaveBeenCalledTimes(1)
  })
  it('reports the race after the attempts are exhausted', async () => {
    const remove = vi.fn(async () => { throw raceError('ENOTEMPTY') })
    const pause = vi.fn(async () => {})
    await expect(removeTree('/build/targets/mac-x64/runtime', { remove, pause, attempts: 3 }))
      .rejects.toThrow('ENOTEMPTY')
    expect(remove).toHaveBeenCalledTimes(3)
    expect(pause).toHaveBeenCalledTimes(2)
  })
})
