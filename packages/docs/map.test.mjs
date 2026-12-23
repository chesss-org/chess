import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handlers, lostNotes, parseNotes, prose, renderFiles, symbols } from './map.mjs'

const file = (path, names = []) => ({ path, names })

test('lists only symbols the file name does not give away', () => {
  const source = 'export class AuthService {}\nexport abstract class Other {}\nexport const KEY = 1\nclass Hidden {}\n'
  assert.deepEqual(symbols('src/auth.service.ts', source), ['Other', 'KEY'])
})

test('regenerating keeps notes, adds new files and drops deleted ones', () => {
  const before = ['src/a/: folder: note', '- one.ts (One): keeps `a: b`', '- gone.ts: old'].join('\n')
  const after = renderFiles([file('src/a/new.ts'), file('src/a/one.ts', ['One', 'Two'])], parseNotes(before)).join('\n')
  assert.equal(after, ['src/a/: folder: note', '- new.ts', '- one.ts (One, Two): keeps `a: b`'].join('\n'))
  const region = (body) => `<!-- map:files src -->\n${body}\n<!-- /map -->`
  assert.deepEqual(lostNotes(region(before), region(after)), [['src/a/gone.ts', 'old']])
})

test('keeps notes of routes, with and without a guard', () => {
  const notes = parseNotes('- GET /user -> UserController.findOne [AuthGuard]: a -> b: c\n- POST /x -> X.y: plain\n- GET /z -> Z.z')
  assert.deepEqual([...notes], [['GET /user', 'a -> b: c'], ['POST /x', 'plain']])
})

test('reads routes and guards from decorators', () => {
  const source = [
    "@Controller('user')",
    'export class UserController {',
    "  @Get('/games')",
    '  @UseGuards(AuthGuard)',
    '  findGames(@Request() req) {',
    '  }',
    "  @Post('/signup')",
    '  async signUp(',
    '  }',
    '  helper() {}',
    '}',
  ].join('\n')
  assert.deepEqual(handlers(source, ['Get', 'Post']), [
    { name: 'Get', value: "'/games'", method: 'UserController.findGames', guards: ['AuthGuard'] },
    { name: 'Post', value: "'/signup'", method: 'UserController.signUp', guards: [] },
  ])
})

test('accepts locations only', () => {
  const region = `<!-- map:files src -->\n- a.ts: ${'x'.repeat(500)}\n<!-- /map -->`
  assert.deepEqual(prose(`# A map\n\nShort intro.\n\n## Files\n\n${region}\n\n\`\`\`bash\n## not a heading\n\`\`\`\n`), [])
  assert.match(prose('## Pitfalls\n')[0], /"Pitfalls" is not a location/)
  assert.match(prose(`## Files\n\n- ${'x'.repeat(500)}\n`)[0], /prose of 502/)
})
