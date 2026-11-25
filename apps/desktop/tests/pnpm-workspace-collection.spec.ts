import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { Packager } from 'app-builder-lib'
import { PnpmNodeModulesCollector } from 'app-builder-lib/out/node-module-collector/pnpmNodeModulesCollector.js'
import type { PnpmDependency } from 'app-builder-lib/out/node-module-collector/types.js'
import { expect, it, onTestFinished } from 'vitest'

// Supply pnpm's workspace output without requiring an installation or a registry.
class FixtureCollector extends PnpmNodeModulesCollector {
  constructor(root: string, private readonly tree: PnpmDependency) {
    super(root, new Packager({ projectDir: root }).tempDirManager)
  }

  protected override async getDependenciesTree(): Promise<PnpmDependency> {
    return this.parseDependenciesTree(JSON.stringify([this.tree]))
  }

  protected override async asyncExec(): Promise<{ stdout: string; stderr: string }> {
    return { stdout: '11.28.5', stderr: '' }
  }
}

it.each([true, false])('packages a linked workspace export with an ancestor copy present: %s', async (shadowed) => {
  const root = await mkdtemp(join(tmpdir(), 'desktop-workspace-collection-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const workspace = join(root, 'workspace')
  const app = join(workspace, 'apps/desktop')
  const gateway = join(workspace, 'packages/gateway')
  const helper = join(workspace, 'packages/helper')
  const name = '@fixture/gateway'
  const helperName = '@fixture/helper'
  const version = '2.0.0'
  const manifest = { name, version, type: 'module', exports: { './stream-protocol': './stream.js' },
    dependencies: { [helperName]: 'workspace:*' } }
  const write = async (path: string, contents: string): Promise<void> => {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, contents)
  }
  await write(join(workspace, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n  - packages/*\n')
  await write(join(app, 'package.json'), JSON.stringify({ name: 'desktop-fixture', version, dependencies: { [name]: 'workspace:*' } }))
  await write(join(gateway, 'package.json'), JSON.stringify(manifest))
  await write(join(gateway, 'stream.js'), `export { value } from '${helperName}';\n`)
  await write(join(helper, 'package.json'), JSON.stringify({ name: helperName, version, type: 'module', exports: './index.js' }))
  await write(join(helper, 'index.js'), 'export const value = "workspace stream";\n')
  for (const [parent, dependency, target] of [[app, name, gateway], [gateway, helperName, helper]] as const) {
    const link = join(parent, 'node_modules', dependency)
    await mkdir(dirname(link), { recursive: true })
    await symlink(target, link, 'junction')
  }
  if (shadowed) {
    await write(join(root, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '1.0.0', exports: './index.js' }))
    await write(join(root, 'node_modules', helperName, 'package.json'), JSON.stringify({ name: helperName, version: '1.0.0', exports: './index.js' }))
  }
  const tree: PnpmDependency = { name: 'desktop-fixture', from: app, resolved: app, version, path: app, dependencies: {
    [name]: { name, from: name, resolved: gateway, version: 'link:../../packages/gateway', path: gateway, dependencies: {
      [helperName]: { name: helperName, from: helperName, resolved: helper, version: 'link:../helper', path: helper },
    } },
  } }
  const { nodeModules } = await new FixtureCollector(app, tree).getNodeModules({ packageName: 'desktop-fixture' })
  const collected = nodeModules.find(entry => entry.name === name)!
  expect(collected.dir).toBe(await realpath(gateway))
  expect(JSON.parse(await readFile(join(collected.dir, 'package.json'), 'utf8'))).toEqual(manifest)
  expect(nodeModules.find(entry => entry.name === helperName)?.dir).toBe(await realpath(helper))

  const packaged = join(root, 'packaged')
  await mkdir(join(packaged, 'node_modules/@fixture'), { recursive: true })
  for (const entry of nodeModules) {
    await cp(entry.dir, join(packaged, 'node_modules', entry.name), {
      recursive: true, filter: source => basename(source) !== 'node_modules',
    })
  }
  const output = execFileSync(process.execPath, ['--input-type=module', '-e',
    `console.log((await import('${name}/stream-protocol')).value)`], { cwd: packaged, encoding: 'utf8' })
  expect(output.trim()).toBe('workspace stream')
})
