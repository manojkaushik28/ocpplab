# EV Charging Lab Python client

`ev-charging-lab-client` version `0.1.0` provides the `evcharginglab` import. It is a repository-local package and is not published to PyPI. Python 3.11 or later is required. Local artifact checks exercised Python 3.11.6 on macOS ARM64; additional platforms remain separate work.

## Install in your application environment

Create and activate a virtual environment, then use the actual absolute checkout path:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install /absolute/path/to/ocpplab/packages/clients/python
```

For a local wheel, run this from the repository root:

```sh
python -m pip wheel --no-deps --wheel-dir /absolute/path/to/artifacts ./packages/clients/python
```

Install the resulting artifact in a clean application environment:

```sh
python -m pip install /absolute/path/to/artifacts/ev_charging_lab_client-0.1.0-py3-none-any.whl
```

The build uses the declared setuptools backend. The installed client uses the Python standard library; it does not need an editable install, `PYTHONPATH`, the repository source tree, normative protocol schemas or private validators.

## Use explicit local access

```python
import os
from evcharginglab import Client

lab = Client(
    base_url="http://127.0.0.1:8787",
    token=os.environ["EVLAB_TOKEN"],
    workspace_id=os.environ["EVLAB_WORKSPACE_ID"],
    environment_id=os.environ["EVLAB_ENVIRONMENT_ID"],
)
print(lab.call("stations.list", query={"limit": 20}))
```

Use the API origin and IDs for your running stack. Obtain a dedicated scoped credential through Developer access with the required exact operations, expiry and MFA. Supply it through protected process configuration; never log it. A package installation does not grant access or enable a protocol.

`Client.call()` uses the released operation catalog. `LabError` retains API codes, field errors and request IDs. Mutations require an explicit original `idempotency_key` and are not automatically retried. Revision-checked operations require their declared `If-Match` header. The catalog contains response schemas as metadata; the client does not perform general response-schema validation.

`wait_run()` is bounded and does not cancel a server run on timeout. `require_complete_pass()` applies the original OCPP 1.6 run shape, not the separate OCPP 2.0.1 result shape. Inspect each version's recorded outcome, current source and cleanup explicitly. Report exports require current export access.

Registry publication, additional operating systems and complete protocol qualification remain separate gates.
