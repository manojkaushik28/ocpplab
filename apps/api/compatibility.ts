// Minimal native HTTP probe. Qualified on Perry 0.5.1665 with LLVM 23 object tools.
// Older/missing objcopy caused incomplete native wrapper preparation and no listener.
import { createServer } from 'node:http';

const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify({ ok: true, path: request.url }));
});
server.listen(8792, '127.0.0.1', () => console.log('HTTP compatibility listener ready'));
