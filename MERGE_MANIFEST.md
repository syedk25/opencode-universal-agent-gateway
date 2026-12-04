# Merge manifest

## Result

`opencode_bridge` is a new project directory created from the two sibling source projects:

- `OpenCode-Bridge`
- `opencode-universal-agent-gateway`

Neither source project was modified or deleted.

## Canonical content

The current implementation and operational tooling were copied from
`opencode-universal-agent-gateway`:

- `src/bridge.js`
- `bin/`
- `config/bridge.env.example`
- `systemd/`
- `test/`
- `docs/`
- `README.md`
- `PROJECT_OVERVIEW.md`
- `CHANGELOG.md`
- `LICENSE`
- `.gitignore`

The current authenticated gateway in `src/bridge.js` is the only active
implementation. The older bridge scripts are not used by the service units.

## Preserved legacy content

Unique text snapshots from `OpenCode-Bridge/archive/` were copied to:

- `archive/legacy-bridge/opencode-bridge-v2.txt`
- `archive/legacy-bridge/opencode-bridge-v2.1.txt`

The JavaScript legacy snapshots already present in the gateway archive were
retained in `archive/legacy-bridge/`.

## Intentionally excluded

The following source-project content was not copied into the new root:

- `config/bridge.env` from either project
- `state/` session mappings
- `backups/`
- `.git/` metadata

These exclusions prevent credentials, private workspace paths, runtime session
IDs, obsolete service files, and the old repository identity from entering the
new project. Create a local `config/bridge.env` from
`config/bridge.env.example`, set mode `600`, and use newly rotated credentials.

## Validation

- `node --check src/bridge.js`: passed
- `bash -n bin/ocbridge bin/start-bridge.sh bin/start-opencode-server.sh bin/install-units.sh`: passed
- `node --test test/*.test.js`: 46 passed, 0 failed
- Workspace error check for `src/bridge.js` and `test/`: no errors
- Source paths remain present as separate sibling directories
