# OpenCode Copilot Bridge

## Active architecture
- OpenCode API server: 127.0.0.1:4097
- OpenCode Bridge V2.1: 127.0.0.1:4016
- VS Code Copilot endpoint: http://127.0.0.1:4016/v1/chat/completions
- Default model: Seaglass Alpha Free
- Eleven models with zero listed token prices
- Workspace: omnivoice/portfolio

## Files
- bin/: V1, V2, V2.1 and management scripts
- config/: private environment and password
- systemd/: canonical user service definitions
- state/: persistent conversation mappings
- archive/: original downloaded source files
- backups/: previous configurations and state backups

## Management
ocbridge         Toggle both services
ocbridge start   Start both
ocbridge stop    Stop both
ocbridge restart Restart both
ocbridge status  Show health and service status
ocbridge logs    Follow service logs
ocbridge enable  Enable automatic startup
ocbridge disable Stop and disable automatic startup
