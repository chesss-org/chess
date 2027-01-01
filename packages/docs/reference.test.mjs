import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contractNames, httpPaths, signature, socketMessages } from './reference.mjs'

const controller = (...lines) => ["@Controller('user')", 'export class UserController {', ...lines, '}'].join('\n')

const json = (type) => ({ content: { 'application/json': { schema: { $ref: `#/components/schemas/${type}` } } } })

test('describes a route with its guard and contract types', () => {
  const names = contractNames(['export class UpdateUserDto implements UpdateUserRequest {'])
  const source = controller(
    "  @Patch('/name')",
    '  @UseGuards(AuthGuard)',
    '  update(',
    '    @Request() { user },',
    '    @Body() { name }: UpdateUserDto,',
    '  ): Promise<BeforeJson<UserProfileResponse>> {',
    '  }',
  )
  const [{ path, method, operation }] = httpPaths(source, names)
  assert.deepEqual([path, method, operation.operationId], ['/user/name', 'patch', 'update'])
  assert.deepEqual(operation.security, [{ accessToken: [] }])
  assert.deepEqual(operation.requestBody, { required: true, ...json('UpdateUserRequest') })
  assert.deepEqual(operation.responses[200], { description: 'Success', ...json('UserProfileResponse') })
  assert.deepEqual(Object.keys(operation.responses), ['200', '400', '401'])
})

test('describes an id in the path', () => {
  const [{ path, operation }] = httpPaths(controller("  @Get('/games/:id')", '  find(): void {', '  }'), new Map())
  assert.equal(path, '/user/games/{id}')
  assert.deepEqual(operation.parameters, [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }])
})

test('fails instead of leaving a route out', () => {
  const paths = (...lines) => () => httpPaths(controller(...lines), new Map())
  assert.throws(paths("  @Get('')", '  find() {', '  }'), /find: add a return type/)
  assert.throws(paths('  @Get(', "    '/x',", '  )', '  find(): void {', '  }'), /write @Get\( with a plain path on one line/)
  assert.throws(paths("  @Get('')", '  @UseGuards(AdminGuard)', '  find(): void {', '  }'), /describe AdminGuard/)
  assert.throws(() => signature('', 'gone'), /cannot read the signature of gone/)
})

test('describes socket events with and without a payload', () => {
  const events = "export enum Emit {\n  move = 'move',\n  leave = 'leave-game',\n}"
  const types = (line) => `export type ClientToServerEvents = {\n  [Emit.leave]: () => void;\n  ${line}\n};`
  assert.deepEqual(socketMessages(events, types('[Emit.move]: (turns: Turn[]) => void;'), 'ClientToServerEvents'), {
    'Emit.leave': { name: 'leave-game' },
    'Emit.move': { name: 'move', payload: { type: 'array', items: { $ref: '#/components/schemas/Turn' } } },
  })
  assert.throws(
    () => socketMessages(events, types('[Emit.move]: (a: Turn, b: Turn) => void;'), 'ClientToServerEvents'),
    /cannot read "\[Emit\.move\]/,
  )
})
