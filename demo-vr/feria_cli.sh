#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$SCRIPT_DIR/server"
BIN="$SERVER_DIR/target/release/feria_cli"

if [[ ! -x "$BIN" || "$SERVER_DIR/src/bin/feria_cli.rs" -nt "$BIN" || "$SERVER_DIR/src/lib.rs" -nt "$BIN" ]]; then
  echo "Compilando feria_cli en modo release..." >&2
  cargo build --manifest-path "$SERVER_DIR/Cargo.toml" --release --offline --bin feria_cli
fi

exec "$BIN" "$@"
