# Contrato JSON — Demo Educativa VR + Monitor (`demo-vr/`)

Este documento define el contrato exacto entre el backend en Rust (`demo-vr/server`) y los clientes sincronizados (**Monitor externo / TV** `monitor.html` y **Meta Quest 3 WebXR** `vr.html`).

Todos los cálculos neuronales (`forward`, `backward`, `update`, `MSE`, ruido y predicción) se ejecutan en tiempo real sobre el crate oficial `redes_neuronales_rust` (topología `25 → hidden → 5`, activación `Sigmoid` en ambas capas, clases `["A", "E", "I", "O", "U"]`).

---

## 1. Transporte y URLs locales

| Canal | URL (por `adb reverse` / `localhost`) | URL respaldo TLS (opcional si existe `demo-vr/certs/`) | Uso |
|---|---|---|---|
| **Monitor / TV** | `http://localhost:8080/monitor.html` | `https://<IP>:8443/monitor.html` | Interfaz web y cintillo en vivo en TV/monitor |
| **Meta Quest 3 (WebXR)** | `http://localhost:8080/vr.html` | `https://<IP>:8443/vr.html` | Escena Three.js r170 + WebXR (`local-floor`) |
| **WebSocket en vivo** | `ws://localhost:8080/ws` | `wss://<IP>:8443/ws` | Broadcast sincronizado de snapshots y recepción de comandos |
| **Inyección HTTP (CLI/REST)** | `POST http://localhost:8080/api/cmd` | `POST https://<IP>:8443/api/cmd` | Comandos desde terminal (`feria_cli`) o fallback HTTP |
| **Snapshot actual** | `GET http://localhost:8080/api/state` | `GET https://<IP>:8443/api/state` | Estado completo actual (incluye `weights`) |
| **Pesos actuales** | `GET http://localhost:8080/api/weights` | `GET https://<IP>:8443/api/weights` | Matrices `W` y sesgos `b` actuales (`weights_version`) |
| **Salud** | `GET http://localhost:8080/api/health` | `GET https://<IP>:8443/api/health` | `{"status":"ok","clients":N}` |

*Nota CORS:* El servidor habilita CORS permisivo (`*`) para facilitar pruebas locales entre puertos si fuese necesario.

---

## 2. Flujo de conexión inicial

1. Al conectar un cliente por **WebSocket** (`ws://localhost:8080/ws`), el servidor envía **inmediatamente** un `Snapshot` completo con `weights` incluido (no nulo), `activations`, `deltas`, `mse_history`, `prediction`, `infer_us`, `mission_step`, `mission_hint` y `last_event_banner`.
2. Cualquier comando recibido por `WS /ws` o por `POST /api/cmd` actualiza el estado compartido en Rust y dispara un **broadcast automático por `/ws`** a todos los clientes conectados (Monitor/TV + Meta Quest 3).
3. Para ahorrar ancho de banda, el campo `weights`:
   - **Se incluye** al conectar por `/ws`, en `GET /api/state`, en `reset`, y durante/al finalizar `train_start`.
   - **Es `null`** en comandos de solo inferencia, eventos VR o cambio de fase/misión mientras `weights_version` no cambie.

---

## 3. Comandos (`Cliente / Terminal → Servidor`)

Todos los comandos aceptan el campo opcional `"source": "terminal" | "monitor" | "vr"`.

### 3.1. Cargar vocal prototipo con ruido (`preset`)
Carga uno de los 5 prototipos `5×5` (`0=A, 1=E, 2=I, 3=O, 4=U`) y aplica `noise_bits` inversiones de píxeles.

```json
{
  "type": "preset",
  "source": "terminal",
  "vocal": 0,
  "noise_bits": 2,
  "auto_step": false,
  "freeze_input": false
}
```

* `vocal`: entero `0..=4` (`0: A`, `1: E`, `2: I`, `3: O`, `4: U`).
* `noise_bits`: entero `0..=25` (recomendado `0..=5`).
* Comportamiento de propagación:
  * **Por defecto (`auto_step: false`, `freeze_input: false`)**: ejecuta inmediatamente `forward` + `backward` real, mide `infer_us` y emite `step_phase = "prediction"` con probabilidades y activaciones reales.
  * `freeze_input: true` (alias `"paso_a_paso": true`): congela en `step_phase = "input"` para explicar manualmente etapa por etapa con `step_phase`.
  * `auto_step: true`: emite `"input"` de inmediato y reproduce automáticamente `"forward"` → `"loss_backprop"` → `"prediction"` cada `450 ms`.

### 3.2. Inferencia directa sobre grilla dibujada (`infer`)
Para dibujo/edición en vivo en la grilla `5×5` del monitor o del visor VR.

```json
{
  "type": "infer",
  "source": "monitor",
  "pixels": [
    0, 1, 1, 1, 0,
    1, 0, 0, 0, 1,
    1, 1, 1, 1, 1,
    1, 0, 0, 0, 1,
    1, 0, 0, 0, 1
  ]
}
```

* `pixels`: arreglo de longitud exacta `25` con valores `0` o `1` (o flotantes en `[0.0, 1.0]`).
* Mide el tiempo real de `Network::forward` en `infer_us`, ejecuta `Network::backward` contra el `argmax` para exponer `deltas` y emite `step_phase = "prediction"`.

### 3.3. Avanzar fase del modo educativo (`step_phase`)
```json
{
  "type": "step_phase",
  "source": "vr",
  "phase": "forward"
}
```

Valores válidos de `phase`: `"input"` | `"forward"` | `"loss_backprop"` | `"prediction"`.

### 3.4. Entrenamiento en vivo (`train_start`)
Entrena la red real usando el dataset oficial de `exp3_vocales::construir_dataset` (`25` muestras de entrenamiento).

```json
{
  "type": "train_start",
  "source": "terminal",
  "alpha": 0.5,
  "epochs": 300,
  "hidden": 10,
  "seed": 42,
  "delay_ms": 40,
  "reset_first": false
}
```

* `alpha`: tasa de aprendizaje en `(0.0, 10.0]`.
* `epochs`: `1..=5000` (por defecto `300`).
* `hidden`: `2..=32` (por defecto `10`).
* `delay_ms`: pausa entre lotes para animar la curva MSE en tiempo real (`0` para velocidad máxima).
* `reset_first`: si es `true`, reinicia pesos con `crear_red(hidden, seed)` antes de entrenar.

### 3.5. Reiniciar pesos (`reset`)
```json
{
  "type": "reset",
  "source": "monitor",
  "hidden": 10,
  "seed": 42
}
```

### 3.6. Misión guiada (`mission_step`)
Cambia el paso actual de la experiencia guiada (`1..=4`) y actualiza `mission_step`, `mission_hint` y `last_event_banner` para VR y TV.

```json
{
  "type": "mission_step",
  "source": "monitor",
  "step": 2
}
```

Pasos predefinidos (`1..=4`):
1. `1`: Toca/edita píxeles `5×5` o elige una vocal.
2. `2`: Agarra y explora el cerebro 3D en Quest 3.
3. `3`: Borra la memoria (`reset`) y entrena la red en vivo.
4. `4`: Desafío de ruido extremo (`+3` / `+5` bits).

### 3.7. Telemetría de acciones en Quest 3 (`vr_event`)
Retransmite al instante al cintillo de la TV (`last_event_banner`) qué acción física realizó el jurado dentro de los lentes.

```json
{
  "type": "vr_event",
  "source": "vr",
  "action": "pixel_toggle",
  "detail": "píxel (2,3)"
}
```

Valores recomendados de `action`:
* `"pixel_toggle"`
* `"grab_network"`
* `"trigger_train"`
* `"add_noise"`
* `"toggle_passthrough"`

*(Si se envía cualquier otro identificador corto en `action`, el servidor lo formatea limpiamente sin rechazar el evento).*

### 3.8. Secuencia automática de stand (`demo_script`, alias `auto_demo`)
Ejecuta una demostración automática limpia y cancelable (A limpia → A con ruido → E con ruido → reset → entrenamiento en vivo) para cuando el stand está en exhibición sin un jurado usando el visor. Cualquier comando manual recibido la cancela automáticamente.

```json
{
  "type": "demo_script",
  "source": "monitor"
}
```

### 3.9. Cirugía neuronal en vivo — ablación (`toggle_lesion` / `clear_lesions`)
Apaga o reactiva una neurona oculta para demostrar tolerancia a fallos. Durante la inferencia (`Network::forward` / `Layer::forward` sobre `redes_neuronales_rust`), el motor anula exactamente su activación (`a⁽¹⁾ᵢ = 0.0`) antes de propagar hacia la capa de salida, recalculando `infer_us`, probabilidades, `accuracy` y `fault_tolerance_note`.

```json
{
  "type": "toggle_lesion",
  "source": "vr",
  "layer": 1,
  "index": 3
}
```

* `layer`: opcional, por defecto `1` (única capa soportada: capa oculta).
* `index`: entero `0..hidden - 1` (`0..9` por defecto). Si la neurona estaba activa, se apaga; si ya estaba apagada, se reactiva.

Para reactivar todas las neuronas lesionadas de una sola vez:

```json
{
  "type": "clear_lesions",
  "source": "terminal"
}
```

### 3.10. Rayos X de neuronas ocultas (`inspect_neuron`)
Selecciona (o cierra con `index: null`) la neurona oculta inspeccionada en sincronía entre Meta Quest 3, Monitor/TV y terminal.

```json
{
  "type": "inspect_neuron",
  "source": "vr",
  "layer": 1,
  "index": 4
}
```

* `layer`: opcional, por defecto `1`.
* `index`: entero `0..hidden - 1`, o `null` para cerrar el panel de Rayos X.

### 3.11. Presets de experimento de aprendizaje (`learning_experiment`)
Reinicia la red (`25 → 10 → 5`, semilla `42`) y ejecuta un entrenamiento en vivo con tasa de aprendizaje preconfigurada para comparar regímenes dinámicos:

```json
{
  "type": "learning_experiment",
  "source": "monitor",
  "preset": "optimal"
}
```

* `preset`:
  * `"slow"`: `α = 0.05` (aprendizaje lento).
  * `"optimal"`: `α = 0.50` (convergencia limpia y rápida).
  * `"chaotic"`: `α = 3.5` (oscilación / inestabilidad del MSE).
* Campos opcionales: `epochs` (`1..=5000`, por defecto `300`) y `delay_ms` (por defecto `40`).
* Durante cada lote emite `step_phase: "loss_backprop"` y al concluir emite `step_phase: "prediction"` con métricas reales.

---

## 4. Formato de `Snapshot` (`Servidor → Monitor/TV + Meta Quest 3`)

```json
{
  "type": "snapshot",
  "seq": 14,
  "timestamp_ms": 1765191076123,
  "source": "vr",
  "step_phase": "prediction",
  "equation_note": "Predicción: argmax(a⁽²⁾) = A (98.7% | margen +96.8%) | Forward z = W·x + b → Sigmoid",
  "infer_us": 18,
  "mission_step": 1,
  "mission_hint": "1/4 · Toca los cubos 5×5 o elige una vocal y deforma píxeles.",
  "last_event_banner": "🥽 El jurado editó el píxel (2,3) · Rust recalculó en 18 µs → A (98.7%)",
  "is_auto_demo": false,
  "lesioned_hidden": [],
  "fault_tolerance_note": "🧠 Red intacta (0/10 neuronas apagadas) · Capacidad completa",
  "inspected_hidden": 4,
  "hidden_inspect": [
    {
      "index": 0,
      "lesioned": false,
      "receptive_field": [-0.32, 0.85, 0.91, "...25 pesos normalizados en [-1, 1]..."],
      "bias": 0.142,
      "z_val": 2.184,
      "activation": 0.8988,
      "top_vowel": "A",
      "top_vowel_index": 0,
      "top_vowel_weight": 3.14,
      "output_weights": [3.14, -1.25, -0.88, -0.41, -1.92]
    }
  ],
  "topology": [25, 10, 5],
  "labels": ["A", "E", "I", "O", "U"],
  "alpha": 0.5,
  "hidden": 10,
  "seed": 42,
  "epoch": 300,
  "mse": 0.00074,
  "accuracy": 1.0,
  "is_training": false,
  "weights_version": 1,
  "pixels": [
    0, 1, 1, 1, 0,
    1, 0, 0, 0, 1,
    1, 1, 1, 1, 1,
    1, 0, 0, 0, 1,
    1, 0, 0, 0, 1
  ],
  "noise_bits": 0,
  "activations": [
    [0.0, 1.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0],
    [0.91, 0.08, 0.77, 0.14, 0.88, 0.03, 0.65, 0.94, 0.21, 0.12],
    [0.987, 0.012, 0.008, 0.019, 0.005]
  ],
  "deltas": [
    [-0.0041, 0.0012, -0.0028, 0.0009, -0.0033, 0.0005, -0.0019, -0.0044, 0.0011, 0.0007],
    [-0.00016, 0.00014, 0.00006, 0.00035, 0.00002]
  ],
  "top_connections": [
    {
      "from_layer": 0,
      "from_idx": 12,
      "to_layer": 1,
      "to_idx": 7,
      "weight": 2.418,
      "signal": 2.418,
      "contribution": 2.418
    }
  ],
  "mse_history": [0.2451, 0.1812, 0.0943, 0.0312, 0.0081, 0.00074],
  "prediction": {
    "class_index": 0,
    "label": "A",
    "probabilities": [0.987, 0.012, 0.008, 0.019, 0.005],
    "confidence": 0.987,
    "margin": 0.968,
    "target_index": 0,
    "target_label": "A",
    "loss": 0.00016
  },
  "weights": null
}
```

### Nuevos campos del `Snapshot` (retrocompatibles)

| Campo | Tipo | Descripción |
|---|---|---|
| `infer_us` | `u64` | Duración real medida con `std::time::Instant` de la última llamada a `Network::forward` (microsegundos) |
| `mission_step` | `u8` | Paso actual de la misión guiada (`1..=4`) |
| `mission_hint` | `string` | Instrucción corta en español para mostrar en el HUD VR y en la TV |
| `last_event_banner` | `string` | Cintillo listo para la TV del público describiendo la última acción en VR/Monitor/Terminal |
| `is_auto_demo` | `bool` | `true` mientras la secuencia `demo_script` está en curso |
| `lesioned_hidden` | `usize[]` | Lista ordenada de índices de neuronas ocultas silenciadas (`a⁽¹⁾ᵢ = 0.0`) |
| `fault_tolerance_note` | `string` | Texto corto dinámico para el cintillo de la TV sobre resistencia o daño crítico |
| `inspected_hidden` | `usize \| null` | Índice de la neurona oculta abierta en el panel de Rayos X (`null` si está cerrado) |
| `hidden_inspect` | `HiddenNeuronInspect[]` | Radiografía por cada neurona oculta `j`: `index`, `lesioned`, `receptive_field` (25 pesos `W1[j][0..24]` normalizados en `[-1.0, 1.0]`), `bias`, `z_val`, `activation` (`0.0` si está lesionada), `top_vowel`, `top_vowel_index`, `top_vowel_weight` y `output_weights` (`W2[*][j]`) |

---

## 5. Respuestas de `POST /api/cmd` y errores

### Éxito (`200 OK`)
```json
{
  "ok": true,
  "snapshot": { "...Snapshot completo..." }
}
```

### Error de validación (`400 Bad Request`)
```json
{
  "ok": false,
  "error": "step inválido (5): la misión guiada admite pasos de 1 a 4"
}
```
