/** Seams for removing a build directory tree. */
export interface RemoveTreeOptions {
  /** Implementation that deletes the tree recursively; defaults to `fs.rm` with `recursive` and `force`. */
  readonly remove?: ((directory: string) => Promise<void>)
  /** Delay between attempts; defaults to 200 milliseconds. */
  readonly pause?: (() => Promise<void>)
  /** Maximum attempts before a concurrent-writer race is reported. */
  readonly attempts?: number
}

/**
 * Delete a directory tree, retrying the races Finder creates by writing `.DS_Store` during removal.
 * @param directory - Absolute path to remove; a missing path succeeds.
 * @param options - Removal and timing seams.
 * @returns Resolves once the tree is gone; rejects on a non-race failure or exhausted attempts.
 */
export function removeTree(directory: string, options?: RemoveTreeOptions): Promise<void>
