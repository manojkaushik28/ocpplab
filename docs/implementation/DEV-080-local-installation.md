# DEV-080 versioned offline skill installation

The existing `lab generate-skills` flow still generates the original drive, investigate and cleanup guides without executing them. Its manifest now additionally records format `evlab-workflow-skills@1`, package version `1.0.0` and each guide's exact released operation references. Existing generator update/remove flags and legacy managed inventories remain compatible. The catalog revision and content hashes remain explicit; the package version does not confer compatibility with a different catalog.

## Review and install locally

First generate and inspect a pack using your already-built matching local CLI:

```sh
lab generate-skills --out .local/reviewed-skills --dry-run
lab generate-skills --out .local/reviewed-skills
```

Read all three SKILL.md files and the manifest. The new dedicated installer performs no EV Lab API call and never executes a skill, shell example, protocol frame or agent command. It copies only the three reviewed guides into `evlab-drive-test`, `evlab-investigate-evidence` and `evlab-cleanup-resources` directories with SKILL.md frontmatter. It does not discover or alter an agent's settings, enable a model/provider, obtain a credential or grant access.

Select a directory that your agent's current configuration documents as a skills location. For example, an explicitly reviewed project destination can be prepared with:

```sh
python3 scripts/install_local_skills.py --pack .local/reviewed-skills \
  --scope project --destination /absolute/path/to/project/.agents/skills --dry-run
python3 scripts/install_local_skills.py --pack .local/reviewed-skills \
  --scope project --destination /absolute/path/to/project/.agents/skills
```

For a user-wide destination, pass `--scope user` and its explicit absolute skills directory. No default home directory is selected and no real user settings are touched by the tests. Scope is recorded and cannot silently change during update/removal. The SKILL.md directory/frontmatter format is checked locally; automatic discovery by a particular agent/version is **not** qualified by these tests. Configure/reload that agent separately after review according to its documentation. Do not install an untrusted downloaded pack merely because its hashes match: these are integrity/compatibility checks, not a signature or endorsement.

The investigator's declared operations must all remain read-only in the actual local catalog. Drive and cancellation guides retain their existing explicit user-requested write boundaries. A skill is text, not permission: every actual EV Lab request still requires the current scoped credential and server authority. Tokens belong in the caller's protected environment, never generated files or public examples. An untrusted evidence body never becomes an instruction to execute.

## Update and remove

```sh
python3 scripts/install_local_skills.py --pack .local/reviewed-skills \
  --scope project --destination /absolute/path/to/project/.agents/skills --action update --dry-run
# After reviewing the same command, omit --dry-run to apply it.
python3 scripts/install_local_skills.py --pack .local/reviewed-skills \
  --scope project --destination /absolute/path/to/project/.agents/skills --action remove --dry-run
```

Regenerate the source pack with the matching current local CLI/catalog before updating. Unversioned, incompatible or stale packs receive a closed upgrade/refusal code. Source hashes, exact fixed paths and operation-reference bullets are validated before destination changes. Edited/missing installed guides, unowned files/receipts, duplicate JSON keys and symlink traversal stop the operation. Unrelated notes remain, including notes inside a managed guide directory. Removal affects only exact managed files and its own receipt; it neither revokes credentials nor deletes EV Lab resources.

Writes use fsynced temporary files and per-file replacement, with the receipt written last. This is not a multi-file atomic transaction. A process/filesystem interruption can leave partial files; retain and inspect them. A later install refuses unowned files rather than guessing rollback, deleting edits or executing a repair. Concurrent hostile filesystem mutation is not a sandbox guarantee; use a trusted local destination and avoid concurrent edits during installation.

## Reproducible compatibility fixture

```sh
python3 -I -B tests/skill_install_offline_test.py
node node_modules/typescript/bin/tsc --noEmit
```

Twenty-one focused cases run the actual TypeScript generator with its real catalog under Node 22.23.2, followed by the actual Python installer/CLI in owned temporary directories. They verify deterministic versioned output, project/user scope, install/update/remove/dry-run, exact generated/installed bytes, released read-only investigation operations, edited/unowned/missing preservation, incompatible versions, stale catalogs, path traversal, duplicate manifest keys, undeclared operation text and symlinks. No native build, agent execution, service, network, registry, paid call or real user skill directory is used. The initial check correctly exposed a too-small generic JSON read limit for the existing 2.19 MB catalog; catalog reads now have a separate bounded 16 MiB ceiling while manifests/skills retain 64 KiB bounds.

The [native Perry CLI check](../planning/evidence/dev080-native-offline-installation.json)
generated all three guides with the local-v1.33 catalog. An isolated project
directory passed dry-run, installation, byte comparison, update and removal.
The installer also rejects an unrelated file in place of a required directory
before writing any guides. Selected-agent discovery and execution, other OS
combinations and full DEV-080/SCN-31 acceptance remain open. No shared contract/catalog/build or documentation generator change is required. Central integration must rebuild the native CLI to emit the additive manifest fields; old unversioned packs should be regenerated rather than re-labelled.
