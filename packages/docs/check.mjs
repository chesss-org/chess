import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const CHECKS = [['docs.mjs'], ['facts.mjs'], ['rules.mjs'], ['states.mjs'], ['map.mjs', '--check'], ['reference.mjs', '--check'], ['adr.mjs'], ['model.mjs'], ['stale.mjs']]

for (const [script, ...args] of CHECKS) {
  console.log(`\n${script}`)
  const { status } = spawnSync(process.execPath, [join(import.meta.dirname, script), ...args], { stdio: 'inherit' })
  if (status !== 0) process.exitCode = 1
}
