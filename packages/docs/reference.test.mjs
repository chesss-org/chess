import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contractNames, grpcMethods, httpRoutes, signature, socketEvents } from './reference.mjs'

const controller = (...lines) => ["@Controller('user')", 'export class UserController {', ...lines, '}'].join('\n')

test('lists a route with its guard and contract types', () => {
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
  assert.deepEqual(httpRoutes(source, names), [
    ['`PATCH /user/name`', '`AuthGuard`', '`UpdateUserRequest`', '`UserProfileResponse`'],
  ])
})

test('fails instead of leaving a route out', () => {
  assert.throws(() => httpRoutes(controller("  @Get('')", '  find() {', '  }'), new Map()), /find: add a return type/)
  assert.throws(
    () => httpRoutes(controller('  @Get(', "    '/x',", '  )', '  find(): void {', '  }'), new Map()),
    /write @Get\( with a plain path on one line/,
  )
  assert.throws(() => signature('', 'gone'), /cannot read the signature of gone/)
})

test('lists socket events with and without a payload', () => {
  const events = "export enum Emit {\n  move = 'move',\n  leave = 'leave-game',\n  rejoin = 'rejoin',\n}"
  const types =
    'export type ClientToServerEvents = {\n  [Emit.move]: (turn: Turn) => void;\n  [Emit.leave]: () => void;\n  [Emit.rejoin]: (payload?: GameRef) => void;\n};'
  assert.deepEqual(socketEvents(events, types, 'ClientToServerEvents'), [
    ['`move`', '`Turn`'],
    ['`leave-game`', '-'],
    ['`rejoin`', '`GameRef?`'],
  ])
})

test('lists gRPC methods with their package', () => {
  const proto = 'package chess.v1;\n\nservice Games {\n  rpc Move(MoveRequest) returns (Empty);\n}\n'
  assert.deepEqual(grpcMethods(proto), [['`chess.v1.Games/Move`', '`MoveRequest`', '`Empty`']])
})
