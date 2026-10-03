/** Remove a build directory tree despite concurrent writers on macOS. */

import { rm } from 'node:fs/promises'

/**
 * Delete a directory tree, retrying the races Finder creates by writing `.DS_Store` during removal.
 *
 * `fs.rm` lists a directory before unlinking its entries, so a file created inside that window leaves the
 * directory non-empty and the call fails with ENOTEMPTY although the tree itself is removable. Build
 * directories are re-created immediately afterwards, so retrying suffices; any other failure stops the run.
 * @param directory - Absolute path to remove; a missing path succeeds.
 * @param options - Removal and timing seams, replaced in tests.
 * @param options.remove - Implementation that deletes the tree recursively.
 * @param options.pause - Delay between attempts.
 * @param options.attempts - Maximum attempts before the race is reported.
 * @returns Resolves once the tree is gone; rejects on a non-race failure or exhausted attempts.
 */
export async function removeTree(directory, {
  remove = path => rm(path, { recursive: true, force: true }),
  pause = () => new Promise(resolve => setTimeout(resolve, 200)),
  attempts = 10,
} = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await remove(directory)
      return
    }
    catch (error) {
      const code = error?.code
      if (code === 'ENOENT') return
      if (attempt >= attempts || (code !== 'ENOTEMPTY' && code !== 'EBUSY' && code !== 'ENOTDIR')) throw error
      await pause()
    }
  }
}
