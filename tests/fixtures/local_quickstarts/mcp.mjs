import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import path from 'node:path';

const output = path.resolve(process.argv[2] || '');
assert(output.startsWith(process.cwd() + '/.local/'));
const result = await build({
  entryPoints:['apps/api/mcp.ts'], outfile:output, bundle:true, platform:'node',
  format:'cjs', metafile:true, logLevel:'silent'
});
assert(!Object.keys(result.metafile.inputs).some(x => x.startsWith('node_modules/') || x.startsWith('.local/')));
const {mcpMessage, MCP_VERSION} = createRequire(import.meta.url)(output);
const calls = [];
let grant = ['stations.list'];
let revoked = false;
let refused = false;
const server = http.createServer(async (request, response) => {
  try {
    assert.equal(request.headers.authorization, 'Bearer local-fixture-only');
    if (request.method === 'GET') {
      assert.equal(request.url,'/v1/workspaces/pilot/environments/local/stations?limit=10');
      calls.push('scoped read');
      response.writeHead(refused ? 403 : 200, {'Content-Type':'application/json'});
      response.end(JSON.stringify(refused ? {error:{code:'ACCESS_DENIED'}} : {items:[{id:'fixture'}],nextCursor:null}));
      return;
    }
    assert.equal(request.url, '/mcp');
    assert.equal(request.method, 'POST');
    assert.equal(request.headers['mcp-protocol-version'], MCP_VERSION);
    assert.equal(request.headers.accept, 'application/json, text/event-stream');
    assert.equal(request.headers.origin, 'http://127.0.0.1:' + server.address().port);
    if (revoked) {
      response.writeHead(401);
      response.end();
      return;
    }
    let body='';
    for await (const part of request) {
      body+=part;
      assert(body.length < 4096);
    }
    const message = JSON.parse(body);
    calls.push(message.method);
    const account = {credential:{workspaceId:'pilot',environmentId:'local',scopes:['read','write'],operations:grant}};
    const reply = await mcpMessage(request,server.address().port,account,message);
    response.writeHead(reply.status, {'Content-Type':'application/json'});
    response.end(reply.value === undefined ? '' : JSON.stringify(reply.value));
  } catch {
    response.writeHead(500);
    response.end();
  }
});

async function execute(expected, text) {
  const child = spawn(process.argv[3], ['-I','-B','packages/clients/examples/mcp_readonly.py'], {
    env: {EVLAB_TOKEN:'local-fixture-only', EVLAB_LOCAL_PORT:String(server.address().port)},
    stdio:['ignore','pipe','pipe'],timeout:15000
  });
  let stdout='',stderr='';
  child.stdout.on('data',b=>stdout+=b);
  child.stderr.on('data',b=>stderr+=b);
  const [code]=await once(child,'close');
  assert.equal(code,expected);
  assert.equal((stdout+stderr).includes('local-fixture-only'),false);
  assert.equal((stdout+stderr).trim(),text);
}

server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  await execute(0,'Virtual stations on the first page: 1');
  assert.deepEqual(calls,['initialize','notifications/initialized','tools/list','tools/call','scoped read']);
  grant=['stations.create'];
  await execute(1,'The credential must include read and stations.list.');
  assert.equal(calls.filter(c=>c==='scoped read').length,1);
  revoked=true;
  await execute(1,'Access denied. Check expiry, membership and the exact stations.list grant.');
  assert.equal(calls.filter(c=>c==='scoped read').length,1);
  revoked=false;
  grant=['stations.list'];
  refused=true;
  await execute(1,'The scoped station read failed. Check access and the local API.');
  assert.equal(calls.filter(c=>c==='scoped read').length,2);
  console.log('Four local MCP example checks passed.');
} finally {
  server.close();
  server.closeAllConnections();
}
