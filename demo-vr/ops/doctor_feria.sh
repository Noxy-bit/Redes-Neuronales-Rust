#!/usr/bin/env bash
# doctor_feria.sh — Diagnostico rapido del kit de feria (PC + Meta Quest 3 + TV)
# Uso:  ./demo-vr/ops/doctor_feria.sh
# Solo lee el estado del sistema. No cambia nada.

set -uo pipefail

PUERTO="${DEMO_VR_PORT:-8080}"
BASE="http://127.0.0.1:${PUERTO}"

if [[ -t 1 ]]; then
  C_OK=$'\033[1;32m'; C_WARN=$'\033[1;33m'; C_FAIL=$'\033[1;31m'
  C_HEAD=$'\033[1;36m'; C_OFF=$'\033[0m'
else
  C_OK=""; C_WARN=""; C_FAIL=""; C_HEAD=""; C_OFF=""
fi

FALLAS=()
AVISOS=()

ok()   { printf '  %s[ OK ]%s  %s\n'   "$C_OK"   "$C_OFF" "$*"; }
warn() { printf '  %s[WARN]%s  %s\n'   "$C_WARN" "$C_OFF" "$*"; AVISOS+=("$*"); }
fail() { printf '  %s[FAIL]%s  %s\n'   "$C_FAIL" "$C_OFF" "$*"; FALLAS+=("$*"); }
info() { printf '          %s\n' "$*"; }
head2() { printf '\n%s== %s ==%s\n' "$C_HEAD" "$*" "$C_OFF"; }

printf '%s\n' "============================================================"
printf '  DOCTOR DE FERIA — Red Neuronal en Rust + Meta Quest 3\n'
printf '  Fecha: %s   Puerto: %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$PUERTO"
printf '%s\n' "============================================================"

# ---------------------------------------------------------------- 1. SERVIDOR
head2 "1. Servidor de la demo"

RESP="$(curl -s -m 3 -o /dev/null -w '%{http_code} %{time_total}' "${BASE}/api/health" 2>/dev/null || true)"
CODE="${RESP%% *}"
MS="${RESP##* }"

if [[ -z "$RESP" || "$CODE" == "000" || -z "$CODE" ]]; then
  fail "Servidor no responde en ${BASE}/api/health"
  info "Levántalo con: ./demo-vr/start_feria.sh"
else
  MS_INT="${MS%%.*}"
  if [[ "$CODE" != "200" ]]; then
    fail "Health devuelve HTTP ${CODE} (se esperaba 200)"
  elif (( ${MS_INT:-0} > 500 )); then
    warn "Health OK pero lento: ${MS}s (HTTP 200)"
  else
    ok "Health OK: HTTP 200 en $(awk -v m="$MS" 'BEGIN{printf "%.0f", m*1000}') ms"
  fi
fi

for PAGINA in monitor.html vr.html; do
  PCODE="$(curl -s -m 3 -o /dev/null -w '%{http_code}' "${BASE}/${PAGINA}" 2>/dev/null || true)"
  if [[ "$PCODE" == "200" ]]; then
    ok "Página ${PAGINA} servida (HTTP 200)"
  else
    fail "Página ${PAGINA} no responde bien (HTTP ${PCODE:-sin respuesta})"
  fi
done

# ---------------------------------------------------------------- 2. PUERTO
head2 "2. Puerto ${PUERTO} escuchando"

if command -v ss >/dev/null 2>&1; then
  if ss -ltn 2>/dev/null | grep -q ":${PUERTO}\b"; then
    ok "El puerto ${PUERTO} está abierto en local"
    info "$(ss -ltnp 2>/dev/null | grep ":${PUERTO}\b" | head -n 1)"
  else
    fail "Nadie escucha en el puerto ${PUERTO}"
  fi
elif command -v lsof >/dev/null 2>&1; then
  if lsof -iTCP:"${PUERTO}" -sTCP:LISTEN >/dev/null 2>&1; then
    ok "El puerto ${PUERTO} está abierto en local"
  else
    fail "Nadie escucha en el puerto ${PUERTO}"
  fi
else
  if (exec 3<>"/dev/tcp/127.0.0.1/${PUERTO}") 2>/dev/null; then
    ok "Conexión TCP al puerto ${PUERTO} correcta"
  else
    fail "No se puede abrir el puerto ${PUERTO}"
  fi
fi

# ---------------------------------------------------------------- 3. RED LOCAL
head2 "3. Red local (TV por HDMI, visor por USB)"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
if [[ -n "$LAN_IP" ]]; then
  ok "IP local de esta PC: ${LAN_IP}"
  info "Respaldo por red local: http://${LAN_IP}:${PUERTO}/monitor.html"
else
  warn "No se pudo leer la IP local (sin red). El demo por USB aún funciona."
fi

# ---------------------------------------------------------------- 4. ADB
head2 "4. Visor Meta Quest 3 por USB (adb)"

ADB_OK=0
if command -v adb >/dev/null 2>&1; then
  ok "adb instalado: $(adb version 2>/dev/null | head -n 1)"
  DEV_OUT="$(adb devices 2>/dev/null || true)"
  ESTADO="$(printf '%s\n' "$DEV_OUT" | awk 'NR>1 && NF>=2 {print $2; exit}')"
  SERIAL="$(printf '%s\n' "$DEV_OUT" | awk 'NR>1 && NF>=2 {print $1; exit}')"
  case "$ESTADO" in
    device)
      ok "Visor conectado y autorizado (${SERIAL})"
      ADB_OK=1
      ;;
    unauthorized)
      fail "Visor sin autorizar (${SERIAL}). Ponte el visor y acepta el aviso de depuracion USB."
      ;;
    offline)
      fail "Visor en estado 'offline'. Desconecta y reconecta el cable USB."
      ;;
    "")
      fail "No se detecta visor. Revisa el cable USB-C y que el visor este despierto."
      ;;
    *)
      fail "Estado de visor inesperado: ${ESTADO}"
      ;;
  esac
else
  fail "adb no esta instalado (paquete android-tools-adb, requiere administrador)"
fi

# ---------------------------------------------------------------- 5. BATERIA
head2 "5. Batería del visor"

if [[ "$ADB_OK" == "1" ]]; then
  BAT_RAW="$(adb shell dumpsys battery 2>/dev/null || true)"
  BATERIA="$(printf '%s\n' "$BAT_RAW" | awk -F': *' '/ level:/ {print $2; exit}' | tr -d '[:space:]')"
  CARGANDO="$(printf '%s\n' "$BAT_RAW" | awk -F': *' '/ powered: true/ {print "si"; exit}')"
  if [[ -n "$BATERIA" && "$BATERIA" =~ ^[0-9]+$ ]]; then
    if (( BATERIA < 25 )); then
      fail "Batería baja: ${BATERIA}% — cárgalo ahora antes de la feria"
    elif (( BATERIA < 50 )); then
      warn "Batería media: ${BATERIA}% — considera cargarlo entre tandas"
    else
      ok "Batería correcta: ${BATERIA}%"
    fi
    [[ -n "$CARGANDO" ]] && info "Conectado a corriente (cargando)"
  else
    warn "No se pudo leer la batería del visor"
  fi
else
  info "Se omite: sin visor autorizado por adb"
fi

# ---------------------------------------------------------------- 6. TUNEL reverse
head2 "6. Túnel adb reverse (visor -> PC)"

if [[ "$ADB_OK" == "1" ]]; then
  REVERSE="$(adb reverse --list 2>/dev/null || true)"
  if printf '%s' "$REVERSE" | grep -q "tcp:${PUERTO}"; then
    ok "Túnel activo: $(printf '%s\n' "$REVERSE" | grep "tcp:${PUERTO}" | head -n 1)"
  else
    fail "Falta el túnel. Ejecuta: adb reverse tcp:${PUERTO} tcp:${PUERTO}"
  fi
else
  info "Se omite: sin visor autorizado por adb"
fi

# ---------------------------------------------------------------- 7. HERRAMIENTAS
head2 "7. Herramientas de pantalla"

if command -v scrcpy >/dev/null 2>&1; then
  ok "scrcpy instalado: $(scrcpy --version 2>/dev/null | head -n 1)"
else
  fail "scrcpy NO esta instalado (paquete scrcpy, requiere administrador)"
fi

if command -v brave-browser >/dev/null 2>&1; then
  ok "Brave encontrado (brave-browser)"
elif command -v brave >/dev/null 2>&1; then
  ok "Brave encontrado (brave)"
else
  warn "Brave no encontrado; el menú usará el navegador por defecto"
fi

# ---------------------------------------------------------------- RESUMEN
printf '\n%s============================================================%s\n' "$C_HEAD" "$C_OFF"
printf '%s  RESUMEN%s\n' "$C_HEAD" "$C_OFF"
printf '%s============================================================%s\n' "$C_HEAD" "$C_OFF"

if (( ${#FALLAS[@]} == 0 && ${#AVISOS[@]} == 0 )); then
  printf '  %sTodo listo. Abre el menu: ./demo-vr/ops/lanzar_tv.sh%s\n' "$C_OK" "$C_OFF"
else
  if (( ${#FALLAS[@]} > 0 )); then
    printf '\n  %sFALLAS (%d) — arreglalas antes de la feria:%s\n' "$C_FAIL" "${#FALLAS[@]}" "$C_OFF"
    n=0
    for f in "${FALLAS[@]}"; do n=$((n+1)); printf '   %d. %s\n' "$n" "$f"; done
  fi
  if (( ${#AVISOS[@]} > 0 )); then
    printf '\n  %sAVISOS (%d) — no bloquean, pero revisalos:%s\n' "$C_WARN" "${#AVISOS[@]}" "$C_OFF"
    n=0
    for a in "${AVISOS[@]}"; do n=$((n+1)); printf '   %d. %s\n' "$n" "$a"; done
  fi
fi

printf '\n  %sGuia rapida de arreglos (10 segundos cada uno):%s\n' "$C_HEAD" "$C_OFF"
cat <<'AYUDA'
   1) Servidor caido      -> ./demo-vr/start_feria.sh  (espera el mensaje de URLs)
   2) Visor no aparece    -> cambia el cable USB-C, desbloquea el visor, acepta el aviso
   3) Tunel caido         -> adb reverse tcp:8080 tcp:8080
   4) Pantalla negra TV   -> cierra scrcpy, reconecta el HDMI, vuelve a la opcion 2
   5) Visor sin red       -> usa la opcion 3 del menu (abre vr.html por USB)
   6) Bateria baja        -> carga el visor por USB-C mientras corre el demo
AYUDA
printf '\n'

if (( ${#FALLAS[@]} > 0 )); then
  exit 1
fi
exit 0
