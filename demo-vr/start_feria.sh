#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$SCRIPT_DIR/server"
HTTP_PORT="${DEMO_VR_PORT:-8080}"
TLS_PORT="${DEMO_VR_TLS_PORT:-8443}"

echo "============================================================"
echo "  Feria FICCT-UAGRM — Demo Red Neuronal en Rust (Monitor + VR)"
echo "============================================================"

if command -v adb >/dev/null 2>&1; then
  CONNECTED=$(adb devices 2>/dev/null | awk 'NR>1 && $2=="device" {print $1}' | head -n 1 || true)
  if [[ -n "$CONNECTED" ]]; then
    echo "[USB] Meta Quest detectado ($CONNECTED). Configurando adb reverse..."
    adb -s "$CONNECTED" reverse "tcp:${HTTP_PORT}" "tcp:${HTTP_PORT}"
    if [[ -f "$SCRIPT_DIR/certs/cert.pem" && -f "$SCRIPT_DIR/certs/key.pem" ]]; then
      adb -s "$CONNECTED" reverse "tcp:${TLS_PORT}" "tcp:${TLS_PORT}"
    fi
    echo "[USB] Túnel activo: http://localhost:${HTTP_PORT} en el visor apunta a esta PC."
  else
    echo "[USB] Sin visor conectado por adb en este momento (puede usarse por red local)."
  fi
else
  echo "[USB] adb no encontrado; omitiendo túnel USB."
fi

LAN_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
echo ""
echo "URLs locales:"
echo "  Monitor externo : http://localhost:${HTTP_PORT}/monitor.html"
echo "  Meta Quest 3    : http://localhost:${HTTP_PORT}/vr.html"
if [[ -n "$LAN_IP" ]]; then
  echo "  LAN / Hotspot   : http://${LAN_IP}:${HTTP_PORT}/monitor.html"
fi
if [[ -f "$SCRIPT_DIR/certs/cert.pem" && -f "$SCRIPT_DIR/certs/key.pem" ]]; then
  echo "  Respaldo HTTPS  : https://localhost:${TLS_PORT}/vr.html"
  if [[ -n "$LAN_IP" ]]; then
    echo "  Respaldo LAN    : https://${LAN_IP}:${TLS_PORT}/vr.html"
  fi
fi
echo ""
echo "Terminal en vivo (otra pestaña): ./demo-vr/feria_cli.sh"
echo "============================================================"

BIN="$SERVER_DIR/target/release/demo_vr_server"
if [[ ! -x "$BIN" ]]; then
  echo "Compilando servidor release..."
  cargo build --manifest-path "$SERVER_DIR/Cargo.toml" --release
fi

exec "$BIN"
