"""Prepare the reviewed idle fixture from the original tests and local native build."""
import hashlib
import json
from pathlib import Path
import re

SOURCE = Path("tests/fixtures/native_v4_idle_diagnostic")
TARGET = Path(".local/native-v6-idle-host-diagnostic")
BUILD = Path(".local/device-result-main-v6")


def prepare():
    expected = json.loads((SOURCE / "v6-pins.json").read_text())
    files = {}
    for name in expected:
        if name == "artifact.json":
            continue
        owner = name == "owner.py"
        source = Path("tests/native_v4_idle_host_diagnostic_test.py") if owner else SOURCE / name
        value = source.read_text().replace(str(SOURCE), str(TARGET))
        value = value.replace("tests/native_v4_idle_host_diagnostic_test.py", str(TARGET / "owner.py"))
        value = value.replace("native-v4", "native-v6").replace("V4", "V6").replace("v4", "v6")
        value = value.replace("parents[1]" if owner else "parents[3]", "parents[2]")
        value = value.replace("RealIAMDeviceSourceWriter", "RealIAMControlOrStepWriter")
        value = value.replace("owned_journal_v5_resources", "owned_journal_v6_resources")
        value = value.replace("real-launch-member-v5/", "real-launch-member-v6/")
        if owner:
            value = re.sub(r"CONSUMER_SHA='[0-9a-f]{64}'",
                           "CONSUMER_SHA='" + expected["consumer.py"] + "'", value)
        files[name] = value.encode()
    artifact = json.loads((SOURCE / "artifact.json").read_text())
    artifact.update(format="native-v6-idle-host-artifact@1", status="RootReviewedCompiledNativeV6")
    for key, name in [("binary", "control-api"), ("buildMetadata", "control-api.build.json"),
                      ("sourceManifest", "source-pins.json")]:
        path = BUILD / name
        artifact[key] = str(path)
        artifact[key + "Sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    files["artifact.json"] = (json.dumps(artifact, indent=2) + "\n").encode()
    for name, data in files.items():
        if hashlib.sha256(data).hexdigest() != expected[name]:
            raise ValueError("Fixture or artifact changed: " + name)
    return files


if __name__ == "__main__":
    files = prepare()
    TARGET.mkdir(mode=0o700)
    for name, data in files.items():
        (TARGET / name).write_bytes(data)
    print(TARGET)
