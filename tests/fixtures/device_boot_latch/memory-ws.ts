import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';

// Only the test bundle resolves "ws" here. No network primitives or listeners.
let server: WebSocketServer | undefined;

export class WebSocketServer extends EventEmitter {
  readonly clients = new Set<MemorySocket>();

  constructor(options: {host: string; port: number}) {
    super();
    assert.equal(options.host, '127.0.0.1');
    assert.equal(options.port, 0);
    assert.equal(server, undefined);
    server = this;
    queueMicrotask(() => this.emit('listening'));
  }

  address() { return {port: 1}; }

  close(done: () => void) {
    server = undefined;
    done();
  }
}

export default class MemorySocket extends EventEmitter {
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  readonly protocol = 'ocpp2.0.1';
  readonly extensions = '';
  readonly _socket = {remoteAddress: '127.0.0.1'};
  readyState = MemorySocket.OPEN;
  private peer?: MemorySocket;

  constructor(url?: string, protocol?: string) {
    super();
    if (!url) return;
    assert.match(url, /^ws:\/\/127\.0\.0\.1:1\/internal-device201\//);
    assert.equal(protocol, this.protocol);
    assert.ok(server);
    const remote = new MemorySocket();
    this.peer = remote;
    remote.peer = this;
    server.clients.add(remote);
    server.emit('connection', remote);
    queueMicrotask(() => this.emit('open'));
  }

  send(text: string, _options: unknown, done: () => void) {
    assert.equal(this.readyState, MemorySocket.OPEN);
    done();
    queueMicrotask(() => this.peer!.emit('message', Buffer.from(text), false));
  }

  close() {
    this.readyState = MemorySocket.CLOSED;
    queueMicrotask(() => this.emit('close'));
  }

  terminate() { this.close(); }
}
