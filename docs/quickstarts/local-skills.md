# Generate and review the managed skill pack

Run `npm run cli:build` in the dependency-installed checkout. Use the native CLI with a fresh local directory reserved for the pack. Preview the file list before creating the files.

```sh
.local/native/lab generate-skills --out .local/agent-skills --dry-run
.local/native/lab generate-skills --out .local/agent-skills
```

Read `drive-test/SKILL.md`, `investigate-evidence/SKILL.md` and `cleanup-resources/SKILL.md`. Check the revision and file hashes in `evlab-skill-manifest.json`. Review the instructions before adding a guide to an agent. Generation leaves agent configuration untouched. The files contain no credentials and grant no operations.

To refresh an existing managed pack after building a newer CLI, use

```sh
.local/native/lab generate-skills --out .local/agent-skills --update
```

If a managed guide was edited, preserve your changes separately. Update and removal stop when the recorded hashes differ. Choose a fresh directory or restore the exact prior managed files after review. A symlink destination or an unrelated file at a managed path also stops generation.

To remove only the managed pack, use

```sh
.local/native/lab generate-skills --out .local/agent-skills --remove
```

Unrelated notes remain. Revoke a dedicated client credential separately under **Developer access**. Removing guides does not revoke credentials. The [native CLI checks](../planning/evidence/dev081-local-quickstarts.json) exercised generation, updating, refusal of edited and unowned files, symlink rejection and removal with unrelated files preserved.
