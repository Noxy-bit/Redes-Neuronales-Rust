#!/usr/bin/env bash
# lanzar_tv.sh — Menu de lanzamiento para la feria (TV + Meta Quest 3 por USB)
# Uso:  ./demo-vr/ops/lanzar_tv.sh
# Requiere: servidor de la demo ya levantado (./demo-vr/start_feria.sh)

set -uo pipefail

PUERTO="${DEMO_VR_PORT:-8080}"
BASE="http://localhost:${PUERTO}"
BROWSER_APP="com.oculus.browser"

if [[ -t 1 ]]; then
  C_OK=$'\033[1;32m'; C_WARN=$'\033[1;33m'; C_FAIL=$'\033[1;31m'
  C_HEAD=$'\033[1;36m'; C_OFF=$'\033[0m'
else
  C_OK=""; C_WARN=""; C_FAIL=""; C_HEAD=""; C_OFF=""
fi

ok()   { printf '  %s[ OK ]%s  %s\n' "$C_OK"   "$C_OFF" "$*"; }
warn() { printf '  %s[WARN]%s  %s\n' "$C_WARN" "$C_OFF" "$*"; }
fail() { printf '  %s[FAIL]%s  %s\n' "$C_FAIL" "$C_OFF" "$*"; }
info() { printf '          %s\n' "$*"; }

pausa() { printf '\n  Pulsa ENTER para volver al menu...'; read -r _ || true; }

# ---------------------------------------------------------------- utilidades
servidor_arriba() {
  local code
  code="$(curl -s -m 2 -o /dev/null -w '%{http_code}' "${BASE}/api/health" 2>/dev/null || true)"
  [[ "$code" == "200" ]]
}

exigir_servidor() {
  if servidor_arriba; then
    ok "Servidor de la demo activo en ${BASE}"
  else
    fail "El servidor no responde en ${BASE}/api/health"
    info "Levántalo primero en otra terminal: ./demo-vr/start_feria.sh"
    return 1
  fi
  return 0
}

avisar_pantalla() {
  info "TV: HDMI conectado y la TV en la entrada correcta."
  info "PC: no cambies la ventana de pantalla completa hasta la pausa."
}

navegador_brave() {
  if command -v brave-browser >/dev/null 2>&1; then
    echo "brave-browser"
  elif command -v brave >/dev/null 2>&1; then
    echo "brave"
  else
    echo ""
  fi
}

detectar_serial() {
  adb devices 2>/dev/null | awk 'NR>1 && $2=="device" {print $1; exit}'
}

esperar_serial() {
  local serial
  serial="$(detectar_serial)"
  if [[ -z "$serial" ]]; then
    fail "No hay visor autorizado por adb"
    info "Revisa el cable USB-C y acepta el aviso de depuracion dentro del visor."
    return 1
  fi
  printf '%s' "$serial"
  return 0
}

# ---------------------------------------------------------------- opcion 1
opcion_tv() {
  printf '\n%s== 1. Monitor en la TV (Brave, ventana de app) ==%s\n' "$C_HEAD" "$C_OFF"
  exigir_servidor || { pausa; return; }
  avisar_pantalla

  local navegador url
  navegador="$(navegador_brave)"
  url="${BASE}/monitor.html"

  if [[ -n "$navegador" ]]; then
    ok "Abriendo ${url} con ${navegador}"
    info "Ventana sin barra de direcciones. F11 para pantalla completa."
    "$navegador" --app="$url" >/dev/null 2>&1 &
    info "PID del navegador: $!"
  else
    warn "Brave no esta instalado; se usa el navegador por defecto"
    xdg-open "$url" >/dev/null 2>&1 &
    fail "No se pudo abrir la ventana de app; abre ${url} a mano en Brave"
  fi

  info "Si la TV se ve en negro: cambia la entrada HDMI o pulsa Win+P -> Duplicar."
  pausa
}

# ---------------------------------------------------------------- opcion 2
opcion_scrcpy() {
  printf '\n%s== 2. Vista del visor en el PC (scrcpy) ==%s\n' "$C_HEAD" "$C_OFF"
  exigir_servidor || { pausa; return; }

  if ! command -v scrcpy >/dev/null 2>&1; then
    fail "scrcpy no esta instalado (paquete scrcpy, requiere administrador)"
    pausa; return
  fi

  local serial
  serial="$(esperar_serial)" || { pausa; return; }
  ok "Visor detectado: ${serial}"

  # Asegura el tunel antes de abrir la ventana del visor
  adb -s "$serial" reverse "tcp:${PUERTO}" "tcp:${PUERTO}" >/dev/null 2>&1 \
    && ok "Tunel adb reverse renovado (tcp:${PUERTO})" \
    || warn "No se pudo renovar el tunel adb reverse"

  local proximidad_cambiada=0

  restaurar_proximidad() {
    if [[ "$proximidad_cambiada" == "1" ]]; then
      adb -s "$serial" shell am broadcast -a com.oculus.vrpowermanagement.prox_open >/dev/null 2>&1 || true
      printf '  %s[SENSOR]%s  Sensor de proximidad restaurado (prox_open)\n' "$C_OK" "$C_OFF"
      proximidad_cambiada=0
    fi
  }

  # Cualquier salida (Ctrl+C, cierre de scrcpy, error) pasa por el trap
  trap 'restaurar_proximidad' EXIT INT TERM

  adb -s "$serial" shell am broadcast -a com.oculus.vrpowermanagement.prox_close --ez keep_awake true >/dev/null 2>&1 \
    && { proximidad_cambiada=1; ok "Pantalla del visor forzada a encenderse (prox_close, keep-awake)"; } \
    || warn "No se pudo forzar la pantalla del visor; se continua igual"

  info "scrcpy: escala -m 1280, -max-fps 30, sin audio"
  info "Cierra la ventana o pulsa Ctrl+C aqui para terminar y restaurar el sensor."

  scrcpy --no-audio \
         --crop=1600:1100:232:554 \
         -m 1280 \
         --max-fps=30 \
         --window-title="Vista Quest 3"
  local code=$?

  restaurar_proximidad
  trap - EXIT INT TERM

  if [[ $code -eq 0 ]]; then
    ok "scrcpy cerrado correctamente"
  else
    warn "scrcpy termino con codigo ${code}"
    info "Si la imagen salio en negro: desconecta el cable USB-C y prueba otra vez."
  fi
  pausa
}

# ---------------------------------------------------------------- opcion 3
opcion_vr() {
  printf '\n%s== 3. Abrir vr.html en el navegador del visor ==%s\n' "$C_HEAD" "$C_OFF"
  exigir_servidor || { pausa; return; }

  if ! command -v adb >/dev/null 2>&1; then
    fail "adb no esta instalado (paquete android-tools-adb)"
    pausa; return
  fi

  local serial
  serial="$(esperar_serial)" || { pausa; return; }
  ok "Visor detectado: ${serial}"

  adb -s "$serial" reverse "tcp:${PUERTO}" "tcp:${PUERTO}" >/dev/null 2>&1 \
    && ok "Tunel adb reverse activo (tcp:${PUERTO})" \
    || fail "No se pudo crear el tunel adb reverse"

  info "Abriendo ${BASE}/vr.html en el navegador del visor..."
  adb -s "$serial" shell am start \
      -a android.intent.action.VIEW \
      -d "${BASE}/vr.html" \
      "${BROWSER_APP}" >/dev/null 2>&1
  local code=$?

  if [[ $code -eq 0 ]]; then
    ok "Pedido de apertura enviado a ${BROWSER_APP}"
    info "Ponte el visor: si no carga, pulsa el boton de recarga del navegador."
  else
    fail "No se pudo abrir el navegador del visor (codigo ${code})"
    info "Respaldo: abre ${BASE}/vr.html a mano en el navegador del visor."
  fi
  pausa
}

# ---------------------------------------------------------------- opcion 4
opcion_doctor() {
  printf '\n%s== 4. Diagnostico completo ==%s\n' "$C_HEAD" "$C_OFF"
  local doctor
  doctor="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/doctor_feria.sh"
  if [[ -x "$doctor" ]]; then
    "$doctor"
  elif [[ -f "$doctor" ]]; then
    bash "$doctor"
  else
    fail "No se encontro doctor_feria.sh junto a este menu"
  fi
  pausa
}

# ---------------------------------------------------------------- preparar
if command -v adb >/dev/null 2>&1; then
  adb start-server >/dev/null 2>&1 || true
fi

while true; do
  clear 2>/dev/null || true
  printf '%s\n' "============================================================"
  printf '%s\n' "   MENU DE FERIA — Red Neuronal en Rust + Meta Quest 3"
  printf '%s\n' "============================================================"
  printf '  Servidor: %s   Puerto: %s\n\n' "$BASE" "$PUERTO"

  if servidor_arriba; then
    printf '  %sEstado: servidor arriba%s\n\n' "$C_OK" "$C_OFF"
  else
    printf '  %sEstado: servidor NO responde (levantalo con ./demo-vr/start_feria.sh)%s\n\n' "$C_FAIL" "$C_OFF"
  fi

  printf '  1) Abrir el monitor en la TV (Brave, ventana de app)\n'
  printf '  2) Ver la pantalla del visor en el PC (scrcpy)\n'
  printf '  3) Abrir vr.html dentro del visor (por USB)\n'
  printf '  4) Diagnostico completo (doctor)\n'
  printf '  q) Salir\n\n'
  printf '  Opcion: '
  read -r opcion || exit 0

  case "$opcion" in
    1) opcion_tv ;;
    2) opcion_scrcpy ;;
    3) opcion_vr ;;
    4) opcion_doctor ;;
    q|Q) printf '  Hasta luego.\n'; exit 0 ;;
    "") ;;
    *) printf '  Opcion no valida: %s\n' "$opcion"; sleep 1 ;;
  esac
done
