import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

const LIKEC4 = 'likec4@1.62.0'
const args = process.argv.slice(2)
const check = args.includes('--check')
const wsIndex = args.indexOf('--workspace')
const workspace = resolve(wsIndex >= 0 ? args[wsIndex + 1] : 'architecture')
const docsDir = resolve('docs')
const MARKER = /<!-- likec4 view=(\w+) -->[\s\S]*?<!-- \/likec4 -->/g

const COLORS = {
  primary: ['#3b82f6', '#1d4ed8', '#eff6ff'],
  secondary: ['#0ea5e9', '#0369a1', '#f0f9ff'],
  sky: ['#0284c7', '#075985', '#f0f9ff'],
  amber: ['#b45309', '#78350f', '#fffbeb'],
  green: ['#15803d', '#14532d', '#f0fdf4'],
  indigo: ['#6366f1', '#3730a3', '#eef2ff'],
  slate: ['#64748b', '#334155', '#f8fafc'],
  gray: ['#737373', '#404040', '#fafafa'],
  muted: ['#94a3b8', '#475569', '#0f172a'],
  red: ['#dc2626', '#7f1d1d', '#fef2f2'],
}
const EDGE_COLORS = { indigo: '#6366f1', slate: '#64748b', red: '#dc2626' }
const SHAPES = {
  cylinder: ['[(', ')]'],
  storage: ['[(', ')]'],
  queue: ['[(', ')]'],
  person: ['([', '])'],
  browser: ['(', ')'],
  component: ['[[', ']]'],
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  )
const deadLinks = walk(resolve('architecture'))
  .filter((f) => f.endsWith('.c4'))
  .flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/^\s*link\s+(\.\S*)/gm)]
      .filter((m) => !existsSync(resolve(dirname(f), m[1])))
      .map((m) => `${relative('.', f)}: ${m[1]}`),
  )
if (deadLinks.length) {
  console.error(`Dead links in the model:\n${deadLinks.join('\n')}`)
  process.exit(1)
}
if (args.includes('--links')) {
  console.log('model links ok')
  process.exit(0)
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[;#]/g, ',').trim()
const quote = (s) => `"${clean(s).replace(/"/g, "'")}"`
const alias = (id) => 'n_' + id.replace(/\W/g, '_')

const tmp = mkdtempSync(join(tmpdir(), 'likec4-'))
try {
  execFileSync('npx', ['-y', LIKEC4, 'export', 'json', '--skip-layout', '-o', join(tmp, 'model.json'), workspace], {
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  const model = JSON.parse(readFileSync(join(tmp, 'model.json'), 'utf8'))

  const relationTitles = (ids) => {
    const titles = [...new Set(ids.map((id) => model.relations[id]?.title).filter(Boolean))]
    return titles.length > 2 ? `${titles.slice(0, 2).join(', ')} +${titles.length - 2}` : titles.join(', ')
  }

  const flowchart = (view) => {
    const byId = new Map(view.nodes.map((n) => [n.id, n]))
    const lines = ['---', `title: ${JSON.stringify((view.title ?? view.id).split('/').pop().trim())}`, '---', `flowchart ${view.autoLayout?.direction ?? 'TB'}`]
    const classes = {}
    const emit = (n, indent) => {
      const pad = '  '.repeat(indent)
      if (n.children?.length) {
        lines.push(`${pad}subgraph ${alias(n.id)}[${quote(n.title)}]`)
        for (const c of n.children) emit(byId.get(c), indent + 1)
        lines.push(`${pad}end`)
        return
      }
      const [open, close] = SHAPES[n.shape] ?? ['[', ']']
      const label = n.technology ? `${clean(n.title)}<br/><i>${clean(n.technology)}</i>` : clean(n.title)
      lines.push(`${pad}${alias(n.id)}${open}"${label.replace(/"/g, "'")}"${close}`)
      ;(classes[n.color] ??= []).push(alias(n.id))
    }
    for (const n of view.nodes.filter((n) => !n.parent)) emit(n, 1)
    view.edges.forEach((e, i) => {
      const label = !e.label || e.label === '[...]' ? relationTitles(e.relations ?? []) : e.label
      const arrow = e.line === 'solid' ? '-->' : '-.->'
      lines.push(`  ${alias(e.source)} ${arrow}${label ? `|${quote(label)}|` : ''} ${alias(e.target)}`)
      if (EDGE_COLORS[e.color]) lines.push(`  linkStyle ${i} stroke:${EDGE_COLORS[e.color]}`)
    })
    for (const [color, ids] of Object.entries(classes)) {
      const [fill, stroke, text] = COLORS[color] ?? COLORS.primary
      lines.push(`  classDef c_${color} fill:${fill},stroke:${stroke},color:${text}`, `  class ${ids.join(',')} c_${color}`)
    }
    return lines.join('\n')
  }

  const title = (fqn) => {
    const el = model.elements[fqn]
    const parent = fqn.includes('.') ? model.elements[fqn.slice(0, fqn.lastIndexOf('.'))] : undefined
    return parent && !['system', 'external'].includes(parent.kind) ? `${parent.title} / ${el.title}` : el.title
  }

  const sequence = (view) => {
    const edges = [...view.edges].sort((a, b) => a.id.localeCompare(b.id))
    const order = [...new Set(edges.flatMap((e) => [e.source, e.target]))]
    const lines = ['---', `title: ${JSON.stringify((view.title ?? view.id).split('/').pop().trim())}`, '---', 'sequenceDiagram', '  autonumber']
    for (const fqn of order) lines.push(`  participant ${alias(fqn)} as ${clean(title(fqn))}`)
    for (const e of edges) {
      const arrow = e.relations?.length && e.line !== 'solid' ? '-)' : '->>'
      lines.push(`  ${alias(e.source)}${arrow}${alias(e.target)}: ${clean(e.label)}`)
      if (e.notes?.txt) {
        const over = e.source === e.target ? alias(e.source) : `${alias(e.source)},${alias(e.target)}`
        lines.push(`  Note over ${over}: ${clean(e.notes.txt)}`)
      }
    }
    return lines.join('\n')
  }

  const render = (id) => {
    const view = model.views[id]
    if (!view) throw new Error(`unknown LikeC4 view: ${id}`)
    return view._type === 'dynamic' ? sequence(view) : flowchart(view)
  }

  const stale = []
  for (const file of walk(docsDir).filter((f) => f.endsWith('.md'))) {
    const before = readFileSync(file, 'utf8')
    const after = before.replace(
      MARKER,
      (_, id) => `<!-- likec4 view=${id} -->\n\`\`\`mermaid\n${render(id)}\n\`\`\`\n<!-- /likec4 -->`,
    )
    if (after === before) continue
    stale.push(file)
    if (!check) writeFileSync(file, after)
  }

  if (check && stale.length) {
    console.error(`Out of date, run: node architecture/gen-docs.mjs\n${stale.join('\n')}`)
    process.exit(1)
  }
  console.log(stale.length ? `updated ${stale.length} file(s)` : 'docs up to date')
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
