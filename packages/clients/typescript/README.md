# EV Charging Lab TypeScript client

`@ev-charging-lab/client` version `0.1.0` is a local, private package. It is not published to a registry. It uses an explicitly scoped environment credential and the released operation catalog. A client package does not enable protocols or operations on the server.

## Build before installing

Use the repository's pinned development dependencies and declared npm 10.8.2. Node 20.19 or later is required by the project; this package's local artifact checks exercised Node 22.23.2 on macOS ARM64.

From the repository root, after installing its dependencies:

```sh
npm run clients:build
```

The package entry points are `dist/index.js` and `dist/index.d.ts`. There is no automatic install or prepare hook. A fresh checkout must complete the build above before the package can be imported.

In your separate application directory, install using the actual absolute checkout path:

```sh
npm install /absolute/path/to/ocpplab/packages/clients/typescript
```

For a portable local artifact, build first, then run this from the repository root:

```sh
npm pack ./packages/clients/typescript --ignore-scripts --pack-destination /absolute/path/to/artifacts
```

Install that `.tgz` in your application directory:

```sh
npm install /absolute/path/to/artifacts/ev-charging-lab-client-0.1.0.tgz
```

The tarball contains the compiled JavaScript, declarations and package documentation. It does not need a source-checkout alias, `NODE_PATH` or a post-install compiler.

## Use explicit local access

Run this in a Node application configured for ES modules, with TypeScript and Node types if compiling the example:

```ts
import { Client } from '@ev-charging-lab/client';

const lab = new Client({
  baseUrl: 'http://127.0.0.1:8787',
  token: process.env.EVLAB_TOKEN!,
  workspaceId: process.env.EVLAB_WORKSPACE_ID!,
  environmentId: process.env.EVLAB_ENVIRONMENT_ID!,
});
const stations = await lab.stations.list({ limit: 20 });
console.log(stations.items);
```

Set the API origin and workspace/environment IDs for your running local stack. Obtain a dedicated credential through Developer access with the required exact operations, expiry and MFA. Keep the token in protected process configuration; do not print it or embed it in a public page. Ordinary credentials cannot administer workspaces or other credentials.

`Client.call()` accepts released operation IDs; `LabError` retains API codes, request IDs and field errors. Mutation calls require their original idempotency key and are not automatically retried. Use the declared `If-Match` header for revision-checked operations. Response schemas are included as catalog metadata; the client does not perform general response-schema validation.

`waitRun()` is bounded and does not cancel server work on timeout. `requireCompletePass()` applies the original OCPP 1.6 run shape; it must not be used to reinterpret an OCPP 2.0.1 result. Read version-specific result, current evidence and cleanup fields explicitly. Exports need their own current entitlement.

Registry publication, additional operating systems and complete protocol qualification remain separate gates.
