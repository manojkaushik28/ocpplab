"""Page scoped MCP discovery; read one station page or explicitly iterate bounded pages."""
import http.client
import json
import os
import sys

VERSION = '2025-11-25'
MAX_BYTES = 2 * 1024 * 1024


def rpc(port, token, method, params, identifier):
    message = {'jsonrpc': '2.0', 'method': method, 'params': params}
    if identifier is not None:
        message['id'] = identifier
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
    try:
        connection.request('POST', '/mcp', json.dumps(message), {
            'Authorization': 'Bearer ' + token,
            'Origin': f'http://127.0.0.1:{port}',
            'Accept': 'application/json, text/event-stream',
            'Content-Type': 'application/json',
            'MCP-Protocol-Version': VERSION,
        })
        response = connection.getresponse()
        if response.status in (401, 403):
            raise RuntimeError('Access denied. Check expiry, membership and the exact stations.list grant.')
        if identifier is None:
            if response.status != 202 or response.read(1):
                raise RuntimeError('Initialization notification was refused.')
            return None
        if response.status != 200:
            raise RuntimeError(f'MCP request returned HTTP {response.status}.')
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise RuntimeError('The response exceeded the local example limit.')
        reply = json.loads(body)
        if reply.get('jsonrpc') != '2.0' or reply.get('id') != identifier:
            raise RuntimeError('The tool is unavailable or returned an invalid response.')
        if 'error' in reply:
            if method == 'tools/list' and isinstance(reply['error'], dict) and reply['error'].get('code') == -32602:
                raise RuntimeError('Discovery was rejected. Check current access, then explicitly restart without the old cursor.')
            raise RuntimeError('The tool is unavailable or returned an invalid response.')
        return reply['result']
    finally:
        connection.close()


def discover_tools(port, token):
    """Standard read-only discovery; refuse loops rather than hide omitted tools."""
    tools,seen,names=[],set(),set()
    cursor=None
    for page in range(16):
        result=rpc(port,token,'tools/list',{'cursor':cursor} if cursor else {},2+page)
        batch=result.get('tools')
        if not isinstance(batch,list):raise RuntimeError('MCP discovery returned an invalid tool page.')
        for tool in batch:
            name=tool.get('name') if isinstance(tool,dict) else None
            if not isinstance(name,str) or not name or name in names:raise RuntimeError('MCP discovery repeated or omitted a tool identity.')
            names.add(name);tools.append(tool)
        cursor=result.get('nextCursor')
        if cursor is None:return tools
        if not isinstance(cursor,str) or not cursor or len(cursor)>64 or cursor in seen:raise RuntimeError('MCP discovery cursor is invalid or repeated. Start discovery again.')
        seen.add(cursor)
    raise RuntimeError('MCP discovery exceeded the bounded example page count. Narrow the credential grant.')


def _initialize_station_read(port, token):
    info = rpc(port, token, 'initialize', {
        'protocolVersion': VERSION, 'capabilities': {},
        'clientInfo': {'name': 'EV Lab local quickstart', 'version': '0.1.0'},
    }, 1)
    if info['protocolVersion'] != VERSION or info['serverInfo']['name'] != 'EV Lab':
        raise RuntimeError('Check the local MCP server and protocol revision.')
    rpc(port, token, 'notifications/initialized', {}, None)
    tools = discover_tools(port, token)
    if not any(tool['name'] == 'stations_list' and tool['annotations']['readOnlyHint'] is True for tool in tools):
        raise RuntimeError('The credential must include read and stations.list.')


def list_stations(port, token):
    _initialize_station_read(port, token)
    result = rpc(port, token, 'tools/call', {'name': 'stations_list', 'arguments': {'limit': '10'}}, 3)
    if result.get('isError') is not False:
        raise RuntimeError('The scoped station read failed. Check access and the local API.')
    return len(result['structuredContent']['items'])


def station_pages(port, token):
    """Lazy read-only traversal; each page is current, not a whole-fleet snapshot.

    Stop on any rejection. After restoring legitimate access, explicitly create a
    NEW iterator; neither discovery nor station cursors are reusable grants.
    The example limits traversal to 16 pages of 10, never silently truncating.
    """
    _initialize_station_read(port, token)
    cursor = None
    seen = set()
    for page in range(16):
        arguments = {'limit': '10'}
        if cursor is not None:
            arguments['cursor'] = cursor
        result = rpc(port, token, 'tools/call', {
            'name': 'stations_list', 'arguments': arguments,
        }, 100 + page)
        if result.get('isError') is not False:
            raise RuntimeError('Station page rejected. Check current access and query; explicitly restart without the old cursor.')
        content = result.get('structuredContent')
        if (not isinstance(content, dict) or not isinstance(content.get('items'), list)
                or len(content['items']) > 10 or 'nextCursor' not in content):
            raise RuntimeError('The station page is invalid.')
        following = content.get('nextCursor')
        if following is not None:
            if (not isinstance(following, str) or not following or len(following) > 256
                    or any(ord(char) < 32 or ord(char) == 127 for char in following)
                    or following in seen):
                raise RuntimeError('The station cursor is invalid or repeated. Explicitly restart without it.')
            seen.add(following)
        yield content
        if following is None:
            return
        cursor = following
    raise RuntimeError('Station traversal exceeded 16 pages. No complete inventory was obtained.')


def main():
    token = os.environ.get('EVLAB_TOKEN', '')
    if not token or not token.isascii() or any(c.isspace() for c in token):
        raise RuntimeError('Supply a dedicated read credential through protected process configuration.')
    port = int(os.environ.get('EVLAB_LOCAL_PORT', '8787'))
    if not 1024 <= port <= 65535:
        raise ValueError()
    print(f'Virtual stations on the first page: {list_stations(port, token)}')


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as error:
        sys.exit(str(error))
    except (OSError, http.client.HTTPException, ValueError, TypeError, KeyError, AttributeError):
        sys.exit('Check the local preview port and the EV Lab MCP response.')
