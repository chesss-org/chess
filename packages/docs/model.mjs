import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

const LIKEC4 = 'likec4@1.62.0'
const ROOT = resolve(import.meta.dirname, '../..')
const SKIP_FILES = /\.(test|fake|stories|d)\.ts$/
const WIRING = /(\.module|\/main)\.ts$/
const DATA = /\/(entities|dto)\/|\.(types|interface|event|provider|config)\.ts$/
const UNMODELED = new Set(['infrastructure', 'config'])

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return ['node_modules', 'dist', '.turbo'].includes(e.name) ? [] : walk(join(dir, e.name))
    return e.name.endsWith('.ts') && !SKIP_FILES.test(e.name) ? [join(dir, e.name)] : []
  })

export const parentOf = (id) => id.slice(0, id.lastIndexOf('.'))

const within = (path, dir) => path === dir || path.startsWith(`${dir}/`)

export const verify = ({ elements, relations, apps, imports, dependencies, identifiers, deadLinks, steps = [] }) => {
  const problems = deadLinks.map((l) => `${l.id}: dead link ${l.url}`)
  const linked = elements.filter((e) => e.path)
  const owner = (path, app) =>
    linked
      .filter((e) => parentOf(e.id) === app && within(path, e.path))
      .sort((a, b) => b.path.length - a.path.length)[0]?.id
  const related = new Set(relations.map((r) => `${r.source} -> ${r.target}`))

  for (const app of apps) {
    for (const folder of app.folders) {
      if (!linked.some((e) => parentOf(e.id) === app.id && (within(e.path, folder) || within(folder, e.path)))) {
        problems.push(`${app.id}: ${folder} is not in the model`)
      }
    }
    const missing = new Map()
    for (const { from, to } of imports) {
      if (!within(from, app.path) || !within(to, app.path) || WIRING.test(from) || DATA.test(to)) continue
      const source = owner(from, app.id)
      const target = owner(to, app.id)
      if (!source || !target || source === target) continue
      const key = `${source} -> ${target}`
      if (!related.has(key) && !missing.has(key)) missing.set(key, `${from} imports ${to}`)
    }
    for (const [key, example] of missing) problems.push(`${key}: no such relationship, but ${example}`)
  }

  const byPath = new Map(linked.map((e) => [e.path, e.id]))
  for (const { from, to } of dependencies) {
    const [source, target] = [byPath.get(from), byPath.get(to)]
    if (source && target && !related.has(`${source} -> ${target}`)) {
      problems.push(`${source} -> ${target}: ${from}/package.json has this dependency, the model does not`)
    }
  }
  const known = new Set(dependencies.map((d) => `${byPath.get(d.from)} -> ${byPath.get(d.to)}`))
  for (const r of relations.filter((r) => r.kind === 'uses')) {
    const key = `${r.source} -> ${r.target}`
    if (!known.has(key)) problems.push(`${key}: in the model, but not in package.json`)
  }

  const touches = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`)
  for (const { flow, source, target } of steps) {
    const known = relations.some(
      (r) => (touches(r.source, source) && touches(r.target, target)) || (touches(r.source, target) && touches(r.target, source)),
    )
    if (!known) problems.push(`${flow}: step ${source} -> ${target} has no relationship in the model`)
  }

  for (const e of elements) {
    for (const name of e.text.match(/\b(?:[A-Z][a-z0-9]+){2,}\b/g) ?? []) {
      if (e.path && !identifiers.has(name)) problems.push(`${e.id}: description names ${name}, which is not in the code`)
    }
  }
  return problems
}

const toFile = (path) =>
  [path, `${path}.ts`, join(path, 'index.ts')].find((p) => existsSync(p) && statSync(p).isFile())

const load = () => {
  execFileSync('npx', ['-y', LIKEC4, 'validate', 'architecture'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] })
  const tmp = mkdtempSync(join(tmpdir(), 'likec4-'))
  try {
    execFileSync('npx', ['-y', LIKEC4, 'export', 'json', '--skip-layout', '-o', join(tmp, 'model.json'), 'architecture'], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    return JSON.parse(readFileSync(join(tmp, 'model.json'), 'utf8'))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const model = load()
  const fqn = (end) => (typeof end === 'string' ? end : end.model)
  const elements = Object.values(model.elements).map((e) => ({
    id: e.id,
    kind: e.kind,
    path: e.links?.[0] && relative(ROOT, resolve(ROOT, 'architecture', e.links[0].url)),
    text: `${e.title} ${e.description?.txt ?? ''}`,
  }))
  const relations = Object.values(model.relations).map((r) => ({ kind: r.kind, source: fqn(r.source), target: fqn(r.target) }))
  const packages = elements.filter((e) => e.path && existsSync(join(ROOT, e.path, 'package.json')))
  const apps = packages
    .filter((e) => elements.some((c) => c.path && parentOf(c.id) === e.id))
    .map((e) => ({
      id: e.id,
      path: e.path,
      folders: readdirSync(join(ROOT, e.path, 'src'), { withFileTypes: true })
        .filter((d) => d.isDirectory() && !UNMODELED.has(d.name))
        .map((d) => join(e.path, 'src', d.name)),
    }))
  const files = packages.flatMap((e) => walk(join(ROOT, e.path, 'src')))
  const imports = []
  const identifiers = new Set()
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const word of source.match(/\b[A-Z]\w+\b/g) ?? []) identifiers.add(word)
    for (const [, spec] of source.matchAll(/\bfrom '(\.[^']*)'/g)) {
      const target = toFile(resolve(dirname(file), spec))
      if (target) imports.push({ from: relative(ROOT, file), to: relative(ROOT, target) })
    }
  }
  const manifests = new Map(
    packages.map((e) => [JSON.parse(readFileSync(join(ROOT, e.path, 'package.json'), 'utf8')), e.path]),
  )
  const pathOf = new Map([...manifests].map(([m, path]) => [m.name, path]))
  const dependencies = [...manifests].flatMap(([m, path]) =>
    Object.keys({ ...m.dependencies, ...m.devDependencies })
      .filter((name) => pathOf.has(name))
      .map((name) => ({ from: path, to: pathOf.get(name) })),
  )
  const deadLinks = Object.values(model.elements).flatMap((e) =>
    (e.links ?? [])
      .filter((l) => l.url.startsWith('.') && !existsSync(resolve(ROOT, 'architecture', l.url)))
      .map((l) => ({ id: e.id, url: l.url })),
  )
  const steps = Object.values(model.views)
    .filter((v) => v._type === 'dynamic')
    .flatMap((v) => v.edges.map((e) => ({ flow: v.id, source: e.source, target: e.target })))
  const problems = verify({ elements, relations, apps, imports, dependencies, identifiers, deadLinks, steps })
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`model matches the code: ${elements.length} elements, ${imports.length} imports, ${steps.length} flow steps checked`)
  }
}
