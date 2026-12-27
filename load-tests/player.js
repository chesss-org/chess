import { WebSocket } from 'k6/websockets'
import { LOBBY_SUBSCRIBE_QUERY } from '../packages/contract/src/socket/events.ts'

const CORE_URL = __ENV.CORE_URL ?? 'ws://127.0.0.1:9200' // nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket
const URL = `${CORE_URL}/socket.io/?EIO=4&transport=websocket&lobby=${LOBBY_SUBSCRIBE_QUERY.lobby}`

// k6 has no Socket.IO client, so this speaks the wire format of the /game namespace.
export function connect() {
  const socket = new WebSocket(URL)
  const handlers = {}

  socket.onmessage = ({ data }) => {
    if (data[0] === '0') return socket.send('40/game,')
    if (data === '2') return socket.send('3')
    if (!data.startsWith('42/game,')) return

    const [event, payload] = JSON.parse(data.slice('42/game,'.length))
    handlers[event]?.(payload)
  }

  return {
    on: (event, handler) => (handlers[event] = handler),
    emit: (...message) => socket.send(`42/game,${JSON.stringify(message)}`),
    close: () => socket.close(),
  }
}
