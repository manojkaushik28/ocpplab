# Read virtual stations with the local SDKs

Use the [Python client](../../packages/clients/python/README.md) or [TypeScript client](../../packages/clients/typescript/README.md) to list the first page of virtual stations. Both packages use the same scoped operation, `stations.list`.

## Set up a read credential

Sign in with MFA. Open **Developer access** at `/w/{workspaceId}/e/{environmentId}/developer-access`. Create a dedicated credential with an explicit expiry, the **read** capability and the exact operation `stations.list`. Record its one-time value in protected process configuration as `EVLAB_TOKEN`. Set `EVLAB_WORKSPACE_ID` and `EVLAB_ENVIRONMENT_ID` to the selected IDs. The examples use `http://127.0.0.1:8787`. Use the actual local preview port.

## Install and run

Use a separate application environment. For Python 3.11, install the wheel from the local checkout or follow the package guide. The wheel is named `ev_lab_client-0.1.0-py3-none-any.whl`. Import `evcharginglab`. For TypeScript, run `npm run clients:build` from the dependency-installed checkout before installing the package in your application. The tarball is named `ev-lab-client-0.1.0.tgz`. Import `@ev-lab/client` in an ES module.

Run either station-list example from **Developers → Local SDKs** at `/developers/sdk`. An empty list is a valid result. The example reads a single page. Use the returned cursor to request another page.

For an authorized run reader, the [SDK watch guide](../implementation/DEV-078-local-recovery.md)
shows how to stop waiting with a Python event or a TypeScript abort signal.
An observation timeout leaves the server run active. Cancelling a run requires
an explicit authorized cancellation request.

## Verify access removal

Use **Developer access** to revoke the dedicated test grant. Repeat the read once with that grant. A rejected credential produces HTTP 401 and `UNAUTHENTICATED`. Stop using that credential and remove it from the process configuration. If a current grant lacks a required operation, review its exact selection and the current role. A missing resource or an inaccessible scope can return 404. Use the request ID when investigating. Keep tokens and response bodies out of logs.

## Compatibility and changes

Both local packages are version 0.1.0. The installed examples were checked against local-v1.32 with 133 operations. The source catalog local-v1.33 keeps those operations and adds the optional runState query to sessionhistory.list. The preserved local installation may have a smaller catalog. Inspect `GET /v1/catalog` for the active server and request only supported operations. The current source adds explicit local trace validation, private conversation history and virtual fleet deployment. History and deployment require a human account. A generated operation descriptor does not grant access.

The [installation checks](../planning/evidence/dev081-local-quickstarts.json) exercised Python 3.11.6, Node 22.23.2 and npm 10.8.2 on macOS ARM64, including clean installs, declarations, the public station examples and controlled 401 and 404 responses. The packages are distributed from the repository. Registry publication and the wider operating system matrix remain open.

A separate native Perry run used a disposable Keycloak account with MFA, catalog 133 and schema 054. Both installed SDK examples and the MCP example successfully listed an empty fleet. After the owner revoked the exact read grant, all three examples failed and the API returned HTTP 401. The [native run](../planning/evidence/dev081-local-quickstarts.json) verified cleanup.
