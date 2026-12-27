// Node is a test client only; the server under test is a Perry native executable.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const port = Number(process.env.LAB_WS_PORT || 8794);
const server = spawn('.local/native/websocket-compatibility', [], {
  env: { ...process.env, LAB_MODE: 'local', LAB_WS_PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
server.stdout.on('data', bytes => { output += bytes; });
server.stderr.on('data', bytes => { output += bytes; });

async function connect() {
  let last;
  for (let i = 0; i < 40; i++) {
    try {
      return await new Promise((resolve, reject) => {
        const socket = new WebSocket(`ws://127.0.0.1:${port}`);
        socket.once('open', () => resolve(socket));
        socket.once('error', reject);
      });
    } catch (error) {
      last = error;
      if (server.exitCode !== null) throw new Error(`Native server exited: ${output}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  throw last;
}

async function exchange(socket, id) {
  const reply = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Native WebSocket reply timeout')), 3000);
    socket.once('message', data => { clearTimeout(timeout); resolve(JSON.parse(data.toString())); });
    socket.once('error', error => { clearTimeout(timeout); reject(error); });
  });
  socket.send(JSON.stringify({ correlationId: id, payload: { message: 'local fixture' } }));
  assert.deepEqual(await reply, { correlationId: id, received: { message: 'local fixture' } });
}

try {
  let socket = await connect();
  await exchange(socket, 'first-connection');
  await new Promise(resolve => { socket.once('close', resolve); socket.close(1000); });
  socket = await connect();
  await exchange(socket, 'reconnected');
  const closed = new Promise(resolve => socket.once('close', code => resolve(code)));
  socket.send('not-json');
  assert.equal(await closed, 1007);
  console.log('Native WebSocket text/correlation, close, reconnect and invalid-frame checks passed.');
} finally {
  server.kill('SIGTERM');
  await new Promise(resolve => { if (server.exitCode !== null) resolve(); else server.once('exit', resolve); });
}
