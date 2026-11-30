# Propuesta de PR para `lanorrron/neural-network` — Motor limpio, 0 dependencias, 0 advertencias

**Para:** Ronal Miranda Vasquez (líder del equipo, dueño del repositorio oficial)
**De:** Equipo Proyecto #38 — Feria FICCT 2-2026
**Contenido de esta carpeta:** copia completa del motor con las correcciones ya aplicadas, lista para copiar sobre el repositorio oficial y abrir el PR.

---

## 1. Qué cambia y por qué

| # | Cambio | Motivo |
|---|--------|--------|
| 1 | **Se elimina `rand` de `Cargo.toml`** → `[dependencies]` vacío | `rand` era la única dependencia externa y solo alimentaba dos funciones de conveniencia. Se reemplaza por `src/math/rng.rs`: un PRNG **xorshift32** propio de ~30 líneas, solo `std`. El motor queda **100 % Rust puro, 0 librerías externas**, que es el sello del proyecto. |
| 2 | **`random()` ahora recibe la semilla** (`Matrix::random(filas, columnas, seed)`, `Vector::random(n, seed)`) | Determinismo: mismas semillas → mismos pesos → experimentos reproducibles y auditables. En Rust 2024 las funciones viejas de `rand` además están marcadas como obsoletas. |
| 3 | **Corrección del informe por época en `vowels.rs`**: `REPORT_EVERY = 25` y condición `epoch == 1 \|\| epoch % REPORT_EVERY == 0 \|\| epoch == EPOCHS` | Antes `REPORT_EVERY` era 1, así que `epoch % 1 == 0` es siempre verdadero: el modificador era código muerto y `clippy` lo reportaba como error (`clippy::modulo_one`). Ahora el progreso se muestra cada 25 épocas (más la primera y la última), coherente con el README. |
| 4 | **El crate pasa de binario puro a biblioteca + binario** (`src/lib.rs` + `src/main.rs`) | Sin `lib.rs`, todo el API `pub` era inalcanzable desde fuera y el compilador reportaba `Matrix`, `Network` y otros como código muerto (24 advertencias). Con `lib.rs` el núcleo es reutilizable, las advertencias desaparecen y los tests de integración en `tests/` pueden importar el motor. `main.rs` conserva exactamente la misma CLI. |
| 5 | **`tests/matrix_tests.rs` (17 pruebas) y `tests/neural_tests.rs` (13 pruebas)** según la Sección 21 del documento de arquitectura | Cada componente se valida antes de construir el siguiente: Vector, Matrix, Rng → Neuron, Layer, Network, activaciones (con derivadas) → MSE, Gradient, GradientDescent → **convergencia real** de los tres experimentos (y=2x converge a w≈2 con MSE<1e-9; booleano clasifica 0/1; vocales: cada patrón 5×5 activa su neurona tras 500 épocas). Matrix y Network quedan validados, no código muerto. |
| 6 | **Derivadas de activación** (`Activacion::sigmoid_derivada`, `relu_derivada`) | La Sección 8 del documento de arquitectura las exige; faltaban en el motor. |
| 7 | **Limpieza clippy en `matrix.rs`/`vector.rs`/`vowels.rs`**: bucles `for i in 0..len` con indexación directa → iteradores (`zip`, `map`, `enumerate`); se elimina el bloque `impl` vacío de `Matrix` y los paréntesis innecesarios; `Matrix::print` se reemplaza por el trait `Display` (idiomático) | 0 advertencias en `cargo clippy --all-targets`. |
| 8 | **Documentación `///` en todos los items públicos** (en español, con dimensiones, complejidad y ecuaciones) | Regla del proyecto: código legible y didáctico para estudiantes de Programación 1. |
| 9 | **README actualizado**: 0 dependencias, cadencia "cada 25 épocas", tabla de verificación | Documentación sincronizada con el código. |

## 2. Qué NO cambia

- La CLI y el comportamiento observable de los tres experimentos (`lineal`, `booleano`, `vocal`) son los mismos; los pesos, bias, tasas de aprendizaje, épocas y metas son idénticos.
- La arquitectura por fases del documento (math → neural → learning → experiments) y la regla de separación núcleo/experimentos se respetan al 100 %.
- Las animaciones de demostración (pausas entre informes) se conservan: son intencionales para exponer en la feria.

## 3. Verificación (todo en verde)

```
cargo build --release        → Finished, 0 errores, 0 advertencias
cargo test --release         → 30 passed; 0 failed  (17 matrix + 13 neural)
cargo clippy --all-targets   → 0 errores, 0 advertencias
cargo run --release lineal   → 1151 épocas, MSE = 9.47e-13, peso ≈ 2.0000000
```

Las métricas del experimento lineal reproducen exactamente los valores auditados del commit original `8667b4c`: el cambio es de higiene y calidad, no de comportamiento.

## 4. Riesgos / notas para la revisión

- **API de `random` cambió de firma** (ahora con `seed`). Nada en `main.rs` ni en los experimentos la llamaba, así que no hay impacto interno; es la única ruptura de API.
- `Matrix::print()` desapareció en favor de `Display` (`println!("{matriz}")`). Nadie la usaba.
- Si prefieres conservar `rand`, el resto de la limpieza es independiente y puede aplicarse igual; pero recomendamos el PRNG propio: eliminar la única dependencia externa es exactamente el mensaje "Rust puro desde cero" que el proyecto comunica en la feria.

## 5. Cómo aplicar

```bash
# En una rama del repo oficial:
cp -r propuesta_pr_oficial/src propuesta_pr_oficial/tests propuesta_pr_oficial/Cargo.toml propuesta_pr_oficial/README.md neural-network/
cargo test && cargo clippy --all-targets   # verificar verde
```
