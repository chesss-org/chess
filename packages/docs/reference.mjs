import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Parser as AsyncApiParser } from '@asyncapi/parser'
import { createGenerator } from 'ts-json-schema-generator'
import { stringify } from 'yaml'
import { handlers, isSource, walk } from './map.mjs'

// Writes the OpenAPI spec from the controllers, the AsyncAPI spec from the event maps, and the schemas of both from the contract types.
const ROOT = resolve(import.meta.dirname, '../..')
const SOURCES = ['apps/backend/api/src', 'packages/backend-kit/src', 'packages/game-protocol/src']
const CONTRACT = 'packages/contract'
const HTTP_METHODS = ['Get', 'Post', 'Put', 'Patch', 'Delete']

const schemaRef = (type) =>
  type.endsWith('[]') ? { type: 'array', items: schemaRef(type.slice(0, -2)) } : { $ref: `#/components/schemas/${type}` }

const jsonBody = (type) => ({ content: { 'application/json': { schema: schemaRef(type) } } })

// Request classes implement contract types; the reference shows the contract name.
export const contractNames = (sources) =>
  new Map(
    sources.flatMap((source) =>
      [...source.matchAll(/^export class (\w+)(?: extends \w+)? implements (\w+) \{/gm)].map((m) => [m[1], m[2]]),
    ),
  )

export const signature = (source, method) => {
  const [, params, returns = ''] = source.match(new RegExp(`^  (?:async )?${method}\\(([^]*?)\\)(?:: (.+))? \\{$`, 'm')) ?? []
  if (params === undefined) throw new Error(`cannot read the signature of ${method}`)
  return {
    body: params.match(/@Body\(\)[^:]*: (\w+)/)?.[1],
    returns: returns.replace(/^Promise<(.*)>$/, '$1').replace(/^BeforeJson<(.*)>$/, '$1'),
  }
}

const responses = ({ method, returns, body, guarded }) => {
  const isContractType = /^\w+$/.test(returns) && returns !== 'void'
  return {
    [method === 'post' ? 201 : 200]: {
      description: isContractType || returns === 'void' ? 'Success' : `Success, returns \`${returns}\``,
      ...(isContractType && jsonBody(returns)),
    },
    ...(body && { 400: { description: 'The body is not valid' } }),
    ...(guarded && { 401: { description: 'The access token is missing or not valid' } }),
  }
}

export const httpPaths = (source, names) => {
  const base = source.match(/^@Controller\('([^']*)'\)/m)?.[1]
  if (base === undefined) return []
  const unreadable = source.match(new RegExp(`@(${HTTP_METHODS.join('|')})\\((?!('[^']*')?\\)$).*`, 'm'))
  if (unreadable) throw new Error(`controller '${base}': write ${unreadable[0]} with a plain path on one line`)
  return handlers(source, HTTP_METHODS).map((route) => {
    const path = `/${base}/${route.value.replace(/'/g, '')}`
      .replace(/\/+/g, '/')
      .replace(/\/$/, '')
      .replace(/:(\w+)/g, '{$1}')
    const ids = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
    const method = route.name.toLowerCase()
    const operationId = route.method.split('.')[1]
    const { body: dto, returns } = signature(source, operationId)
    if (!returns) throw new Error(`${route.method}: add a return type from @chess/contract`)
    const unknownGuard = route.guards.find((guard) => guard !== 'AuthGuard')
    if (unknownGuard) throw new Error(`${route.method}: describe ${unknownGuard} in reference.mjs`)
    const guarded = route.guards.length > 0
    const body = names.get(dto) ?? dto
    const operation = {
      operationId,
      tags: [base],
      ...(guarded && { security: [{ accessToken: [] }] }),
      // Every path parameter here is an id.
      ...(ids.length && {
        parameters: ids.map((name) => ({ name, in: 'path', required: true, schema: { type: 'integer' } })),
      }),
      ...(body && { requestBody: { required: true, ...jsonBody(body) } }),
      responses: responses({ method, returns, body, guarded }),
    }
    return { path, method, operation }
  })
}

const wireNames = (events) =>
  new Map(
    [...events.matchAll(/export enum (\w+) \{([^]*?)\}/g)].flatMap(([, name, body]) =>
      [...body.matchAll(/(\w+) = '([^']+)'/g)].map((m) => [`${name}.${m[1]}`, m[2]]),
    ),
  )

// Keys are the names in code, such as Game.init.
export const socketMessages = (events, types, direction) => {
  const names = wireNames(events)
  const body = types.match(new RegExp(`export type ${direction} = \\{([^]*?)\\n\\};`))[1]
  return Object.fromEntries(
    body
      .trim()
      .split('\n')
      .map((line) => {
        const [, key, payload] = line.match(/^\s*\[(\w+\.\w+)\]: \((?:\w+\??: (\w+(?:\[\])?))?\) => void;$/) ?? []
        if (!key) throw new Error(`${direction}: cannot read "${line.trim()}"`)
        return [key, { name: names.get(key), ...(payload && { payload: schemaRef(payload) }) }]
      }),
  )
}

const withSchemas = (spec, generator) => {
  const used = [...JSON.stringify(spec).matchAll(/#\/components\/schemas\/(\w+)/g)].map((m) => m[1])
  const definitions = Object.assign({}, ...used.map((type) => generator.createSchema(type).definitions))
  const schemas = JSON.parse(JSON.stringify(definitions).replaceAll('#/definitions/', '#/components/schemas/'))
  return { ...spec, components: { ...spec.components, schemas } }
}

const openApi = (sources) => {
  const names = contractNames(sources)
  const paths = {}
  for (const { path, method, operation } of sources.flatMap((source) => httpPaths(source, names))) {
    paths[path] = { ...paths[path], [method]: operation }
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'chess REST API',
      version: '1.0.0',
      description: 'Served by core. game-svc serves its own copy of the /health routes.',
    },
    servers: [{ url: '/api', description: 'For browsers. Inside the cluster there is no prefix.' }],
    paths,
    components: { securitySchemes: { accessToken: { type: 'http', scheme: 'bearer' } } },
  }
}

const asyncApi = (events, types) => {
  const received = socketMessages(events, types, 'ClientToServerEvents')
  const sent = socketMessages(events, types, 'ServerToClientEvents')
  const refs = (messages) => Object.keys(messages).map((key) => ({ $ref: `#/channels/game/messages/${key}` }))
  const channel = { $ref: '#/channels/game' }
  return {
    asyncapi: '3.0.0',
    info: {
      title: 'chess socket events',
      version: '1.0.0',
      description:
        'Written from the side of the server: it receives what the browser emits. Transport: Socket.IO. The token goes into the `Authorization` query parameter of the handshake. With `lobby=subscribe` there too, the socket enters the lobby on `lobby:subscribe`; without it, on connect.',
    },
    defaultContentType: 'application/json',
    channels: { game: { address: '/game', description: 'Socket.IO namespace', messages: { ...received, ...sent } } },
    operations: {
      fromBrowser: { action: 'receive', channel, messages: refs(received) },
      toBrowser: { action: 'send', channel, messages: refs(sent) },
    },
  }
}

const validateOpenApi = (spec) => SwaggerParser.validate(structuredClone(spec))

const validateAsyncApi = async (text) => {
  const errors = (await new AsyncApiParser().validate(text)).filter((d) => d.severity === 0)
  if (errors.length) throw new Error(errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('\n'))
}

const toYaml = (spec) =>
  `# Generated from the code by \`pnpm reference\`; do not edit.\n${stringify(spec, { aliasDuplicateObjects: false, lineWidth: 0 })}`

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const read = (path) => readFileSync(join(ROOT, path), 'utf8')
  const sources = SOURCES.flatMap((dir) => walk(join(ROOT, dir), isSource)).map((file) => readFileSync(file, 'utf8'))
  const generator = createGenerator({
    path: join(ROOT, CONTRACT, 'src/index.ts'),
    tsconfig: join(ROOT, CONTRACT, 'tsconfig.json'),
    // Clients must ignore fields they do not know: docs/compatibility.md
    additionalProperties: true,
  })
  const rest = withSchemas(openApi(sources), generator)
  const sockets = withSchemas(
    asyncApi(read(`${CONTRACT}/src/socket/events.ts`), read(`${CONTRACT}/src/socket/types.ts`)),
    generator,
  )
  await validateOpenApi(rest)
  await validateAsyncApi(toYaml(sockets))

  const check = process.argv.includes('--check')
  for (const [path, spec] of [['docs/reference/openapi.yaml', rest], ['docs/reference/asyncapi.yaml', sockets]]) {
    const file = join(ROOT, path)
    const text = toYaml(spec)
    if (!check) {
      writeFileSync(file, text)
      console.log(`wrote ${path}`)
    } else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
      console.error(`${path}: out of date, run pnpm reference`)
      process.exitCode = 1
    } else {
      console.log(`${path} is valid and matches the code`)
    }
  }
}
