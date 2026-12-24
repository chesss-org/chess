import { WebSocket } from 'k6/websockets'

const URL = `${__ENV.CORE_URL}/socket.io/?EIO=4&transport=websocket`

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
    emit: (event, payload) => socket.send(`42/game,${JSON.stringify([event, payload])}`),
    close: () => socket.close(),
  }
}
