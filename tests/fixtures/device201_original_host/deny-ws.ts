/** Test-only constructor denial. A nonzero counter fails; no fake pair exists. */
export const attempts={client:0,server:0};
class DeniedSocket{static readonly CONNECTING=0;static readonly OPEN=1;static readonly CLOSING=2;static readonly CLOSED=3;constructor(..._args:unknown[]){attempts.client++;throw Error('CONTROLLED_WS_CONSTRUCTOR_FORBIDDEN');}}
export class WebSocketServer{constructor(..._args:unknown[]){attempts.server++;throw Error('CONTROLLED_WS_SERVER_CONSTRUCTOR_FORBIDDEN');}}
export {DeniedSocket as WebSocket};export default DeniedSocket;
