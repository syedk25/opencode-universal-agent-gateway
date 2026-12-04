#!/bin/bash
set -e
cd "/home/syed/Projects/github repos/omnivoice/portfolio"
exec /home/syed/.nvm/versions/node/v26.13.1/bin/opencode serve \
  --hostname 127.0.0.1 \
  --port 4097 \
  --print-logs
