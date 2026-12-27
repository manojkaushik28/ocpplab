// Local native transport qualification only; this is not an OCPP adapter.
import { WebSocketServer } from 'ws';
if (process.env.LAB_MODE !== 'local') throw new Error('Explicit local mode is required.');
const port = Number(process.env.LAB_WS_PORT || '8794');
const server = new WebSocketServer({ host: '127.0.0.1', port, maxPayload: 16384 });
server.on('connection', socket => {
  socket.on('message', (data, binary) => {
    if (binary) { socket.close(1003, 'Text fixture required'); return; }
    const text = data.toString();
    try {
      const frame = JSON.parse(text);
      socket.send(JSON.stringify({ correlationId: frame.correlationId, received: frame.payload }));
    } catch { socket.close(1007, 'Invalid fixture JSON'); }
  });
});
server.on('error', error => { console.error('WebSocket qualification failed:', error.message); process.exitCode = 1; });
server.on('listening', () => console.log('Native WebSocket compatibility listener ready'));
